/* global __dirname */
const assert = require('node:assert/strict');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

// Stub React Native AsyncStorage and allow extensionless relative imports in Node ESM tests.
if (typeof moduleApi.registerHooks === 'function') {
  const fs = require('node:fs');
  const { fileURLToPath } = require('node:url');
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@react-native-async-storage/async-storage') {
        return {
          url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {}, multiRemove: async () => {} };',
          shortCircuit: true,
        };
      }
      if (specifier === 'react-native') {
        return {
          url: 'data:text/javascript,export const Platform = { OS: "android" }; export const PermissionsAndroid = { request: async () => "denied" };',
          shortCircuit: true,
        };
      }
      if (specifier === 'expo') {
        return {
          url: 'data:text/javascript,export function requireOptionalNativeModule() { return null; }',
          shortCircuit: true,
        };
      }
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        !path.extname(specifier) &&
        context.parentURL?.startsWith('file:')
      ) {
        const basePath = path.resolve(
          path.dirname(fileURLToPath(context.parentURL)),
          specifier
        );
        const candidatePath = `${basePath}.js`;
        if (fs.existsSync(candidatePath)) {
          return {
            url: pathToFileURL(candidatePath).href,
            shortCircuit: true,
          };
        }
        const indexPath = path.join(basePath, 'index.js');
        if (fs.existsSync(indexPath)) {
          return {
            url: pathToFileURL(indexPath).href,
            shortCircuit: true,
          };
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

async function loadModule(relPath) {
  const modPath = path.resolve(__dirname, relPath);
  return import(pathToFileURL(modPath).href);
}

async function runTests() {
  const { buildDraftFromShareIntent } = await loadModule(
    '../src/utils/shareIntentHelper.js'
  );
  const {
    parsePickedAssets,
    buildMemoPayload,
    extractMemoResources,
    getResourceUrl,
    buildSafeImageCachePath,
    buildSafeMediaCachePath,
  } = await loadModule('../src/utils/attachmentHelper.js');
  const { isLikelyOfflineError, flushOfflineQueue } = await loadModule(
    '../src/services/offlineSync.js'
  );
  const {
    detectApiCapabilities,
    clearApiCapabilitiesCache,
    updateMemo,
  } = await loadModule('../src/services/api.js');
  const {
    fetchLinkMetadata,
    getCachedLinkMetadata,
    clearLinkMetadataCache,
  } = await loadModule('../src/services/linkMetadata.js');
  const {
    isNativeWireGuardAvailable,
    getWireGuardStatus,
    toggleWireGuardTunnel,
    WIREGUARD_CONTROL_PERMISSION,
  } = await loadModule('../src/services/wireguard.js');
  const {
    DEFAULT_WIREGUARD_TUNNEL,
    getWireGuardEnabled,
    getWireGuardTunnelName,
  } = await loadModule('../src/services/storage.js');
  const {
    getCodeFenceMask,
    parseCheckboxLine,
    toggleCheckboxAtLine,
  } = await loadModule('../src/utils/checklistHelper.js');
  const { hasTodoContent } = await loadModule('../src/utils/memoFilters.js');

  const cases = [];
  const test = (name, fn) => cases.push({ name, fn });

  test('buildDraftFromShareIntent handles null/empty payloads', () => {
    assert.equal(buildDraftFromShareIntent(null), null);
    assert.equal(buildDraftFromShareIntent({}), null);
    assert.equal(buildDraftFromShareIntent({ text: '   ', webUrl: '', files: [] }), null);
  });

  test('buildDraftFromShareIntent handles text only and webUrl only', () => {
    assert.deepEqual(buildDraftFromShareIntent({ text: 'Hallo Welt' }), {
      text: 'Hallo Welt',
      attachments: [],
    });
    assert.deepEqual(buildDraftFromShareIntent({ webUrl: 'https://www.heise.de' }), {
      text: 'https://www.heise.de',
      attachments: [],
    });
  });

  test('buildDraftFromShareIntent deduplicates webUrl already inside text', () => {
    const draft = buildDraftFromShareIntent({
      text: 'Spannender Artikel https://www.heise.de/news/123',
      webUrl: 'https://www.heise.de/news/123',
    });
    assert.equal(draft.text, 'Spannender Artikel https://www.heise.de/news/123');
  });

  test('buildDraftFromShareIntent combines distinct text and webUrl', () => {
    const draft = buildDraftFromShareIntent({
      text: 'Spannender Artikel',
      webUrl: 'https://www.heise.de/news/123',
    });
    assert.equal(draft.text, 'Spannender Artikel\nhttps://www.heise.de/news/123');
  });

  test('buildDraftFromShareIntent normalizes shared files', () => {
    const draft = buildDraftFromShareIntent({
      files: [
        {
          path: '/storage/emulated/0/DCIM/photo.jpg',
          fileName: 'photo.jpg',
          mimeType: 'image/jpeg',
          size: 2048,
        },
        {
          path: 'content://media/external/video/42',
          mimeType: 'video/mp4',
        },
      ],
    });
    assert.equal(draft.text, '');
    assert.equal(draft.attachments.length, 2);
    assert.equal(draft.attachments[0].uri, 'file:///storage/emulated/0/DCIM/photo.jpg');
    assert.equal(draft.attachments[0].name, 'photo.jpg');
    assert.equal(draft.attachments[0].mimeType, 'image/jpeg');
    assert.equal(draft.attachments[0].size, 2048);
    assert.equal(draft.attachments[1].uri, 'content://media/external/video/42');
    assert.equal(draft.attachments[1].mimeType, 'video/mp4');
  });

  test('parsePickedAssets supports both document-picker and image-picker shapes', () => {
    const docResult = parsePickedAssets({
      canceled: false,
      assets: [
        {
          uri: '/cache/doc.pdf',
          name: 'doc.pdf',
          mimeType: 'application/pdf',
          size: 1024,
        },
      ],
    });
    assert.equal(docResult.length, 1);
    assert.equal(docResult[0].name, 'doc.pdf');
    assert.equal(docResult[0].mimeType, 'application/pdf');
    assert.equal(docResult[0].size, 1024);

    const imgResult = parsePickedAssets({
      canceled: false,
      assets: [
        {
          uri: 'file:///cache/camera_1',
          fileName: 'foto.png',
          type: 'image',
          fileSize: 4096,
        },
        {
          uri: 'file:///cache/clip_2',
          type: 'video',
          fileSize: 8192,
        },
      ],
    });
    assert.equal(imgResult.length, 2);
    assert.equal(imgResult[0].name, 'foto.png');
    assert.equal(imgResult[0].mimeType, 'image/png');
    assert.equal(imgResult[0].size, 4096);
    assert.equal(imgResult[1].mimeType, 'video/mp4');
    assert.equal(imgResult[1].size, 8192);
  });

  test('isLikelyOfflineError distinguishes offline vs auth/validation errors', () => {
    assert.equal(isLikelyOfflineError(new TypeError('Network request failed')), true);
    assert.equal(
      isLikelyOfflineError(
        new Error(
          'fetch failed: java.net.UnknownHostException: Unable to resolve host "memos.example.com": No address associated with hostname'
        )
      ),
      true
    );
    assert.equal(
      isLikelyOfflineError(
        new Error('java.net.ConnectException: Failed to connect to memos.example.com/10.0.0.5:443')
      ),
      true
    );
    assert.equal(
      isLikelyOfflineError(new Error('java.net.SocketTimeoutException: failed to connect')),
      true
    );
    assert.equal(isLikelyOfflineError(new Error('Network is unreachable')), true);
    const abortErr = new Error('Aborted');
    abortErr.name = 'AbortError';
    assert.equal(isLikelyOfflineError(abortErr), true);
    assert.equal(isLikelyOfflineError(null, 503), true);
    assert.equal(isLikelyOfflineError(null, 502), true);
    assert.equal(isLikelyOfflineError(null, 504), true);

    assert.equal(isLikelyOfflineError(null, 401), false);
    assert.equal(isLikelyOfflineError(null, 403), false);
    assert.equal(isLikelyOfflineError(null, 400), false);
    assert.equal(isLikelyOfflineError(null, 422), false);
    assert.equal(isLikelyOfflineError(new Error('HTTP 401 Unauthorized'), 401), false);
    assert.equal(isLikelyOfflineError(new Error('Unexpected token < in JSON')), false);
  });

  test('flushOfflineQueue uploads FIFO, removes uploaded items, and cleans up files', async () => {
    const queue = [
      {
        tempId: 'off-1',
        content: 'Erste',
        visibility: 'PRIVATE',
        attachments: [{ uri: 'file:///doc/a.jpg', name: 'a.jpg', isPersistedOfflineCopy: true }],
      },
      {
        tempId: 'off-2',
        content: 'Zweite',
        visibility: 'PUBLIC',
        attachments: [],
      },
    ];
    const order = [];
    const cleaned = [];

    const result = await flushOfflineQueue({
      baseUrl: 'http://memos.local:5230',
      token: 'tok',
      deps: {
        getOfflineQueue: async () => [...queue],
        removeOfflineMemo: async (id) => {
          const idx = queue.findIndex((i) => i.tempId === id);
          if (idx >= 0) queue.splice(idx, 1);
          return [...queue];
        },
        uploadSingleAttachment: async ({ asset }) => {
          order.push(`upload:${asset.name}`);
          return 'resources/99';
        },
        cleanupPersistedAttachments: async (atts) => {
          cleaned.push(...atts.map((a) => a.uri));
        },
        fetch: async (_url, opts) => {
          const body = JSON.parse(opts.body);
          order.push(`post:${body.content}`);
          return {
            status: 200,
            json: async () => ({
              name: `memos/${body.content}`,
              content: body.content,
              visibility: body.visibility,
            }),
          };
        },
      },
    });

    assert.equal(result.uploadedCount, 2);
    assert.equal(result.remainingQueue.length, 0);
    assert.equal(result.authError, false);
    assert.deepEqual(order, ['upload:a.jpg', 'post:Erste', 'post:Zweite']);
    assert.deepEqual(cleaned, ['file:///doc/a.jpg']);
  });

  test('flushOfflineQueue stops on network error without losing remaining items', async () => {
    const queue = [
      { tempId: 'off-1', content: 'Erste', visibility: 'PRIVATE', attachments: [] },
      { tempId: 'off-2', content: 'Zweite', visibility: 'PRIVATE', attachments: [] },
    ];
    let calls = 0;

    const result = await flushOfflineQueue({
      baseUrl: 'http://memos.local:5230',
      token: 'tok',
      deps: {
        getOfflineQueue: async () => [...queue],
        removeOfflineMemo: async (id) => {
          const idx = queue.findIndex((i) => i.tempId === id);
          if (idx >= 0) queue.splice(idx, 1);
          return [...queue];
        },
        cleanupPersistedAttachments: async () => {},
        fetch: async (_url, opts) => {
          calls += 1;
          if (calls === 2) {
            throw new TypeError('Network request failed');
          }
          const body = JSON.parse(opts.body);
          return {
            status: 200,
            json: async () => ({ name: 'memos/1', content: body.content }),
          };
        },
      },
    });

    assert.equal(result.uploadedCount, 1);
    assert.equal(result.remainingQueue.length, 1);
    assert.equal(result.remainingQueue[0].tempId, 'off-2');
    assert.equal(result.authError, false);
  });

  test('flushOfflineQueue stops on 401 and sets authError without deleting queue', async () => {
    const queue = [
      { tempId: 'off-1', content: 'Erste', visibility: 'PRIVATE', attachments: [] },
    ];

    const result = await flushOfflineQueue({
      baseUrl: 'http://memos.local:5230',
      token: 'expired',
      deps: {
        getOfflineQueue: async () => [...queue],
        removeOfflineMemo: async () => {
          throw new Error('Should not remove on 401');
        },
        cleanupPersistedAttachments: async () => {},
        fetch: async () => ({ status: 401, json: async () => ({}) }),
      },
    });

    assert.equal(result.uploadedCount, 0);
    assert.equal(result.remainingQueue.length, 1);
    assert.equal(result.authError, true);
  });

  test('buildMemoPayload supports modern attachments (/api) and legacy resources (/api/v1)', () => {
    const modern = buildMemoPayload('Test', 'PRIVATE', ['attachments/abc123'], '/api');
    assert.deepEqual(modern.attachments, [{ name: 'attachments/abc123' }]);
    assert.equal(modern.resources, undefined);

    const legacy = buildMemoPayload('Test', 'PRIVATE', ['resources/42'], '/api/v1');
    assert.deepEqual(legacy.resources, [{ name: 'resources/42' }]);
    assert.deepEqual(legacy.resourceIdList, ['resources/42']);
    assert.equal(legacy.attachments, undefined);
  });

  test('extractMemoResources and getResourceUrl preserve attachments/ vs resources/ paths', () => {
    const modernMemo = {
      attachments: [{ name: 'attachments/xyz', filename: 'bild.png', type: 'image/png' }],
    };
    const extracted = extractMemoResources(modernMemo);
    assert.equal(extracted.length, 1);
    assert.equal(
      getResourceUrl(extracted[0], 'http://memos.local:5230'),
      'http://memos.local:5230/file/attachments/xyz/bild.png'
    );

    assert.equal(
      getResourceUrl({ name: 'resources/12', filename: 'doc.pdf' }, 'http://memos.local:5230'),
      'http://memos.local:5230/file/resources/12/doc.pdf'
    );

    assert.equal(
      getResourceUrl({ external_link: 'https://cdn.example.com/a.jpg' }, 'http://memos.local:5230'),
      'https://cdn.example.com/a.jpg'
    );
  });

  test('detectApiCapabilities detects Memos 26.x JSON and falls back cleanly on 0.24 HTML', async () => {
    clearApiCapabilitiesCache();
    const modernCaps = await detectApiCapabilities('http://modern.local:5230', {
      force: true,
      fetchImpl: async (url) => {
        if (url.endsWith('/api/instance/profile')) {
          return {
            status: 200,
            headers: { get: () => 'application/json; charset=utf-8' },
            json: async () => ({ version: '26.11.3', instanceUrl: 'https://memos.example.com' }),
          };
        }
        return { status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}) };
      },
    });
    assert.equal(modernCaps.apiPrefix, '/api');
    assert.equal(modernCaps.attachmentKind, 'attachments');
    assert.equal(modernCaps.version, '26.11.3');

    const legacyCaps = await detectApiCapabilities('http://legacy.local:5230', {
      force: true,
      fetchImpl: async (url) => {
        if (url.endsWith('/api/instance/profile')) {
          return {
            status: 200,
            headers: { get: () => 'text/html; charset=utf-8' },
            json: async () => {
              throw new SyntaxError('Unexpected token <');
            },
          };
        }
        if (url.endsWith('/api/v1/workspace/profile')) {
          return {
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ version: '0.24.0', owner: 'users/2' }),
          };
        }
        return { status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}) };
      },
    });
    assert.equal(legacyCaps.apiPrefix, '/api/v1');
    assert.equal(legacyCaps.attachmentKind, 'resources');
    assert.equal(legacyCaps.version, '0.24.0');
  });

  test('linkMetadata fetches with Bearer token, sanitizes, caches, and deduplicates', async () => {
    clearLinkMetadataCache();
    let callCount = 0;
    let capturedAuth = '';
    let capturedUrl = '';

    const mockFetch = async (url, opts) => {
      callCount += 1;
      capturedUrl = url;
      capturedAuth = opts?.headers?.Authorization || '';
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({
          url: 'https://www.heise.de/news/test',
          title: '  Heise Artikel  ',
          description: '  Beschreibung  ',
          image: 'https://heise.cloudimg.io/preview.jpg',
        }),
      };
    };

    const [first, second] = await Promise.all([
      fetchLinkMetadata('https://www.heise.de/news/test', {
        serverUrl: 'https://memos.example.com/',
        accessToken: 'memos_pat_secret',
        fetchImpl: mockFetch,
      }),
      fetchLinkMetadata('https://www.heise.de/news/test', {
        serverUrl: 'https://memos.example.com',
        accessToken: 'memos_pat_secret',
        fetchImpl: mockFetch,
      }),
    ]);

    assert.equal(callCount, 1);
    assert.equal(
      capturedUrl,
      'https://memos.example.com/api/memos/-/linkMetadata?url=https%3A%2F%2Fwww.heise.de%2Fnews%2Ftest'
    );
    assert.equal(capturedAuth, 'Bearer memos_pat_secret');
    assert.deepEqual(first, {
      url: 'https://www.heise.de/news/test',
      title: 'Heise Artikel',
      description: 'Beschreibung',
      image: 'https://heise.cloudimg.io/preview.jpg',
    });
    assert.deepEqual(second, first);
    assert.deepEqual(getCachedLinkMetadata('https://www.heise.de/news/test'), first);

    const third = await fetchLinkMetadata('https://www.heise.de/news/test', {
      serverUrl: 'https://memos.example.com',
      accessToken: 'memos_pat_secret',
      fetchImpl: mockFetch,
    });
    assert.equal(callCount, 1);
    assert.deepEqual(third, first);
  });

  test('linkMetadata strips invalid/relative image URLs while keeping metadata', async () => {
    clearLinkMetadataCache();
    const result = await fetchLinkMetadata('https://example.org/post', {
      serverUrl: 'https://memos.example.com',
      accessToken: 'tok',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({
          url: 'https://example.org/post',
          title: 'Example Post',
          description: '',
          image: '/relative/image.png',
        }),
      }),
    });
    assert.deepEqual(result, {
      url: 'https://example.org/post',
      title: 'Example Post',
      description: '',
      image: '',
    });
  });

  test('linkMetadata marks 404/HTML legacy server as unsupported and stops re-requesting', async () => {
    clearLinkMetadataCache();
    let htmlCalls = 0;
    const htmlFetch = async () => {
      htmlCalls += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'text/html; charset=utf-8' },
        json: async () => ({}),
      };
    };

    const res1 = await fetchLinkMetadata('https://a.example.com', {
      serverUrl: 'http://legacy-html.local:5230',
      fetchImpl: htmlFetch,
    });
    const res2 = await fetchLinkMetadata('https://b.example.com', {
      serverUrl: 'http://legacy-html.local:5230',
      fetchImpl: htmlFetch,
    });
    assert.equal(res1, null);
    assert.equal(res2, null);
    assert.equal(htmlCalls, 1);

    let notFoundCalls = 0;
    const notFoundFetch = async () => {
      notFoundCalls += 1;
      return {
        ok: false,
        status: 404,
        headers: { get: () => 'application/json' },
        json: async () => ({}),
      };
    };

    const res3 = await fetchLinkMetadata('https://c.example.com', {
      serverUrl: 'http://legacy-404.local:5230',
      fetchImpl: notFoundFetch,
    });
    const res4 = await fetchLinkMetadata('https://d.example.com', {
      serverUrl: 'http://legacy-404.local:5230',
      fetchImpl: notFoundFetch,
    });
    assert.equal(res3, null);
    assert.equal(res4, null);
    assert.equal(notFoundCalls, 1);
  });

  test('WireGuard storage defaults to disabled and empty tunnel for public release', async () => {
    assert.equal(DEFAULT_WIREGUARD_TUNNEL, '');
    assert.equal(await getWireGuardEnabled(), false);
    assert.equal(await getWireGuardTunnelName(), '');
  });

  test('wireguard service handles Expo Go fallback cleanly', async () => {
    assert.equal(isNativeWireGuardAvailable({ nativeModule: null, platformOs: 'android' }), false);
    assert.deepEqual(
      await getWireGuardStatus({ nativeModule: null, platformOs: 'android' }),
      { available: false, installed: false, vpnActive: false, hasPermission: false }
    );
    assert.deepEqual(
      await toggleWireGuardTunnel({
        tunnelName: 'homelab',
        targetUp: true,
        nativeModule: null,
        platformOs: 'android',
      }),
      { ok: false, reason: 'EXPO_GO_UNSUPPORTED' }
    );
  });

  test('wireguard service validates tunnel name, install status, permission flow, and dispatch', async () => {
    const createMockNative = ({ installed = true, granted = true, vpnActive = false } = {}) => {
      let currentGranted = granted;
      const calls = [];
      return {
        calls,
        grant() {
          currentGranted = true;
        },
        async isWireGuardInstalled() {
          return installed;
        },
        async isVpnActive() {
          return vpnActive;
        },
        async hasControlPermission() {
          return currentGranted;
        },
        async setTunnelState(name, up) {
          calls.push({ name, up });
          return { ok: true, tunnel: name, up };
        },
      };
    };

    const nativeMissing = createMockNative();
    assert.deepEqual(
      await toggleWireGuardTunnel({
        tunnelName: '   ',
        targetUp: true,
        nativeModule: nativeMissing,
        platformOs: 'android',
      }),
      { ok: false, reason: 'MISSING_TUNNEL_NAME' }
    );

    const nativeUninstalled = createMockNative({ installed: false });
    assert.deepEqual(
      await toggleWireGuardTunnel({
        tunnelName: 'homelab',
        targetUp: true,
        nativeModule: nativeUninstalled,
        platformOs: 'android',
      }),
      { ok: false, reason: 'WIREGUARD_NOT_INSTALLED' }
    );

    const nativeDenied = createMockNative({ granted: false });
    let askedPerm = '';
    const denyPermRes = await toggleWireGuardTunnel({
      tunnelName: 'homelab',
      targetUp: true,
      nativeModule: nativeDenied,
      platformOs: 'android',
      permissionsAndroid: {
        request: async (perm) => {
          askedPerm = perm;
          return 'denied';
        },
      },
    });
    assert.equal(askedPerm, WIREGUARD_CONTROL_PERMISSION);
    assert.deepEqual(denyPermRes, { ok: false, reason: 'PERMISSION_REQUIRED' });

    const nativeGrantFlow = createMockNative({ granted: false });
    const upRes = await toggleWireGuardTunnel({
      tunnelName: ' homelab ',
      targetUp: true,
      nativeModule: nativeGrantFlow,
      platformOs: 'android',
      permissionsAndroid: {
        request: async () => {
          nativeGrantFlow.grant();
          return 'granted';
        },
      },
    });
    assert.deepEqual(upRes, { ok: true, tunnel: 'homelab', up: true });
    assert.deepEqual(nativeGrantFlow.calls, [{ name: 'homelab', up: true }]);

    const downRes = await toggleWireGuardTunnel({
      tunnelName: 'homelab',
      targetUp: false,
      nativeModule: nativeGrantFlow,
      platformOs: 'android',
    });
    assert.deepEqual(downRes, { ok: true, tunnel: 'homelab', up: false });
  });

  test('updateMemo sends Dual-API PATCH for Memos 26.x (/api) and 0.24.x (/api/v1)', async () => {
    clearApiCapabilitiesCache();
    const modernCalls = [];
    const modernUpdated = await updateMemo({
      serverUrl: 'https://memos-modern.local',
      accessToken: 'memos_pat_abc',
      memoName: 'memos/abc123',
      content: 'Bearbeiteter Text',
      fetchImpl: async (url, opts) => {
        modernCalls.push({ url, opts });
        if (url.endsWith('/api/instance/profile')) {
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ version: '26.11.3' }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            name: 'memos/abc123',
            content: 'Bearbeiteter Text',
            visibility: 'PRIVATE',
            createTime: '2026-12-28T10:00:00Z',
          }),
        };
      },
    });
    const modernPatch = modernCalls.find((c) => c.opts?.method === 'PATCH');
    assert.ok(modernPatch);
    assert.equal(
      modernPatch.url,
      'https://memos-modern.local/api/memos/abc123?updateMask=content'
    );
    assert.equal(modernPatch.opts.headers.Authorization, 'Bearer memos_pat_abc');
    assert.equal(modernUpdated.content, 'Bearbeiteter Text');

    const legacyCalls = [];
    const legacyUpdated = await updateMemo({
      serverUrl: 'http://memos-legacy.local:5230',
      accessToken: 'jwt_old',
      memoName: 'xyz789',
      content: 'Alter Server Text',
      fetchImpl: async (url, opts) => {
        legacyCalls.push({ url, opts });
        if (url.endsWith('/api/instance/profile')) {
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'text/html' },
            json: async () => {
              throw new SyntaxError('HTML');
            },
          };
        }
        if (url.endsWith('/api/v1/workspace/profile')) {
          return {
            ok: true,
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ version: '0.24.0' }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            name: 'memos/xyz789',
            content: 'Alter Server Text',
            visibility: 'PROTECTED',
            createTime: '2026-12-28T10:00:00Z',
          }),
        };
      },
    });
    const legacyPatch = legacyCalls.find((c) => c.opts?.method === 'PATCH');
    assert.ok(legacyPatch);
    assert.equal(
      legacyPatch.url,
      'http://memos-legacy.local:5230/api/v1/memos/xyz789?updateMask=content'
    );
    assert.equal(legacyPatch.opts.headers.Authorization, 'Bearer jwt_old');
    assert.equal(legacyUpdated.content, 'Alter Server Text');
  });

  test('MemoCard image gallery uses explicit pixel dimensions without flex:1 or height:100%', () => {
    const fs = require('node:fs');
    const memoCardPath = path.resolve(__dirname, '../src/components/MemoCard.js');
    const source = fs.readFileSync(memoCardPath, 'utf8');

    assert.ok(
      source.includes('useWindowDimensions'),
      'MemoCard must derive gallery dimensions from useWindowDimensions'
    );

    const singleStart = source.indexOf('const renderSingleImageItem =');
    const galleryStart = source.indexOf('const renderImageGallery =');
    const videoStart = source.indexOf('const renderVideoPlayer =');
    assert.ok(singleStart !== -1 && galleryStart > singleStart && videoStart > galleryStart);

    const singleBlock = source.slice(singleStart, galleryStart);
    const galleryBlock = source.slice(galleryStart, videoStart);

    assert.ok(
      !/height:\s*['"]100%['"]/.test(singleBlock),
      'renderSingleImageItem must not use height: "100%" on expo-image inside FlatList'
    );
    assert.ok(
      !/flex:\s*1/.test(galleryBlock),
      'renderImageGallery must not use flex: 1 inside FlatList row containers'
    );
    assert.ok(
      !/width:\s*['"]100%['"]/.test(galleryBlock),
      'renderImageGallery must use explicit pixel widths instead of width: "100%"'
    );
  });

  test('buildSafeImageCachePath produces distinct ASCII-safe paths for duplicate filenames', () => {
    const path1 = buildSafeImageCachePath(
      { name: 'attachments/abc1', filename: 'photo (1).jpg' },
      'https://memos.example.com/file/attachments/abc1/photo%20(1).jpg',
      'file:///cache/'
    );
    const path2 = buildSafeImageCachePath(
      { name: 'attachments/abc2', filename: 'photo (1).jpg' },
      'https://memos.example.com/file/attachments/abc2/photo%20(1).jpg',
      'file:///cache/'
    );

    assert.notEqual(path1, path2);
    assert.ok(path1.startsWith('file:///cache/img_'));
    assert.ok(path2.startsWith('file:///cache/img_'));
    assert.ok(!/[\s()]/.test(path1), `Expected ASCII-safe path without spaces/parens: ${path1}`);
    assert.ok(!/[\s()]/.test(path2), `Expected ASCII-safe path without spaces/parens: ${path2}`);
  });

  test('detectApiCapabilities does not cache fallback when offline and detects /api after reconnect', async () => {
    clearApiCapabilitiesCache();
    const serverUrl = 'https://reconnect-test.example.com';

    const offlineCaps = await detectApiCapabilities(serverUrl, {
      fetchImpl: async () => {
        throw new Error(
          'fetch failed: java.net.UnknownHostException: Unable to resolve host "reconnect-test.example.com": No address associated with hostname'
        );
      },
    });
    assert.equal(offlineCaps.apiPrefix, '/api/v1');

    const onlineCaps = await detectApiCapabilities(serverUrl, {
      fetchImpl: async (url) => {
        if (url.endsWith('/api/instance/profile')) {
          return {
            status: 200,
            headers: { get: () => 'application/json; charset=utf-8' },
            json: async () => ({ version: '26.11.3' }),
          };
        }
        return { status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}) };
      },
    });
    assert.equal(onlineCaps.apiPrefix, '/api');
    assert.equal(onlineCaps.attachmentKind, 'attachments');
    assert.equal(onlineCaps.version, '26.11.3');
  });

  test('card.videoFallback copy does not reference obsolete app update notice', async () => {
    const { TRANSLATIONS } = await loadModule('../src/i18n/translations.js');
    assert.ok(!TRANSLATIONS.en['card.videoFallback'].toLowerCase().includes('app update'));
    assert.ok(!TRANSLATIONS.de['card.videoFallback'].toLowerCase().includes('app-update'));
    assert.ok(!TRANSLATIONS.de['card.videoFallback'].toLowerCase().includes('app update'));
  });

  test('buildSafeMediaCachePath produces distinct ASCII-safe media paths for mp4 files', () => {
    const p1 = buildSafeMediaCachePath(
      { name: 'attachments/vid1', filename: 'demo clip (1).mp4' },
      'https://memos.example.com/file/attachments/vid1/demo%20clip%20(1).mp4',
      'file:///cache/'
    );
    const p2 = buildSafeMediaCachePath(
      { name: 'attachments/vid2', filename: 'demo clip (1).mp4' },
      'https://memos.example.com/file/attachments/vid2/demo%20clip%20(1).mp4',
      'file:///cache/'
    );

    assert.notEqual(p1, p2);
    assert.ok(p1.startsWith('file:///cache/media_'));
    assert.ok(p2.startsWith('file:///cache/media_'));
    assert.ok(p1.endsWith('.mp4'));
    assert.ok(!/[\s()]/.test(p1), `Expected ASCII-safe path without spaces/parens: ${p1}`);
    assert.ok(!/[\s()]/.test(p2), `Expected ASCII-safe path without spaces/parens: ${p2}`);
  });

  test('InlineVideoPlayer lazy-mounts expo-video with explicit pixel dimensions and cache fallback', () => {
    const fs = require('node:fs');
    const playerPath = path.resolve(__dirname, '../src/components/InlineVideoPlayer.js');
    const source = fs.readFileSync(playerPath, 'utf8');

    assert.ok(source.includes('function ActiveVideoView'), 'InlineVideoPlayer must isolate player hook in ActiveVideoView');
    assert.ok(source.includes('downloadMediaToCache'), 'InlineVideoPlayer must fall back to downloadMediaToCache');
    assert.ok(source.includes('fullscreenOptions={{ enable: true }}'), 'InlineVideoPlayer must enable fullscreen controls');
    assert.ok(source.includes('isExpanded && hasNativeExpoVideo'), 'InlineVideoPlayer must lazy-mount ActiveVideoView only when expanded');
    assert.ok(
      !/height:\s*['"]100%['"]/.test(source),
      'InlineVideoPlayer must use explicit pixel heights instead of height: "100%"'
    );
  });

  test('parseCheckboxLine parses valid task items and ignores plain/bullet lines', () => {
    assert.deepEqual(parseCheckboxLine('- [ ] '), {
      indent: '',
      indentLevel: 0,
      marker: '-',
      checked: false,
      label: '',
    });
    assert.deepEqual(parseCheckboxLine('- [ ] Task'), {
      indent: '',
      indentLevel: 0,
      marker: '-',
      checked: false,
      label: 'Task',
    });
    assert.deepEqual(parseCheckboxLine('- [x] Done'), {
      indent: '',
      indentLevel: 0,
      marker: '-',
      checked: true,
      label: 'Done',
    });
    assert.deepEqual(parseCheckboxLine('- [X] Done'), {
      indent: '',
      indentLevel: 0,
      marker: '-',
      checked: true,
      label: 'Done',
    });
    assert.deepEqual(parseCheckboxLine('* [ ] Bullet'), {
      indent: '',
      indentLevel: 0,
      marker: '*',
      checked: false,
      label: 'Bullet',
    });
    assert.deepEqual(parseCheckboxLine('  - [ ] Subtask'), {
      indent: '  ',
      indentLevel: 1,
      marker: '-',
      checked: false,
      label: 'Subtask',
    });
    assert.equal(parseCheckboxLine('Plain text'), null);
    assert.equal(parseCheckboxLine('- regular bullet'), null);
  });

  test('toggleCheckboxAtLine toggles exact line, preserves formatting, and skips code fences', () => {
    const sample = [
      '- [ ] First',
      '  * [x] Second',
      '- [ ]',
      '```md',
      '- [ ] Inside code',
      '```',
      '- [ ] After code',
    ].join('\n');

    const mask = getCodeFenceMask(sample.split('\n'));
    assert.deepEqual(mask, [false, false, false, true, true, true, false]);

    const t1 = toggleCheckboxAtLine(sample, 0);
    assert.equal(t1.split('\n')[0], '- [x] First');
    assert.equal(t1.split('\n')[1], '  * [x] Second');

    const t2 = toggleCheckboxAtLine(t1, 1);
    assert.equal(t2.split('\n')[1], '  * [ ] Second');

    const t3 = toggleCheckboxAtLine(t2, 2);
    assert.equal(t3.split('\n')[2], '- [x]');

    // Inside fenced code block must remain untouched
    assert.equal(toggleCheckboxAtLine(sample, 4), sample);
    // Out of bounds must remain untouched
    assert.equal(toggleCheckboxAtLine(sample, 99), sample);
  });

  test('hasTodoContent matches dash, asterisk, plus, and indented checkboxes', () => {
    assert.equal(hasTodoContent('- [ ] Buy milk'), true);
    assert.equal(hasTodoContent('* [x] Done task'), true);
    assert.equal(hasTodoContent('  + [X] Nested'), true);
    assert.equal(hasTodoContent('Just plain text'), false);
    assert.equal(hasTodoContent('- regular bullet'), false);
  });

  let passed = 0;
  for (const { name, fn } of cases) {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed += 1;
    } catch (err) {
      console.error(`FAIL: ${name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }

  console.log(`\n${passed}/${cases.length} tests passed.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});

const assert = require('node:assert/strict');
const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');

if (typeof moduleApi.registerHooks === 'function') {
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@react-native-async-storage/async-storage') {
        return {
          url: 'data:text/javascript,export default { getItem: async () => null, setItem: async () => {}, removeItem: async () => {}, multiRemove: async () => {} };',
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
          return { url: pathToFileURL(candidatePath).href, shortCircuit: true };
        }
      }
      return nextResolve(specifier, context);
    },
  });
}

function toFileUrl(rel) {
  return pathToFileURL(path.resolve(__dirname, '..', rel)).href;
}

(async () => {
  const tagHelper = await import(toFileUrl('src/utils/tagHelper.js'));
  const exportHelper = await import(toFileUrl('src/utils/exportHelper.js'));
  const api = await import(toFileUrl('src/services/api.js'));
  const storage = await import(toFileUrl('src/services/storage.js'));

  let passed = 0;
  async function check(name, fn) {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }

  await check('sanitizeTagName trims #, collapses spaces, strips invalid chars', () => {
    assert.strictEqual(tagHelper.sanitizeTagName('  #Prüfung  2026! '), 'Prüfung-2026');
    assert.strictEqual(tagHelper.sanitizeTagName('###backup/codes'), 'backup/codes');
    assert.strictEqual(tagHelper.sanitizeTagName('   '), '');
  });

  await check('renameTagInContent renames/merges tags without touching URL fragments', () => {
    const input = 'Siehe https://example.com/#oldTag und #oldTag sowie #OLDTAG #newTag';
    const out = tagHelper.renameTagInContent(input, 'oldTag', 'newTag');
    assert.strictEqual(
      out,
      'Siehe https://example.com/#oldTag und #newTag sowie #newTag'
    );
  });

  await check('renameTagInContent does not touch longer tag prefixes', () => {
    assert.strictEqual(
      tagHelper.renameTagInContent('#test #testing #test2', 'test', 'prod'),
      '#prod #testing #test2'
    );
  });

  await check('removeTagInContent removes tag outside URLs cleanly', () => {
    const out = tagHelper.removeTagInContent(
      'Notiz mit #lernen und https://site.de/#lernen Ende',
      'lernen'
    );
    assert.strictEqual(out, 'Notiz mit und https://site.de/#lernen Ende');
  });

  await check('continueMarkdownListOnEnter continues and terminates bullets/checklists', () => {
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('- [ ] Milch', '- [ ] Milch\n'),
      '- [ ] Milch\n- [ ] '
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('- [x] Brot', '- [x] Brot\n'),
      '- [x] Brot\n- [ ] '
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('- Punkt', '- Punkt\n'),
      '- Punkt\n- '
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('* Stern', '* Stern\n'),
      '* Stern\n* '
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('- [ ] ', '- [ ] \n'),
      ''
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('Kopf\n- ', 'Kopf\n- \n'),
      'Kopf\n'
    );
    assert.strictEqual(
      tagHelper.continueMarkdownListOnEnter('Normal', 'Normal\n'),
      'Normal\n'
    );
  });

  await check('buildMarkdownExport filters archived by default and includes when enabled', () => {
    const sample = [
      { name: 'memos/1', content: 'Aktiv', visibility: 'PRIVATE', rowStatus: 'NORMAL', createTime: '2026-12-28T10:00:00Z', resources: [{ filename: 'bild.png' }] },
      { name: 'memos/2', content: 'Alt', visibility: 'PUBLIC', rowStatus: 'ARCHIVED', createTime: '2026-11-01T10:00:00Z' },
    ];
    const mdActive = exportHelper.buildMarkdownExport(sample, { includeArchived: false, username: 'Alex' });
    assert.ok(mdActive.includes('Aktiv'));
    assert.ok(mdActive.includes('bild.png'));
    assert.ok(!mdActive.includes('Alt'));

    const mdAll = exportHelper.buildMarkdownExport(sample, { includeArchived: true, username: 'Alex' });
    assert.ok(mdAll.includes('Alt'));
    assert.ok(mdAll.includes('ARCHIVIERT'));
  });

  await check('buildJsonExport outputs valid structured JSON', () => {
    const sample = [
      { name: 'memos/1', content: 'Hallo', visibility: 'PRIVATE', rowStatus: 'NORMAL', createTime: '2026-12-28T10:00:00Z' },
    ];
    const parsed = JSON.parse(
      exportHelper.buildJsonExport(sample, { includeArchived: false, username: 'Alex', serverUrl: 'https://memos.example.com' })
    );
    assert.strictEqual(parsed.count, 1);
    assert.strictEqual(parsed.memos[0].name, 'memos/1');
    assert.strictEqual(parsed.serverUrl, 'https://memos.example.com');
  });

  await check('normalizeEditorSettings validates defaults and enums', () => {
    assert.deepStrictEqual(storage.normalizeEditorSettings(null), storage.DEFAULT_EDITOR_SETTINGS);
    assert.deepStrictEqual(
      storage.normalizeEditorSettings({
        defaultVisibility: 'INVALID',
        linkPreviewsEnabled: false,
        linkTapBehavior: 'ask',
        autoListContinuation: 'nope',
      }),
      {
        defaultVisibility: 'PRIVATE',
        linkPreviewsEnabled: false,
        linkTapBehavior: 'ask',
        autoListContinuation: true,
      }
    );
  });

  await check('updateUserProfile sends Dual-API PATCH for Memos 26.x', async () => {
    const calls = [];
    const mockFetch = async (url, opts) => {
      calls.push({ url, method: opts.method, body: opts.body });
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
          name: 'users/2',
          username: 'akadmin',
          displayName: 'Alex',
          description: 'Homelab',
          email: 'kc@example.com',
        }),
      };
    };

    const res = await api.updateUserProfile({
      serverUrl: 'https://test-profile.local',
      accessToken: 'memos_pat_test',
      userId: '2',
      displayName: 'Alex',
      description: 'Homelab',
      email: 'kc@example.com',
      fetchImpl: mockFetch,
    });
    assert.strictEqual(res.displayName, 'Alex');
    const patchCall = calls.find((c) => c.method === 'PATCH');
    assert.ok(patchCall.url.includes('/api/users/2?updateMask=display_name,description,email'));
  });

  await check('fetchPersonalAccessTokens and deletePersonalAccessToken use Dual-API paths', async () => {
    const calls = [];
    const mockFetch = async (url, opts) => {
      calls.push({ url, method: opts.method });
      if (url.endsWith('/api/instance/profile')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ version: '26.11.3' }),
        };
      }
      if (opts.method === 'GET') {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            personalAccessTokens: [
              {
                name: 'users/2/personalAccessTokens/abc123',
                description: 'Android Phone',
                createdAt: '2026-12-28T10:00:00Z',
                expiresAt: null,
              },
            ],
          }),
        };
      }
      return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({}) };
    };

    const list = await api.fetchPersonalAccessTokens({
      serverUrl: 'https://test-pat.local',
      accessToken: 'memos_pat_test',
      userId: 'users/2',
      fetchImpl: mockFetch,
    });
    assert.strictEqual(list.length, 1);
    assert.strictEqual(list[0].id, 'abc123');
    assert.strictEqual(list[0].description, 'Android Phone');

    const ok = await api.deletePersonalAccessToken({
      serverUrl: 'https://test-pat.local',
      accessToken: 'memos_pat_test',
      userId: '2',
      tokenName: list[0].name,
      fetchImpl: mockFetch,
    });
    assert.strictEqual(ok, true);
    const delCall = calls.find((c) => c.method === 'DELETE');
    assert.ok(delCall.url.endsWith('/api/users/2/personalAccessTokens/abc123'));
  });

  console.log(`\nALL ${passed} SETTINGS FEATURE TESTS PASSED!`);
})().catch((err) => {
  console.error('SETTINGS FEATURE TEST FAILED:', err);
  process.exit(1);
});

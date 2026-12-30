/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');

// In-memory AsyncStorage stub shared across all tests in this process
const mockStore = new Map();
global.__mockAsyncStore = mockStore;

if (typeof moduleApi.registerHooks === 'function') {
  const asyncStorageStub = `
    const s = global.__mockAsyncStore;
    export default {
      getItem: async (k) => (s.has(k) ? s.get(k) : null),
      setItem: async (k, v) => { s.set(k, String(v)); },
      removeItem: async (k) => { s.delete(k); },
      multiRemove: async (keys) => { for (const k of keys) s.delete(k); },
    };
  `;
  moduleApi.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === '@react-native-async-storage/async-storage') {
        return {
          url: `data:text/javascript,${encodeURIComponent(asyncStorageStub)}`,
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

async function loadModule(relPath) {
  return import(pathToFileURL(path.resolve(__dirname, relPath)).href);
}

(async () => {
  const { shouldLockOnResume } = await loadModule('../src/services/appLock.js');
  const {
    normalizeAppLockSettings,
    loadServerProfiles,
    upsertServerProfile,
    setActiveServerProfile,
    deleteServerProfile,
    getServerUrl,
    getAccessToken,
  } = await loadModule('../src/services/storage.js');
  const { groupMemoReactions } = await loadModule('../src/utils/reactionHelper.js');
  const { sortMemosPinnedFirst, filterMemos } = await loadModule('../src/utils/memoFilters.js');
  const {
    clearApiCapabilitiesCache,
    togglePinMemo,
    upsertMemoReaction,
    deleteMemoReaction,
    fetchMemoComments,
    createMemoComment,
  } = await loadModule('../src/services/api.js');
  const { parseQuickCaptureUrl } = await loadModule('../src/utils/quickCaptureHelper.js');
  const withQuickCapture = require('../plugins/withQuickCapture.js');

  let passed = 0;
  async function test(name, fn) {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }

  await test('shouldLockOnResume respects enabled flag and timeout thresholds', () => {
    assert.equal(
      shouldLockOnResume({ enabled: false, timeoutSeconds: 0, backgroundedAt: 1000, now: 9999 }),
      false
    );
    assert.equal(
      shouldLockOnResume({ enabled: true, timeoutSeconds: 0, backgroundedAt: 0, now: 9999 }),
      false
    );
    assert.equal(
      shouldLockOnResume({ enabled: true, timeoutSeconds: 0, backgroundedAt: 1000, now: 1000 }),
      true
    );
    assert.equal(
      shouldLockOnResume({ enabled: true, timeoutSeconds: 60, backgroundedAt: 1000, now: 50000 }),
      false
    );
    assert.equal(
      shouldLockOnResume({ enabled: true, timeoutSeconds: 60, backgroundedAt: 1000, now: 61000 }),
      true
    );
    assert.equal(
      shouldLockOnResume({ enabled: true, timeoutSeconds: 300, backgroundedAt: 1000, now: 302000 }),
      true
    );
  });

  await test('normalizeAppLockSettings validates allowed timeouts and falls back cleanly', () => {
    assert.deepEqual(normalizeAppLockSettings(null), { enabled: false, timeoutSeconds: 0 });
    assert.deepEqual(normalizeAppLockSettings({ enabled: true, timeoutSeconds: 60 }), {
      enabled: true,
      timeoutSeconds: 60,
    });
    assert.deepEqual(normalizeAppLockSettings({ enabled: true, timeoutSeconds: 999 }), {
      enabled: true,
      timeoutSeconds: 0,
    });
  });

  await test('groupMemoReactions aggregates counts and flags current user reactions', () => {
    const grouped = groupMemoReactions(
      [
        { id: 1, reactionType: '👍', creator: 'users/1' },
        { id: 2, reactionType: '👍', creator: 'users/2' },
        { id: 3, reactionType: '🚀', creator: 'users/2' },
        { id: 4, reaction_type: '🔥', creator: '1' },
      ],
      ['users/1']
    );
    assert.equal(grouped.length, 3);
    assert.equal(grouped[0].emoji, '👍');
    assert.equal(grouped[0].count, 2);
    assert.equal(grouped[0].reactedByMe, true);
    assert.equal(grouped[0].myReaction.id, 1);

    assert.equal(grouped[1].emoji, '🚀');
    assert.equal(grouped[1].count, 1);
    assert.equal(grouped[1].reactedByMe, false);

    assert.equal(grouped[2].emoji, '🔥');
    assert.equal(grouped[2].reactedByMe, true);
  });

  await test('sortMemosPinnedFirst & filterMemos put pending > pinned > normal and hide comments', () => {
    const input = [
      { id: '1', content: 'regular A', pinned: false },
      { id: 'c1', content: 'child comment', parent: 'memos/1' },
      { id: '2', content: 'pinned B', pinned: true },
      { id: '3', content: 'offline C', isPendingSync: true },
      { id: '4', content: 'pinned D', pinned: true },
    ];
    const sorted = sortMemosPinnedFirst(input);
    assert.deepEqual(sorted.map((m) => m.id), ['3', '2', '4', '1', 'c1']);

    const filtered = filterMemos(input, {});
    assert.deepEqual(filtered.map((m) => m.id), ['3', '2', '4', '1']);
  });

  await test('togglePinMemo sends PATCH updateMask=pinned for Dual-API', async () => {
    clearApiCapabilitiesCache();
    let captured = null;
    const result = await togglePinMemo({
      serverUrl: 'https://pin-test.example.com',
      accessToken: 'tok_pin',
      memoName: 'abc123',
      pinned: true,
      fetchImpl: async (url, opts) => {
        if (url.endsWith('/api/instance/profile')) {
          return {
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ version: '26.11.3' }),
          };
        }
        captured = { url, opts };
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ name: 'memos/abc123', content: 'hello', pinned: true }),
        };
      },
    });
    assert.equal(captured.opts.method, 'PATCH');
    assert.equal(
      captured.url,
      'https://pin-test.example.com/api/memos/abc123?updateMask=pinned'
    );
    assert.equal(result.pinned, true);
  });

  await test('upsertMemoReaction and deleteMemoReaction support fallback routes', async () => {
    clearApiCapabilitiesCache();
    const calls = [];
    const created = await upsertMemoReaction({
      serverUrl: 'https://rx-test.example.com',
      accessToken: 'tok_rx',
      memoName: 'memos/m1',
      reactionType: '🔥',
      fetchImpl: async (url, opts) => {
        calls.push({ method: opts.method, url });
        if (url.endsWith('/api/instance/profile')) {
          return {
            status: 200,
            headers: { get: () => 'application/json' },
            json: async () => ({ version: '26.11.3' }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ id: 'rx99', creator: 'users/1', reactionType: '🔥' }),
        };
      },
    });
    assert.equal(created.reactionType, '🔥');
    assert.equal(created.id, 'rx99');

    const deleted = await deleteMemoReaction({
      serverUrl: 'https://rx-test.example.com',
      accessToken: 'tok_rx',
      memoName: 'memos/m1',
      reactionId: 'rx99',
      fetchImpl: async (url, opts) => {
        calls.push({ method: opts.method, url });
        if (url.includes('/api/memos/m1/reactions/rx99')) {
          return { ok: false, status: 404, text: async () => '' };
        }
        return { ok: true, status: 200, text: async () => '' };
      },
    });
    assert.equal(deleted, true);
    assert.ok(calls.some((c) => c.method === 'DELETE' && c.url.includes('/api/v1/reactions/rx99')));
  });

  await test('fetchMemoComments & createMemoComment fall back cleanly to parent filter / POST /memos', async () => {
    clearApiCapabilitiesCache();
    const seen = [];
    const mockFetch = async (url, opts) => {
      seen.push({ method: opts.method, url, body: opts.body });
      if (url.endsWith('/api/instance/profile')) {
        return {
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({ version: '26.11.3' }),
        };
      }
      if (url.endsWith('/comments')) {
        return { ok: false, status: 404, headers: { get: () => 'application/json' }, json: async () => ({}) };
      }
      if (opts.method === 'GET' && url.includes('filter=')) {
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            memos: [{ name: 'memos/c1', parent: 'memos/p1', content: 'First reply' }],
          }),
        };
      }
      if (opts.method === 'POST' && url.endsWith('/api/memos')) {
        const parsed = JSON.parse(opts.body);
        return {
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          json: async () => ({
            name: 'memos/c2',
            parent: parsed.parent,
            content: parsed.content,
          }),
        };
      }
      return { ok: false, status: 404, headers: { get: () => 'text/plain' }, json: async () => ({}) };
    };

    const list = await fetchMemoComments({
      serverUrl: 'https://cmt-test.example.com',
      accessToken: 'tok_c',
      memoName: 'memos/p1',
      fetchImpl: mockFetch,
    });
    assert.equal(list.length, 1);
    assert.equal(list[0].content, 'First reply');

    const created = await createMemoComment({
      serverUrl: 'https://cmt-test.example.com',
      accessToken: 'tok_c',
      memoName: 'memos/p1',
      content: 'Second reply',
      fetchImpl: mockFetch,
    });
    assert.equal(created.parent, 'memos/p1');
    assert.equal(created.content, 'Second reply');
  });

  await test('multi-server storage auto-migrates legacy creds, switches active, and falls back on delete', async () => {
    mockStore.clear();
    mockStore.set('@memos_server_url', 'https://alpha.example.com');
    mockStore.set('@memos_access_token', 'tok_alpha');

    const migrated = await loadServerProfiles();
    assert.equal(migrated.profiles.length, 1);
    assert.equal(migrated.profiles[0].label, 'alpha.example.com');
    assert.equal(migrated.activeProfileId, 'profile-primary');

    const added = await upsertServerProfile({
      label: 'Work Memos',
      serverUrl: 'https://work.example.com/',
      accessToken: 'Bearer tok_work',
      wireGuardTunnelName: 'office',
    });
    assert.equal(added.profiles.length, 2);

    const activated = await setActiveServerProfile(added.savedProfile.id);
    assert.equal(activated.serverUrl, 'https://work.example.com');
    assert.equal(await getServerUrl(), 'https://work.example.com');
    assert.equal(await getAccessToken(), 'tok_work');

    const afterDelete = await deleteServerProfile(added.savedProfile.id);
    assert.equal(afterDelete.profiles.length, 1);
    assert.equal(afterDelete.activeProfileId, 'profile-primary');
    assert.equal(await getServerUrl(), 'https://alpha.example.com');
  });

  await test('parseQuickCaptureUrl and withQuickCapture plugin generate valid XML & Kotlin', () => {
    assert.deepEqual(parseQuickCaptureUrl('stackedmemos://quick-capture'), {
      action: 'quick-capture',
      mode: 'memo',
    });
    assert.deepEqual(parseQuickCaptureUrl('stackedmemos://quick-capture?mode=todo'), {
      action: 'quick-capture',
      mode: 'todo',
    });
    assert.equal(parseQuickCaptureUrl('https://example.com/foo'), null);

    const xml = withQuickCapture.buildShortcutsXml('io.github.swayvsys.stackedmemos');
    assert.ok(xml.includes('quick_capture_memo'));
    assert.ok(xml.includes('quick_capture_todo'));
    assert.ok(xml.includes('stackedmemos://quick-capture?mode=todo'));

    const kt = withQuickCapture.buildQuickCaptureTileKotlin('io.github.swayvsys.stackedmemos');
    assert.ok(kt.includes('class QuickCaptureTileService : TileService()'));
    assert.ok(kt.includes('PendingIntent.getActivity'));
    assert.ok(kt.includes('stackedmemos://quick-capture'));
  });

  const {
    parseDocumentLines,
    splitChecklistCompleted,
    updateLineTextAt,
    indentLineAt,
    moveLineToIndex,
    insertChildCheckboxAfter,
    appendChecklistItem,
    deleteLineAt,
    clearCompletedCheckboxes,
    convertLineTypeAt,
    applyMarkdownFormat,
  } = await loadModule('../src/utils/advancedEditorHelper.js');

  await test('parseDocumentLines and splitChecklistCompleted parse headings, nested tasks, and protect code fences', () => {
    const doc = [
      '# Shopping',
      '- [ ] Butter',
      '  - [x] Salted',
      '- [x] Milk',
      '```md',
      '- [x] Inside code fence',
      '```',
      '',
      'Plain note',
    ].join('\n');

    const parsed = parseDocumentLines(doc);
    assert.equal(parsed[0].type, 'heading');
    assert.equal(parsed[0].level, 1);
    assert.equal(parsed[1].type, 'checkbox');
    assert.equal(parsed[1].indentLevel, 0);
    assert.equal(parsed[2].type, 'checkbox');
    assert.equal(parsed[2].indentLevel, 1);
    assert.equal(parsed[2].checked, true);
    assert.equal(parsed[5].type, 'text');
    assert.equal(parsed[7].type, 'blank');

    const { openItems, completedItems } = splitChecklistCompleted(parsed);
    assert.deepEqual(completedItems.map((i) => i.lineIndex), [2, 3]);
    assert.deepEqual(openItems.map((i) => i.lineIndex), [0, 1, 4, 5, 6, 8]);
  });

  await test('advancedEditorHelper mutations preserve structure, indent bounds, and line indices', () => {
    let doc = '# Title\n- [ ] Task A\n- [ ] Task B\n- [x] Done C';

    doc = updateLineTextAt(doc, 1, 'Task A updated');
    assert.equal(doc.split('\n')[1], '- [ ] Task A updated');

    doc = indentLineAt(doc, 2, 1);
    assert.equal(doc.split('\n')[2], '  - [ ] Task B');
    doc = indentLineAt(doc, 2, -1);
    assert.equal(doc.split('\n')[2], '- [ ] Task B');
    doc = indentLineAt(doc, 2, -1);
    assert.equal(doc.split('\n')[2], '- [ ] Task B');

    doc = moveLineToIndex(doc, 2, 1);
    assert.equal(doc.split('\n')[1], '- [ ] Task B');
    assert.equal(doc.split('\n')[2], '- [ ] Task A updated');

    const sub = insertChildCheckboxAfter(doc, 1, 'Subtask');
    assert.equal(sub.insertedLineIndex, 2);
    assert.equal(sub.content.split('\n')[2], '  - [ ] Subtask');

    const app = appendChecklistItem(sub.content, 'Last', 0);
    assert.equal(app.content.split('\n')[app.insertedLineIndex], '- [ ] Last');

    const deleted = deleteLineAt(app.content, 2);
    assert.ok(!deleted.includes('Subtask'));

    const cleared = clearCompletedCheckboxes(deleted);
    assert.ok(!cleared.includes('Done C'));

    const converted = convertLineTypeAt('# Heading', 0, 'checkbox');
    assert.equal(converted, '- [ ] Heading');
  });

  await test('applyMarkdownFormat supports all toolbar actions cleanly', () => {
    assert.equal(
      applyMarkdownFormat('Hello', { start: 2, end: 2 }, 'h1').content,
      '# Hello'
    );
    assert.equal(
      applyMarkdownFormat('# Hello', { start: 3, end: 3 }, 'h2').content,
      '## Hello'
    );
    assert.equal(
      applyMarkdownFormat('## Hello', { start: 3, end: 3 }, 'plain').content,
      'Hello'
    );
    assert.equal(
      applyMarkdownFormat('Hello', { start: 0, end: 5 }, 'bold').content,
      '**Hello**'
    );
    assert.equal(
      applyMarkdownFormat('Hello', { start: 0, end: 5 }, 'italic').content,
      '*Hello*'
    );
    assert.equal(
      applyMarkdownFormat('Item', { start: 0, end: 0 }, 'bullet').content,
      '- Item'
    );
    assert.equal(
      applyMarkdownFormat('Item', { start: 0, end: 0 }, 'numbered').content,
      '1. Item'
    );
    assert.equal(
      applyMarkdownFormat('Item', { start: 0, end: 0 }, 'checkbox').content,
      '- [ ] Item'
    );
    assert.equal(
      applyMarkdownFormat('foo', { start: 0, end: 3 }, 'code').content,
      '`foo`'
    );
    assert.equal(
      applyMarkdownFormat('note', { start: 4, end: 4 }, 'tag').content,
      'note #'
    );
  });

  await test('performance & AdminSystemScreen static regression checks pass', () => {
    const memoCardSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/components/MemoCard.js'),
      'utf8'
    );
    assert.ok(memoCardSrc.includes('export default memo(MemoCard)'));
    assert.ok(memoCardSrc.includes('if (serverUrl && accessToken) return undefined;'));

    const sysSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/screens/admin/AdminSystemScreen.js'),
      'utf8'
    );
    assert.ok(!/space-[xy]-\d/.test(sysSrc), 'AdminSystemScreen must not use broken NativeWind space-x/space-y classes');
  });

  console.log(`\nALL ${passed} V1.1 FEATURE TESTS PASSED!`);
})().catch((err) => {
  console.error('V1.1 FEATURE TEST FAILED:', err);
  process.exit(1);
});

/* global __dirname */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const moduleApi = require('node:module');
const path = require('node:path');
const { pathToFileURL, fileURLToPath } = require('node:url');

if (typeof moduleApi.registerHooks === 'function') {
  const asyncStorageStub = `
    const store = new Map();
    export default {
      getItem: async (k) => (store.has(k) ? store.get(k) : null),
      setItem: async (k, v) => { store.set(k, String(v)); },
      removeItem: async (k) => { store.delete(k); },
      multiRemove: async (keys) => { for (const k of keys) store.delete(k); },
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

function toFileUrl(rel) {
  return pathToFileURL(path.resolve(__dirname, '..', rel)).href;
}

(async () => {
  const i18n = await import(toFileUrl('src/i18n/translations.js'));
  const storage = await import(toFileUrl('src/services/storage.js'));
  const formatDate = await import(toFileUrl('src/utils/formatDate.js'));
  const memoFilters = await import(toFileUrl('src/utils/memoFilters.js'));
  const colors = await import(toFileUrl('src/theme/colors.js'));

  let passed = 0;
  function check(name, fn) {
    fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }
  async function checkAsync(name, fn) {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  }

  check('DEFAULT_LANGUAGE is en and supports en + de', () => {
    assert.strictEqual(i18n.DEFAULT_LANGUAGE, 'en');
    assert.deepStrictEqual(i18n.VALID_LANGUAGE_IDS, ['en', 'de']);
  });

  check('EN and DE dictionaries share identical non-empty key sets', () => {
    const enKeys = Object.keys(i18n.TRANSLATIONS.en).sort();
    const deKeys = Object.keys(i18n.TRANSLATIONS.de).sort();
    assert.deepStrictEqual(deKeys, enKeys);
    for (const key of enKeys) {
      assert.strictEqual(typeof i18n.TRANSLATIONS.en[key], 'string');
      assert.ok(i18n.TRANSLATIONS.en[key].length > 0, `Empty en key: ${key}`);
      assert.strictEqual(typeof i18n.TRANSLATIONS.de[key], 'string');
      assert.ok(i18n.TRANSLATIONS.de[key].length > 0, `Empty de key: ${key}`);
    }
  });

  check('every theme subtitle and terminal placeholder exists in both EN and DE', () => {
    for (const theme of colors.THEME_LIST) {
      const subKey = `theme.${theme.id}.subtitle`;
      assert.ok(i18n.TRANSLATIONS.en[subKey], `Missing ${subKey} (en)`);
      assert.ok(i18n.TRANSLATIONS.de[subKey], `Missing ${subKey} (de)`);
      if (theme.isTerminal) {
        const phKey = `theme.${theme.id}.placeholder`;
        assert.ok(i18n.TRANSLATIONS.en[phKey], `Missing ${phKey} (en)`);
        assert.ok(i18n.TRANSLATIONS.de[phKey], `Missing ${phKey} (de)`);
      }
    }
  });

  check('translate interpolates params and falls back cleanly', () => {
    assert.strictEqual(
      i18n.translate('en', 'explore.all', { count: 12 }),
      'All (12)'
    );
    assert.strictEqual(
      i18n.translate('de', 'explore.all', { count: 12 }),
      'Alle (12)'
    );
    assert.strictEqual(i18n.translate('fr', 'tab.settings'), 'Settings');
    assert.strictEqual(i18n.translate('en', 'nonexistent.key'), 'nonexistent.key');
  });

  await checkAsync('storage persists language and neutralizes public defaults', async () => {
    assert.strictEqual(await storage.getLanguage(), 'en');
    assert.strictEqual(await storage.saveLanguage('de'), 'de');
    assert.strictEqual(await storage.getLanguage(), 'de');
    assert.strictEqual(await storage.saveLanguage('xx'), 'en');
    assert.strictEqual(await storage.getLanguage(), 'en');

    const wg = await storage.loadWireGuardSettings();
    assert.strictEqual(wg.enabled, false);
    assert.strictEqual(wg.tunnelName, '');
    assert.strictEqual(await storage.getUsername(), 'User');
  });

  check('formatRelativeTime and memoFilters localize EN and DE', () => {
    const justNow = new Date(Date.now() - 5000).toISOString();
    assert.strictEqual(formatDate.formatRelativeTime(justNow, 'en'), 'just now');
    assert.strictEqual(formatDate.formatRelativeTime(justNow, 'de'), 'gerade eben');
    assert.strictEqual(memoFilters.generateMonthGrid(2026, 0, 'en').monthTitle, 'January 2026');
    assert.strictEqual(memoFilters.generateMonthGrid(2026, 0, 'de').monthTitle, 'Januar 2026');
  });

  check('no personal homelab or author identifiers remain in app code', () => {
    const forbidden = [
      'kcbra',
      '192.168.10.24',
      'home.arpa',
      'authentik Default Admin',
      "DEFAULT_WIREGUARD_TUNNEL = 'handy'",
      'wireGuardTunnelName = \'handy\'',
      'placeholder="handy"',
      'tokenStart:',
      'tokenEnd:',
      'headerPreview:',
    ];
    const root = path.resolve(__dirname, '..');
    const files = [path.join(root, 'App.js'), path.join(root, 'app.json')];
    const exts = ['.js', '.gradle', '.kt', '.json'];
    function walk(dir) {
      if (!fs.existsSync(dir)) return;
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (exts.some((ext) => ent.name.endsWith(ext))) files.push(full);
      }
    }
    walk(path.join(root, 'src'));
    walk(path.join(root, 'modules'));
    const hits = [];
    for (const full of files) {
      const content = fs.readFileSync(full, 'utf8');
      const rel = path.relative(root, full).replace(/\\/g, '/');
      for (const needle of forbidden) {
        if (content.includes(needle)) {
          hits.push(`${rel}: ${needle}`);
        }
      }
    }
    assert.deepStrictEqual(hits, []);
  });

  console.log(`\nALL ${passed} I18N & PUBLIC-RELEASE TESTS PASSED!`);
})().catch((err) => {
  console.error('I18N TEST FAILED:', err);
  process.exit(1);
});

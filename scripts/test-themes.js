const assert = require('assert');
const fs = require('fs');
const moduleApi = require('node:module');
const path = require('path');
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

// Load ES module colors.js cleanly via dynamic import (Node 22+/26)
(async () => {
  const colorsUrl =
    'file:///' +
    path.resolve(__dirname, '../src/theme/colors.js').replace(/\\/g, '/');
  const storageUrl =
    'file:///' +
    path.resolve(__dirname, '../src/services/storage.js').replace(/\\/g, '/');
  const mod = await import(colorsUrl);
  const storage = await import(storageUrl);

  const { DEFAULT_THEME_ID, THEMES, THEME_LIST, getThemeById, COLORS, RADII } =
    mod;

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

  check('DEFAULT_THEME_ID is obsidian', () => {
    assert.strictEqual(DEFAULT_THEME_ID, 'obsidian');
  });

  check('THEME_LIST contains all 14 themes in order', () => {
    assert.deepStrictEqual(
      THEME_LIST.map((t) => t.id),
      [
        'obsidian',
        'graphite',
        'sysadmin',
        'devops',
        'proxmox',
        'netops',
        'nord',
        'ansible',
        'secops',
        'matrix',
        'cyberdeck',
        'amber',
        'bsod',
        'gruvbox',
      ]
    );
  });

  check('all themes share identical color key sets with obsidian', () => {
    const obsKeys = Object.keys(THEMES.obsidian.colors).sort();
    for (const theme of THEME_LIST) {
      const themeKeys = Object.keys(theme.colors).sort();
      assert.deepStrictEqual(themeKeys, obsKeys, `${theme.id} color keys mismatch`);
    }
  });

  check('all theme color tokens are non-empty strings', () => {
    for (const theme of THEME_LIST) {
      assert.strictEqual(theme.swatches.length, 4);
      for (const [k, v] of Object.entries(theme.colors)) {
        assert.strictEqual(typeof v, 'string', `${theme.id}.${k} must be string`);
        assert.ok(v.trim().length > 0, `${theme.id}.${k} must not be empty`);
      }
    }
  });

  check('obsidian matches screenshot monochrome palette', () => {
    assert.strictEqual(THEMES.obsidian.colors.background, '#0f0f0f');
    assert.strictEqual(THEMES.obsidian.colors.card, '#1a1a1a');
    assert.strictEqual(THEMES.obsidian.colors.previewCard, '#1c1c1c');
    assert.strictEqual(THEMES.obsidian.colors.foreground, '#ededed');
  });

  check('all 12 terminal themes (6 ops + 6 retro) define metadata, badge, cardRadius, and swatches', () => {
    const stdThemes = THEME_LIST.filter((t) => t.category === 'standard');
    const opsThemes = THEME_LIST.filter((t) => t.category === 'ops');
    const retroThemes = THEME_LIST.filter((t) => t.category === 'retro');
    assert.strictEqual(stdThemes.length, 2);
    assert.strictEqual(opsThemes.length, 6);
    assert.strictEqual(retroThemes.length, 6);

    const terminalThemes = [...opsThemes, ...retroThemes];
    assert.strictEqual(terminalThemes.length, 12);
    const requiredPromptFields = [
      'userPrefix',
      'sysTag',
      'okStatus',
      'promptHost',
      'promptPath',
      'placeholder',
      'cardPrefix',
    ];
    for (const theme of terminalThemes) {
      assert.strictEqual(theme.isTerminal, true, `${theme.id} must set isTerminal=true`);
      assert.strictEqual(typeof theme.badge, 'string', `${theme.id} missing badge`);
      assert.ok(theme.badge.length > 0, `${theme.id} empty badge`);
      assert.strictEqual(typeof theme.cardRadius, 'number', `${theme.id} missing cardRadius`);
      assert.strictEqual(theme.swatches.length, 4, `${theme.id} must have 4 swatches`);
      assert.ok(theme.terminal && typeof theme.terminal === 'object', `${theme.id} missing terminal`);
      for (const field of requiredPromptFields) {
        assert.strictEqual(
          typeof theme.terminal[field],
          'string',
          `${theme.id}.terminal.${field} must be string`
        );
        assert.ok(
          theme.terminal[field].length > 0,
          `${theme.id}.terminal.${field} must not be empty`
        );
      }
      assert.strictEqual(getThemeById(theme.id).id, theme.id);
    }
    for (const theme of stdThemes) {
      assert.strictEqual(theme.isTerminal, false);
      assert.strictEqual(theme.terminal, null);
    }
  });

  check('graphite preserves original soft-graphite palette', () => {
    assert.strictEqual(THEMES.graphite.colors.background, '#1d1f23');
    assert.strictEqual(THEMES.graphite.colors.card, '#25282c');
    assert.strictEqual(THEMES.graphite.colors.primary, '#5b97d3');
    assert.strictEqual(THEMES.graphite.colors.foreground, '#dbdee2');
  });

  check('getThemeById returns expected theme and falls back to obsidian', () => {
    assert.strictEqual(getThemeById('obsidian').id, 'obsidian');
    assert.strictEqual(getThemeById('graphite').id, 'graphite');
    assert.strictEqual(getThemeById('nonexistent').id, 'obsidian');
    assert.strictEqual(getThemeById(null).id, 'obsidian');
    assert.strictEqual(COLORS.background, THEMES.obsidian.colors.background);
    assert.strictEqual(RADII.card, 20);
  });

  check('no legacy hardcoded theme hex codes or arbitrary TW color classes remain', () => {
    const legacyHex = [
      '#1d1f23',
      '#16191c',
      '#25282c',
      '#34383e',
      '#32363c',
      '#dbdee2',
      '#a2a5a9',
      '#7a7f86',
      '#5b97d3',
      '#7cb2e8',
      '#6ea8e0',
      '#2a3039',
      '#1c1e22',
      '#3a3f46',
      '#43484f',
    ];
    const twRegex = /(?:bg|text|border|placeholder)-\[#/i;
    const root = path.resolve(__dirname, '..');
    const files = [path.join(root, 'App.js')];
    function walk(dir) {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.name.endsWith('.js')) files.push(full);
      }
    }
    walk(path.join(root, 'src'));

    const violations = [];
    for (const full of files) {
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (rel === 'src/theme/colors.js') continue;
      const content = fs.readFileSync(full, 'utf8');
      const lower = content.toLowerCase();
      for (const hex of legacyHex) {
        if (lower.includes(hex)) {
          violations.push(`${rel}: legacy hex ${hex}`);
        }
      }
      if (twRegex.test(content)) {
        violations.push(`${rel}: arbitrary Tailwind hex class`);
      }
    }
    assert.deepStrictEqual(violations, []);
  });

  await checkAsync('storage persists every theme ID in THEME_LIST and falls back on unknown ID', async () => {
    assert.deepStrictEqual(
      storage.VALID_THEME_IDS,
      THEME_LIST.map((t) => t.id)
    );
    for (const theme of THEME_LIST) {
      const saved = await storage.saveThemeId(theme.id);
      assert.strictEqual(saved, theme.id, `saveThemeId(${theme.id}) returned ${saved}`);
      const loaded = await storage.getThemeId();
      assert.strictEqual(loaded, theme.id, `getThemeId() returned ${loaded} after saving ${theme.id}`);
    }
    const fallbackSaved = await storage.saveThemeId('does-not-exist');
    assert.strictEqual(fallbackSaved, DEFAULT_THEME_ID);
    const fallbackLoaded = await storage.getThemeId();
    assert.strictEqual(fallbackLoaded, DEFAULT_THEME_ID);
  });

  console.log(`\nALL ${passed} THEME TESTS PASSED!`);
})().catch((err) => {
  console.error('THEME TEST FAILED:', err);
  process.exit(1);
});

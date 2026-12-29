/* global __dirname */
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function runTests() {
  const modPath = path.resolve(__dirname, '../src/utils/linkParser.js');
  const {
    normalizeClickableUrl,
    parseMemoLineTokens,
    hasExternalLink,
    extractDisplayHostname,
    extractStandaloneWebLink,
    extractInlinePreviewUrls,
  } = await import(pathToFileURL(modPath).href);

  const cases = [];
  const test = (name, fn) => cases.push({ name, fn });

  const linksOf = (line) =>
    parseMemoLineTokens(line).filter((t) => t.type === 'link');
  const tagsOf = (line) =>
    parseMemoLineTokens(line).filter((t) => t.type === 'tag');

  test('explicit https and http URLs (ports, IP, query, fragment)', () => {
    const line =
      'Docs https://docs.expo.dev/guides?foo=1&bar=2#intro und http://192.168.1.10:8080/api/v1';
    const links = linksOf(line);
    assert.equal(links.length, 2);
    assert.equal(links[0].url, 'https://docs.expo.dev/guides?foo=1&bar=2#intro');
    assert.equal(links[0].displayText, 'https://docs.expo.dev/guides?foo=1&bar=2#intro');
    assert.equal(links[0].kind, 'web');
    assert.equal(links[1].url, 'http://192.168.1.10:8080/api/v1');
    assert.equal(tagsOf(line).length, 0);
  });

  test('http localhost with port', () => {
    const links = linksOf('Lokal: http://localhost:3000/test');
    assert.equal(links.length, 1);
    assert.equal(links[0].url, 'http://localhost:3000/test');
  });

  test('trailing punctuation stripped and kept as plain text', () => {
    for (const punct of ['.', ',', '!', '?', ':', ';']) {
      const tokens = parseMemoLineTokens(`Schau https://example.com${punct}`);
      const link = tokens.find((t) => t.type === 'link');
      assert.ok(link, `Expected link for punctuation ${punct}`);
      assert.equal(link.url, 'https://example.com');
      assert.equal(link.displayText, 'https://example.com');
      const last = tokens[tokens.length - 1];
      assert.equal(last.type, 'text');
      assert.equal(last.value, punct);
    }
  });

  test('enclosing parentheses stripped from URL', () => {
    const tokens = parseMemoLineTokens('Siehe (https://example.com/path).');
    const link = tokens.find((t) => t.type === 'link');
    assert.ok(link);
    assert.equal(link.url, 'https://example.com/path');
    assert.equal(tokens[tokens.length - 1].value, ').');
  });

  test('balanced parentheses preserved inside URL', () => {
    const url = 'https://en.wikipedia.org/wiki/React_(software)';
    const tokens = parseMemoLineTokens(`Link: ${url}!`);
    const link = tokens.find((t) => t.type === 'link');
    assert.ok(link);
    assert.equal(link.url, url);
    assert.equal(link.displayText, url);
    assert.equal(tokens[tokens.length - 1].value, '!');
  });

  test('www. URLs normalized to https://', () => {
    const links = linksOf('Suche auf www.google.de und www.youtube.com/watch?v=123');
    assert.equal(links.length, 2);
    assert.equal(links[0].url, 'https://www.google.de');
    assert.equal(links[0].displayText, 'www.google.de');
    assert.equal(links[1].url, 'https://www.youtube.com/watch?v=123');
    assert.equal(links[1].displayText, 'www.youtube.com/watch?v=123');
  });

  test('bare domains normalized to https://', () => {
    const links = linksOf(
      'Repo github.com/swayvsys/memos-mobile, News heise.de und docs.expo.dev'
    );
    assert.equal(links.length, 3);
    assert.equal(links[0].url, 'https://github.com/swayvsys/memos-mobile');
    assert.equal(links[1].url, 'https://heise.de');
    assert.equal(links[2].url, 'https://docs.expo.dev');
  });

  test('non-link false positives are ignored', () => {
    const falsePositives = [
      'Version v0.24.0 ist aktuell',
      'Datei photo.png gespeichert',
      'Bearbeite main.js und config.yml',
      'Hallo.Welt ist kein Link',
      'Notiz in notes.txt und backup.zip',
      'App build.apk installieren',
    ];
    for (const line of falsePositives) {
      assert.equal(linksOf(line).length, 0, `Unexpected link in: "${line}"`);
      assert.equal(hasExternalLink(line), false, `hasExternalLink should be false for: "${line}"`);
    }
  });

  test('Markdown external links vs internal memo links', () => {
    const md = linksOf('[Expo Docs](https://docs.expo.dev)');
    assert.equal(md.length, 1);
    assert.equal(md[0].displayText, 'Expo Docs');
    assert.equal(md[0].url, 'https://docs.expo.dev');
    assert.equal(md[0].kind, 'web');

    const mdParens = linksOf('[React Wiki](https://en.wikipedia.org/wiki/React_(software))');
    assert.equal(mdParens.length, 1);
    assert.equal(mdParens[0].url, 'https://en.wikipedia.org/wiki/React_(software)');

    assert.equal(linksOf('[Notiz: test](memos/123)').length, 0);
    assert.equal(linksOf('![[memos/123]]').length, 0);
    assert.equal(linksOf('![Bild](https://example.com/a.png)').length, 0);
  });

  test('email, mailto:, and tel: links', () => {
    const links = linksOf('Mail test@example.com oder mailto:admin@heise.de oder tel:+49123456789');
    assert.equal(links.length, 3);
    assert.equal(links[0].url, 'mailto:test@example.com');
    assert.equal(links[0].kind, 'email');
    assert.equal(links[1].url, 'mailto:admin@heise.de');
    assert.equal(links[1].kind, 'email');
    assert.equal(links[2].url, 'tel:+49123456789');
    assert.equal(links[2].kind, 'phone');

    assert.equal(linksOf('Nummer 0123456789').length, 0);
  });

  test('mixed #tags and URL fragments', () => {
    const line = 'Lies https://example.com/docs#intro später #todo #lesen';
    const links = linksOf(line);
    const tags = tagsOf(line);
    assert.equal(links.length, 1);
    assert.equal(links[0].url, 'https://example.com/docs#intro');
    assert.deepEqual(
      tags.map((t) => t.tag),
      ['todo', 'lesen']
    );
  });

  test('unsafe schemes are rejected', () => {
    assert.equal(normalizeClickableUrl('javascript:alert(1)'), null);
    assert.equal(normalizeClickableUrl('data:text/html,<h1>x</h1>'), null);
    assert.equal(normalizeClickableUrl('file:///etc/passwd'), null);
    assert.equal(normalizeClickableUrl('memos/123'), null);
    assert.equal(linksOf('javascript:alert(1)').length, 0);
    assert.equal(linksOf('[böse](javascript:alert(1))').length, 0);
    assert.equal(linksOf('file:///etc/passwd').length, 0);
  });

  test('hasExternalLink works across multiple lines', () => {
    assert.equal(hasExternalLink('Zeile 1\nSiehe heise.de\nZeile 3'), true);
    assert.equal(hasExternalLink('Zeile 1\nNur #tag\n![[memos/1]]'), false);
    assert.equal(hasExternalLink(''), false);
  });

  test('works when Hermes URL.hostname / URL.protocol throw not implemented', () => {
    const OriginalURL = globalThis.URL;
    globalThis.URL = class MockHermesURL {
      get hostname() {
        throw new Error('URL.hostname is not implemented');
      }
      get protocol() {
        throw new Error('URL.protocol is not implemented');
      }
    };
    try {
      assert.equal(normalizeClickableUrl('https://www.heise.de'), 'https://www.heise.de');
      assert.equal(normalizeClickableUrl('beszel.dev/guide'), 'https://beszel.dev/guide');
      assert.equal(normalizeClickableUrl('https://we.tl/t-Qmdm'), 'https://we.tl/t-Qmdm');
      assert.equal(
        normalizeClickableUrl('http://192.168.1.10:8080/api'),
        'http://192.168.1.10:8080/api'
      );
      assert.equal(normalizeClickableUrl('http://192.168.1.10:99999/api'), null);
      assert.equal(normalizeClickableUrl('http://..bad/path'), null);
      const links = linksOf(
        'https://www.heise.de beszel.dev/guide https://we.tl/t-Qmdm http://192.168.1.10:8080/api'
      );
      assert.equal(links.length, 4);
    } finally {
      globalThis.URL = OriginalURL;
    }
  });

  test('long JWT token and 5000-char string do not overflow or match as links', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJzdWIiOiIyIiwibmFtZSI6ImFrYWRtaW4iLCJpYXQiOjE3NzA5MTI5NTAsImV4cCI6MTkwMDAwMDAwMH0.' +
      'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_'.repeat(4);
    assert.equal(linksOf(jwt).length, 0);
    assert.equal(hasExternalLink(jwt), false);

    const longWord = 'a.b-c_d'.repeat(720);
    assert.ok(longWord.length > 5000);
    assert.equal(linksOf(longWord).length, 0);
    assert.equal(hasExternalLink(longWord), false);
  });

  test('Markdown link inside parentheses and German umlaut tag with punctuation', () => {
    const tokens = parseMemoLineTokens('([Expo Docs](https://docs.expo.dev)) und #prüfung,');
    const link = tokens.find((t) => t.type === 'link');
    const tag = tokens.find((t) => t.type === 'tag');
    assert.ok(link);
    assert.equal(link.displayText, 'Expo Docs');
    assert.equal(link.url, 'https://docs.expo.dev');
    assert.ok(tag);
    assert.equal(tag.tag, 'prüfung');
    assert.equal(tag.displayText, '#prüfung');
    assert.equal(tokens[tokens.length - 1].value, ',');
  });

  test('bare we.tl domain is recognized', () => {
    const links = linksOf('Download: we.tl/t-Qmdm123');
    assert.equal(links.length, 1);
    assert.equal(links[0].url, 'https://we.tl/t-Qmdm123');
    assert.equal(links[0].kind, 'web');
  });

  test('extractDisplayHostname parses hosts without URL()', () => {
    assert.equal(extractDisplayHostname('https://www.heise.de/news/1'), 'heise.de');
    assert.equal(extractDisplayHostname('https://github.com/ctrliq/ascender'), 'github.com');
    assert.equal(extractDisplayHostname('http://192.168.1.10:5230/x'), '192.168.1.10');
    assert.equal(extractDisplayHostname('https://user:pass@WWW.Example.org:8443?a=1'), 'example.org');
    assert.equal(extractDisplayHostname('mailto:test@example.com'), '');
    assert.equal(extractDisplayHostname(''), '');
    assert.equal(extractDisplayHostname(null), '');
  });

  test('extractStandaloneWebLink matches only bare web links', () => {
    assert.deepEqual(extractStandaloneWebLink('  https://www.heise.de/news/1  '), {
      url: 'https://www.heise.de/news/1',
      displayText: 'https://www.heise.de/news/1',
    });
    assert.deepEqual(extractStandaloneWebLink('beszel.dev/guide'), {
      url: 'https://beszel.dev/guide',
      displayText: 'beszel.dev/guide',
    });
    assert.equal(extractStandaloneWebLink('[Heise](https://www.heise.de)'), null);
    assert.equal(extractStandaloneWebLink('Schau mal https://www.heise.de'), null);
    assert.equal(extractStandaloneWebLink('mailto:test@example.com'), null);
    assert.equal(extractStandaloneWebLink('tel:+49123456'), null);
  });

  test('extractInlinePreviewUrls deduplicates, excludes standalone, caps at 2, ignores non-web', () => {
    const text = [
      'https://standalone.example.com',
      'Siehe https://one.example.com und https://one.example.com',
      'Mail test@example.com und Tel tel:+49123456',
      'Auch https://two.example.com und https://three.example.com',
    ].join('\n');
    const excluded = new Set(['https://standalone.example.com']);
    assert.deepEqual(extractInlinePreviewUrls(text, excluded, 2), [
      'https://one.example.com',
      'https://two.example.com',
    ]);
  });

  let passed = 0;
  for (const { name, fn } of cases) {
    try {
      fn();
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

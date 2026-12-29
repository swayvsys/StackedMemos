/**
 * Utilities for detecting, validating, and tokenizing clickable hyperlinks
 * and #tags inside memo content.
 *
 * Intentionally avoids complex/nested regular expressions and `new URL()`
 * so it never hits Hermes's "Maximum regex stack depth reached" error or
 * unimplemented URL.hostname/URL.protocol getters on React Native.
 */

const ALLOWED_TLD_SET = new Set([
  'com',
  'de',
  'org',
  'net',
  'io',
  'dev',
  'app',
  'ai',
  'co',
  'eu',
  'ch',
  'at',
  'uk',
  'me',
  'info',
  'biz',
  'xyz',
  'gg',
  'tv',
  'be',
  'ly',
  'to',
  'tl',
  'tech',
  'cloud',
  'online',
  'site',
  'store',
  'blog',
  'news',
  'wiki',
  'edu',
  'gov',
  'pro',
  'page',
  'link',
  'fm',
  'nl',
  'fr',
  'es',
  'it',
  'cz',
  'se',
  'no',
  'dk',
  'fi',
  'jp',
  'kr',
  'au',
  'ca',
  'us',
]);

// Flat, non-nested regexes only (safe on Hermes for arbitrarily long strings).
const WHITESPACE_CHAR_REGEX = /\s/;
const INVALID_URL_CHAR_REGEX = /[\s<>"']/;
const HOST_LABEL_REGEX = /^[a-zA-Z0-9-]+$/;
const IPV6_HOST_REGEX = /^\[[0-9a-fA-F:]+\]$/;
const HTTP_HOST_CHAR_REGEX = /^[a-zA-Z0-9._-]+$/;
const ASCII_LETTERS_REGEX = /^[a-zA-Z]+$/;
const DIGITS_ONLY_REGEX = /^[0-9]+$/;
const EMAIL_LOCAL_REGEX = /^[a-zA-Z0-9._%+-]+$/;
const TEL_BODY_REGEX = /^\+?[0-9][0-9()\-./]*$/;
const TAG_TOKEN_REGEX = /^#[\w\u00C0-\u017F]+$/;
const OPENING_DELIMITERS = new Set(['(', '<', '{', '"', "'"]);
const TRAILING_PUNCT_SET = new Set(['.', ',', ';', ':', '!', '?', "'", '"']);
const CLOSING_TO_OPENING = {
  ')': '(',
  ']': '[',
  '}': '{',
};

function countChar(str, char) {
  let count = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str[i] === char) count += 1;
  }
  return count;
}

/**
 * Strips trailing sentence punctuation and unbalanced closing brackets
 * from a matched word while keeping balanced pairs like Wikipedia links intact.
 */
function trimTrailingUrlPunctuation(raw) {
  let end = raw.length;

  while (end > 0) {
    const lastChar = raw[end - 1];

    if (TRAILING_PUNCT_SET.has(lastChar)) {
      end -= 1;
      continue;
    }

    const openChar = CLOSING_TO_OPENING[lastChar];
    if (openChar) {
      const slice = raw.slice(0, end);
      const openCount = countChar(slice, openChar);
      const closeCount = countChar(slice, lastChar);
      if (closeCount > openCount) {
        end -= 1;
        continue;
      }
    }

    break;
  }

  return raw.slice(0, end);
}

function isValidHostnameLabel(label) {
  if (!label || label.length > 63) return false;
  if (label.startsWith('-') || label.endsWith('-')) return false;
  return HOST_LABEL_REGEX.test(label);
}

function isValidPort(portStr) {
  if (!portStr || portStr.length > 5 || !DIGITS_ONLY_REGEX.test(portStr)) {
    return false;
  }
  const portNum = Number(portStr);
  return Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535;
}

/**
 * Extracts the authority (host[:port]) substring after an optional scheme.
 */
function extractAuthority(str) {
  let end = str.length;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '/' || ch === '?' || ch === '#') {
      end = i;
      break;
    }
  }
  return str.slice(0, end);
}

/**
 * Parses host and optional port from an authority string, including IPv6 literals.
 */
function parseHostAndPort(authority) {
  if (!authority) return null;

  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    if (closeIdx === -1) return null;
    const host = authority.slice(0, closeIdx + 1);
    if (!IPV6_HOST_REGEX.test(host)) return null;

    const rest = authority.slice(closeIdx + 1);
    if (!rest) return { host, port: undefined };
    if (!rest.startsWith(':')) return null;

    const port = rest.slice(1);
    if (!isValidPort(port)) return null;
    return { host, port };
  }

  const colonIdx = authority.indexOf(':');
  if (colonIdx === -1) {
    return { host: authority, port: undefined };
  }

  // Multiple colons outside brackets are invalid for host:port.
  if (authority.indexOf(':', colonIdx + 1) !== -1) {
    return null;
  }

  const host = authority.slice(0, colonIdx);
  const port = authority.slice(colonIdx + 1);
  if (!host || !isValidPort(port)) return null;
  return { host, port };
}

function hasValidHttpHost(host) {
  if (!host) return false;
  if (host.startsWith('[')) {
    return IPV6_HOST_REGEX.test(host);
  }
  if (host.startsWith('.') || host.endsWith('.') || host.includes('..')) {
    return false;
  }
  return HTTP_HOST_CHAR_REGEX.test(host);
}

function isValidHttpUrl(candidate) {
  if (!candidate || INVALID_URL_CHAR_REGEX.test(candidate)) return false;

  const lower = candidate.toLowerCase();
  let rest = '';
  if (lower.startsWith('https://')) {
    rest = candidate.slice(8);
  } else if (lower.startsWith('http://')) {
    rest = candidate.slice(7);
  } else {
    return false;
  }

  const authority = extractAuthority(rest);
  const parsed = parseHostAndPort(authority);
  if (!parsed) return false;

  return hasValidHttpHost(parsed.host);
}

function isValidEmail(candidate) {
  if (!candidate || INVALID_URL_CHAR_REGEX.test(candidate)) return false;

  const atIdx = candidate.indexOf('@');
  if (atIdx <= 0 || atIdx === candidate.length - 1) return false;
  if (candidate.indexOf('@', atIdx + 1) !== -1) return false;

  const localPart = candidate.slice(0, atIdx);
  const domainPart = candidate.slice(atIdx + 1);

  if (
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !EMAIL_LOCAL_REGEX.test(localPart)
  ) {
    return false;
  }

  const labels = domainPart.split('.');
  if (labels.length < 2) return false;
  for (let i = 0; i < labels.length; i += 1) {
    if (!isValidHostnameLabel(labels[i])) return false;
  }

  const tld = labels[labels.length - 1];
  return tld.length >= 2 && ASCII_LETTERS_REGEX.test(tld);
}

function isValidTelUrl(candidate) {
  if (!candidate || !candidate.toLowerCase().startsWith('tel:')) return false;
  const body = candidate.slice(4);
  return TEL_BODY_REGEX.test(body);
}

function hasExplicitDisallowedScheme(candidate) {
  const colonIdx = candidate.indexOf(':');
  if (colonIdx <= 0) return false;

  // If a dot, slash, query, or hash precedes ':', it is not a URI scheme prefix.
  for (let i = 0; i < colonIdx; i += 1) {
    const ch = candidate[i];
    if (ch === '.' || ch === '/' || ch === '?' || ch === '#') {
      return false;
    }
  }

  const scheme = candidate.slice(0, colonIdx).toLowerCase();
  if (
    scheme === 'http' ||
    scheme === 'https' ||
    scheme === 'mailto' ||
    scheme === 'tel'
  ) {
    return false;
  }

  const first = scheme.charCodeAt(0);
  if (first < 97 || first > 122) return false;
  for (let i = 1; i < scheme.length; i += 1) {
    const code = scheme.charCodeAt(i);
    const isLower = code >= 97 && code <= 122;
    const isDigit = code >= 48 && code <= 57;
    const ch = scheme[i];
    if (!isLower && !isDigit && ch !== '+' && ch !== '.' && ch !== '-') {
      return false;
    }
  }
  return true;
}

function isValidWwwUrl(candidate) {
  if (!candidate || INVALID_URL_CHAR_REGEX.test(candidate)) return false;
  if (!candidate.toLowerCase().startsWith('www.')) return false;

  const authority = extractAuthority(candidate);
  const parsed = parseHostAndPort(authority);
  if (!parsed || parsed.host.startsWith('[')) return false;

  const labels = parsed.host.split('.');
  if (labels.length < 3) return false;
  for (let i = 0; i < labels.length; i += 1) {
    if (!isValidHostnameLabel(labels[i])) return false;
  }

  const tld = labels[labels.length - 1];
  return tld.length >= 2 && ASCII_LETTERS_REGEX.test(tld);
}

function isValidBareDomain(candidate) {
  if (!candidate || INVALID_URL_CHAR_REGEX.test(candidate)) return false;
  if (hasExplicitDisallowedScheme(candidate)) return false;

  const authority = extractAuthority(candidate);
  if (!authority || authority.includes('@')) return false;

  const parsed = parseHostAndPort(authority);
  if (!parsed || parsed.host.startsWith('[')) return false;

  const labels = parsed.host.split('.');
  if (labels.length < 2) return false;
  for (let i = 0; i < labels.length; i += 1) {
    if (!isValidHostnameLabel(labels[i])) return false;
  }

  const tld = labels[labels.length - 1].toLowerCase();
  return ALLOWED_TLD_SET.has(tld);
}

/**
 * Classifies and normalizes a candidate link target into { url, kind }.
 * Only allows http:, https:, mailto:, and tel: schemes.
 * Returns null for internal references (e.g. memos/123) or unsafe schemes.
 */
function classifyClickableUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;

  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();

  if (lower.startsWith('mailto:')) {
    const emailPart = trimmed.slice(7);
    if (!isValidEmail(emailPart)) return null;
    return { url: trimmed, kind: 'email' };
  }

  if (lower.startsWith('tel:')) {
    if (!isValidTelUrl(trimmed)) return null;
    return { url: trimmed, kind: 'phone' };
  }

  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    if (!isValidHttpUrl(trimmed)) return null;
    return { url: trimmed, kind: 'web' };
  }

  // Reject any other explicit URI scheme (javascript:, data:, file:, etc.)
  if (hasExplicitDisallowedScheme(trimmed)) {
    return null;
  }

  if (isValidEmail(trimmed)) {
    return { url: `mailto:${trimmed}`, kind: 'email' };
  }

  if (isValidWwwUrl(trimmed)) {
    const normalized = `https://${trimmed}`;
    if (!isValidHttpUrl(normalized)) return null;
    return { url: normalized, kind: 'web' };
  }

  if (isValidBareDomain(trimmed)) {
    const normalized = `https://${trimmed}`;
    if (!isValidHttpUrl(normalized)) return null;
    return { url: normalized, kind: 'web' };
  }

  return null;
}

/**
 * Validates and normalizes a raw URL string for safe use with Linking.openURL.
 * Only permits http:, https:, mailto:, and tel:. Returns null if invalid/unsafe.
 */
export function normalizeClickableUrl(rawUrl) {
  const result = classifyClickableUrl(rawUrl);
  return result ? result.url : null;
}

/**
 * Skips over Markdown image syntax ![alt](target) so its URL is not turned into
 * a standalone clickable hyperlink.
 */
function trySkipMarkdownImage(line, startIndex) {
  if (line[startIndex] !== '!' || line[startIndex + 1] !== '[') return null;

  const closeBracket = line.indexOf(']', startIndex + 2);
  if (closeBracket === -1 || line[closeBracket + 1] !== '(') return null;

  let depth = 1;
  let i = closeBracket + 2;

  while (i < line.length && depth > 0) {
    const ch = line[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (WHITESPACE_CHAR_REGEX.test(ch)) return null;
    i += 1;
  }

  if (depth !== 0) return null;
  return i;
}

/**
 * Attempts to parse a Markdown link [label](target) starting at `startIndex`.
 * Supports balanced parentheses inside URL targets (e.g. Wikipedia links).
 * Ignores Markdown image syntax (![alt](url)) and Obsidian embeds (![[...]]).
 */
function tryParseMarkdownLink(line, startIndex) {
  if (line[startIndex] !== '[') return null;
  if (startIndex > 0 && line[startIndex - 1] === '!') return null;
  if (line[startIndex + 1] === '[') return null;

  const closeBracket = line.indexOf(']', startIndex + 1);
  if (closeBracket === -1 || line[closeBracket + 1] !== '(') return null;

  const label = line.slice(startIndex + 1, closeBracket);
  if (!label) return null;

  const targetStart = closeBracket + 2;
  let depth = 1;
  let i = targetStart;

  while (i < line.length && depth > 0) {
    const ch = line[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth -= 1;
    else if (WHITESPACE_CHAR_REGEX.test(ch)) return null;
    i += 1;
  }

  if (depth !== 0) return null;

  const rawTarget = line.slice(targetStart, i - 1);
  const classified = classifyClickableUrl(rawTarget);
  if (!classified) return null;

  return {
    endIndex: i,
    token: {
      type: 'link',
      displayText: label,
      url: classified.url,
      kind: classified.kind,
    },
  };
}

function appendText(tokens, value) {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === 'text') {
    last.value += value;
  } else {
    tokens.push({ type: 'text', value });
  }
}

/**
 * Tokenizes a single line of memo content into plain text, clickable links, and #tags
 * using a linear O(n) single-pass scanner with zero backtracking regexes.
 */
export function parseMemoLineTokens(line) {
  if (!line || typeof line !== 'string') return [];

  const tokens = [];
  let cursor = 0;

  while (cursor < line.length) {
    const ch = line[cursor];

    // 1. Consume contiguous whitespace as plain text
    if (WHITESPACE_CHAR_REGEX.test(ch)) {
      let end = cursor + 1;
      while (end < line.length && WHITESPACE_CHAR_REGEX.test(line[end])) {
        end += 1;
      }
      appendText(tokens, line.slice(cursor, end));
      cursor = end;
      continue;
    }

    // 2. Emit opening delimiters separately so "(https://...)" and "([a](b))" parse cleanly
    if (OPENING_DELIMITERS.has(ch)) {
      appendText(tokens, ch);
      cursor += 1;
      continue;
    }

    // 3. Skip Markdown image syntax ![alt](url) as plain text
    if (ch === '!' && line[cursor + 1] === '[') {
      const imageEnd = trySkipMarkdownImage(line, cursor);
      if (imageEnd !== null) {
        appendText(tokens, line.slice(cursor, imageEnd));
        cursor = imageEnd;
        continue;
      }
      appendText(tokens, ch);
      cursor += 1;
      continue;
    }

    // 4. Parse Markdown external link [label](target)
    if (ch === '[') {
      const mdLink = tryParseMarkdownLink(line, cursor);
      if (mdLink) {
        tokens.push(mdLink.token);
        cursor = mdLink.endIndex;
        continue;
      }
      appendText(tokens, ch);
      cursor += 1;
      continue;
    }

    // 5. Scan word chunk up to next whitespace
    let wordEnd = cursor;
    while (wordEnd < line.length && !WHITESPACE_CHAR_REGEX.test(line[wordEnd])) {
      wordEnd += 1;
    }

    const word = line.slice(cursor, wordEnd);
    const core = trimTrailingUrlPunctuation(word);
    const trailing = word.slice(core.length);

    if (core && core.startsWith('#') && TAG_TOKEN_REGEX.test(core)) {
      tokens.push({
        type: 'tag',
        displayText: core,
        tag: core.slice(1),
      });
      appendText(tokens, trailing);
      cursor = wordEnd;
      continue;
    }

    const classified = core ? classifyClickableUrl(core) : null;
    if (classified) {
      tokens.push({
        type: 'link',
        displayText: core,
        url: classified.url,
        kind: classified.kind,
      });
      appendText(tokens, trailing);
      cursor = wordEnd;
      continue;
    }

    appendText(tokens, word);
    cursor = wordEnd;
  }

  return tokens;
}

/**
 * Returns true if any line of `text` contains a clickable external link.
 */
export function hasExternalLink(text) {
  if (!text || typeof text !== 'string') return false;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const tokens = parseMemoLineTokens(lines[i]);
    if (tokens.some((token) => token.type === 'link')) {
      return true;
    }
  }
  return false;
}

/**
 * Extracts a clean display hostname (without scheme, port, path, or leading www.)
 * using pure string parsing so it never relies on Hermes's incomplete `URL` getters.
 */
export function extractDisplayHostname(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';

  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();
  let rest = '';

  if (lower.startsWith('https://')) {
    rest = trimmed.slice(8);
  } else if (lower.startsWith('http://')) {
    rest = trimmed.slice(7);
  } else {
    return '';
  }

  let end = rest.length;
  for (let i = 0; i < rest.length; i += 1) {
    const ch = rest[i];
    if (ch === '/' || ch === '?' || ch === '#') {
      end = i;
      break;
    }
  }

  let authority = rest.slice(0, end).trim();
  if (!authority) return '';

  const atIndex = authority.lastIndexOf('@');
  if (atIndex !== -1) {
    authority = authority.slice(atIndex + 1);
  }

  let host = authority;
  if (host.startsWith('[')) {
    const closeBracket = host.indexOf(']');
    if (closeBracket === -1) return '';
    host = host.slice(0, closeBracket + 1);
  } else {
    const colonIndex = host.indexOf(':');
    if (colonIndex !== -1) {
      host = host.slice(0, colonIndex);
    }
  }

  host = host.trim().toLowerCase();
  if (!host) return '';

  if (host.startsWith('www.')) {
    host = host.slice(4);
  }

  return host;
}

/**
 * Returns `{ url, displayText }` if `line` consists solely of a single bare web link
 * (http/https/www/domain). Titled Markdown links like `[Label](url)` are excluded so
 * their custom label is preserved.
 */
export function extractStandaloneWebLink(line) {
  if (!line || typeof line !== 'string') return null;

  const trimmed = line.trim();
  if (!trimmed) return null;

  const tokens = parseMemoLineTokens(trimmed);
  if (tokens.length !== 1) return null;

  const token = tokens[0];
  if (token.type !== 'link' || token.kind !== 'web') return null;
  if (token.displayText !== trimmed) return null;

  return {
    url: token.url,
    displayText: token.displayText,
  };
}

/**
 * Collects unique inline web URLs from `text` that are not already in `excludeUrls`,
 * capped at `maxCount`.
 */
export function extractInlinePreviewUrls(
  text,
  excludeUrls = new Set(),
  maxCount = 2
) {
  if (!text || typeof text !== 'string' || maxCount <= 0) return [];

  const result = [];
  const seen = new Set(excludeUrls);
  const lines = text.split('\n');

  for (let i = 0; i < lines.length && result.length < maxCount; i += 1) {
    const tokens = parseMemoLineTokens(lines[i]);
    for (let j = 0; j < tokens.length && result.length < maxCount; j += 1) {
      const token = tokens[j];
      if (token.type === 'link' && token.kind === 'web' && !seen.has(token.url)) {
        seen.add(token.url);
        result.push(token.url);
      }
    }
  }

  return result;
}

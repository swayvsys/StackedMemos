/**
 * Pure-JS parser for StackedMemos quick-capture deep links
 * (launched from Android launcher shortcuts or the Quick Settings tile).
 */

/**
 * Parses `stackedmemos://quick-capture` (with optional `?mode=todo`).
 * Avoids `new URL()` quirks in Hermes by using simple string/regex parsing.
 *
 * @param {string} rawUrl
 * @returns {null | { action: 'quick-capture', mode: 'memo' | 'todo' }}
 */
export function parseQuickCaptureUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  const match = /^stackedmemos:\/\/quick-capture(?:[/?#](.*))?$/i.exec(trimmed);
  if (!match) return null;

  const rest = match[1] || '';
  const isTodo = /(?:^|[?&])mode=todo(?:&|$|#)/i.test(rest);
  return {
    action: 'quick-capture',
    mode: isTodo ? 'todo' : 'memo',
  };
}

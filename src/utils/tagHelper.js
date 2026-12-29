/**
 * Safe tag normalization, rename/merge, removal, and markdown list continuation helpers.
 * Designed so URL fragments (e.g. https://example.com/#tag) are never mutated.
 */

const TAG_CHAR_CLASS = '[\\w\\u00C0-\\u017F/-]';
const URL_PROTECT_REGEX = /https?:\/\/[^\s)>\]]+|www\.[^\s)>\]]+/gi;

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes user-entered tag text into a valid Memos tag name (without leading #).
 */
export function sanitizeTagName(raw) {
  return String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, '-')
    .replace(/[^\w\u00C0-\u017F/-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-/]+|[-/]+$/g, '');
}

/**
 * Splits a line into alternating URL and non-URL segments so tag operations
 * never mutate `#fragment` parts inside web URLs.
 */
function transformOutsideUrls(text, transformer) {
  if (!text || typeof text !== 'string') return '';
  let result = '';
  let lastIndex = 0;
  const regex = new RegExp(URL_PROTECT_REGEX.source, 'gi');
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result += transformer(text.slice(lastIndex, match.index));
    }
    result += match[0];
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    result += transformer(text.slice(lastIndex));
  }
  return result;
}

/**
 * Renames or merges `#oldTag` -> `#newTag` (case-insensitive) across memo content,
 * leaving URL fragments untouched and collapsing duplicate identical adjacent tags.
 */
export function renameTagInContent(content, oldTag, newTag) {
  const cleanOld = sanitizeTagName(oldTag);
  const cleanNew = sanitizeTagName(newTag);
  if (!content || !cleanOld || !cleanNew) return String(content ?? '');
  if (cleanOld.toLowerCase() === cleanNew.toLowerCase()) {
    return String(content);
  }

  const tagRegex = new RegExp(
    `(^|[^\\w\\u00C0-\\u017F/:.-])#${escapeRegex(cleanOld)}(?!${TAG_CHAR_CLASS})`,
    'gi'
  );
  const dupRegex = new RegExp(
    `(#${escapeRegex(cleanNew)})\\s+#${escapeRegex(cleanNew)}(?!${TAG_CHAR_CLASS})`,
    'gi'
  );

  return transformOutsideUrls(String(content), (chunk) => {
    let next = chunk.replace(tagRegex, `$1#${cleanNew}`);
    let prev;
    do {
      prev = next;
      next = next.replace(dupRegex, '$1');
    } while (next !== prev);
    return next;
  });
}

/**
 * Removes `#tag` (case-insensitive) across memo content outside URLs and tidies up
 * redundant horizontal spaces without breaking line structure.
 */
export function removeTagInContent(content, tag) {
  const cleanTag = sanitizeTagName(tag);
  if (!content || !cleanTag) return String(content ?? '');

  const tagRegex = new RegExp(
    `(^|[^\\w\\u00C0-\\u017F/:.-])#${escapeRegex(cleanTag)}(?!${TAG_CHAR_CLASS})`,
    'gi'
  );

  const replaced = transformOutsideUrls(String(content), (chunk) =>
    chunk.replace(tagRegex, '$1')
  );

  return replaced
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/g, '').replace(/^[ \t]+(?=\S)/, (m) => m))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Checks whether the user pressed Enter at the end of a markdown bullet or checklist line.
 * - Non-empty `- [ ] item\n` -> `- [ ] item\n- [ ] `
 * - Non-empty `- [x] item\n` -> `- [x] item\n- [ ] `
 * - Non-empty `- item\n` / `* item\n` -> `- item\n- ` / `* item\n* `
 * - Empty `- [ ] \n` / `- \n` / `* \n` -> strips the empty marker instead
 */
export function continueMarkdownListOnEnter(prevText, nextText) {
  const prev = String(prevText ?? '');
  const next = String(nextText ?? '');

  if (next.length !== prev.length + 1 || !next.endsWith('\n') || !next.startsWith(prev)) {
    return next;
  }

  const lastNewline = prev.lastIndexOf('\n');
  const currentLine = prev.slice(lastNewline + 1);
  const lineStart = lastNewline + 1;

  // Empty checklist item -> remove prefix and exit list
  const emptyCheckMatch = currentLine.match(/^([ \t]*)[-*]\s+\[[ xX]\]\s*$/);
  if (emptyCheckMatch) {
    return prev.slice(0, lineStart);
  }

  // Non-empty checklist item -> continue with unchecked box
  const checkMatch = currentLine.match(/^([ \t]*)([-*])\s+\[[ xX]\]\s+.+$/);
  if (checkMatch) {
    return `${next}${checkMatch[1]}${checkMatch[2]} [ ] `;
  }

  // Empty bullet item -> remove prefix and exit list
  const emptyBulletMatch = currentLine.match(/^([ \t]*)[-*]\s*$/);
  if (emptyBulletMatch) {
    return prev.slice(0, lineStart);
  }

  // Non-empty bullet item -> continue bullet
  const bulletMatch = currentLine.match(/^([ \t]*)([-*])\s+.+$/);
  if (bulletMatch) {
    return `${next}${bulletMatch[1]}${bulletMatch[2]} `;
  }

  return next;
}

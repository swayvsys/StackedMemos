/**
 * Pure-JS Markdown checklist parsing & toggling utilities.
 * No React Native imports so Node test scripts can import it directly.
 */

const FENCE_REGEX = /^\s*(```|~~~)/;
const CHECKBOX_LINE_REGEX = /^([ \t]*)([-*+])\s+\[([ xX])\](?:\s+(.*)|\s*)$/;
const CHECKBOX_TOGGLE_REGEX = /^([ \t]*[-*+]\s+\[)([ xX])(\][\s\S]*)$/;

/**
 * Returns a boolean mask marking lines that are fenced code block delimiters
 * or sit inside a fenced code block (``` or ~~~).
 * @param {string[]} lines
 * @returns {boolean[]}
 */
export function getCodeFenceMask(lines) {
  if (!Array.isArray(lines)) return [];
  const mask = new Array(lines.length).fill(false);
  let activeFence = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = String(lines[i] ?? '');
    const match = FENCE_REGEX.exec(line);
    if (match) {
      mask[i] = true;
      const marker = match[1];
      if (!activeFence) {
        activeFence = marker;
      } else if (activeFence === marker) {
        activeFence = null;
      }
      continue;
    }
    if (activeFence) {
      mask[i] = true;
    }
  }

  return mask;
}

/**
 * Parses a Markdown task list line (`- [ ] ...`, `* [x] ...`, `+ [X] ...`).
 * @param {string} line
 * @returns {null | { indent: string, indentLevel: number, marker: string, checked: boolean, label: string }}
 */
export function parseCheckboxLine(line) {
  if (typeof line !== 'string') return null;
  const match = CHECKBOX_LINE_REGEX.exec(line);
  if (!match) return null;

  const indent = match[1];
  const expandedIndent = indent.replace(/\t/g, '  ').length;
  const indentLevel = Math.min(4, Math.floor(expandedIndent / 2));

  return {
    indent,
    indentLevel,
    marker: match[2],
    checked: match[3].toLowerCase() === 'x',
    label: match[4] ?? '',
  };
}

/**
 * Toggles the checkbox token (`[ ]` <-> `[x]`) at `lineIndex` while preserving
 * exact indentation, bullet marker, spacing, and all other lines.
 * Ignores out-of-range indices, non-checkbox lines, and fenced code blocks.
 * @param {string} content
 * @param {number} lineIndex
 * @returns {string}
 */
export function toggleCheckboxAtLine(content, lineIndex) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    typeof lineIndex !== 'number' ||
    lineIndex < 0 ||
    lineIndex >= lines.length
  ) {
    return original;
  }

  const mask = getCodeFenceMask(lines);
  if (mask[lineIndex]) return original;

  if (!parseCheckboxLine(lines[lineIndex])) return original;

  lines[lineIndex] = lines[lineIndex].replace(
    CHECKBOX_TOGGLE_REGEX,
    (_m, prefix, stateChar, suffix) =>
      `${prefix}${stateChar.toLowerCase() === 'x' ? ' ' : 'x'}${suffix}`
  );

  return lines.join('\n');
}

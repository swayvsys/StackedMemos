/**
 * Pure-JS helpers for the 3-tab Advanced Memo Editor (View / Editor / Markdown).
 * No React Native imports so Node test scripts can import it directly.
 */

import { getCodeFenceMask, parseCheckboxLine } from './checklistHelper';

const HEADING_LINE_REGEX = /^(#{1,3})\s+(.*)$/;
const BULLET_LINE_REGEX = /^([ \t]*)([-*+])\s+(.*)$/;

/**
 * Splits a Markdown document into structured line objects while respecting fenced code blocks.
 * @param {string} content
 */
export function parseDocumentLines(content) {
  const lines = String(content ?? '').split('\n');
  const codeMask = getCodeFenceMask(lines);

  return lines.map((raw, lineIndex) => {
    const inCodeFence = Boolean(codeMask[lineIndex]);

    if (!inCodeFence && raw.trim() === '') {
      return {
        lineIndex,
        type: 'blank',
        indent: '',
        indentLevel: 0,
        marker: '',
        checked: false,
        level: 0,
        text: '',
        raw,
      };
    }

    if (!inCodeFence) {
      const cb = parseCheckboxLine(raw);
      if (cb) {
        return {
          lineIndex,
          type: 'checkbox',
          indent: cb.indent,
          indentLevel: cb.indentLevel,
          marker: cb.marker,
          checked: cb.checked,
          level: 0,
          text: cb.label,
          raw,
        };
      }

      const headingMatch = HEADING_LINE_REGEX.exec(raw);
      if (headingMatch) {
        return {
          lineIndex,
          type: 'heading',
          indent: '',
          indentLevel: 0,
          marker: headingMatch[1],
          checked: false,
          level: headingMatch[1].length,
          text: headingMatch[2] ?? '',
          raw,
        };
      }

      const bulletMatch = BULLET_LINE_REGEX.exec(raw);
      if (bulletMatch) {
        const indent = bulletMatch[1];
        const expanded = indent.replace(/\t/g, '  ').length;
        return {
          lineIndex,
          type: 'bullet',
          indent,
          indentLevel: Math.min(4, Math.floor(expanded / 2)),
          marker: bulletMatch[2],
          checked: false,
          level: 0,
          text: bulletMatch[3] ?? '',
          raw,
        };
      }
    }

    return {
      lineIndex,
      type: 'text',
      indent: '',
      indentLevel: 0,
      marker: '',
      checked: false,
      level: 0,
      text: raw,
      raw,
    };
  });
}

/**
 * Splits parsed lines into open items (non-blank, not completed checkbox)
 * and completed checkbox items while preserving each item's exact `lineIndex`.
 */
export function splitChecklistCompleted(parsedLines) {
  const openItems = [];
  const completedItems = [];

  if (!Array.isArray(parsedLines)) {
    return { openItems, completedItems };
  }

  for (const item of parsedLines) {
    if (!item || item.type === 'blank') continue;
    if (item.type === 'checkbox' && item.checked) {
      completedItems.push(item);
    } else {
      openItems.push(item);
    }
  }

  return { openItems, completedItems };
}

/**
 * Updates only the text payload of a line at `lineIndex`, preserving its
 * heading `#` prefix, checkbox `- [ ]`/`- [x]` prefix & indentation, or bullet marker.
 */
export function updateLineTextAt(content, lineIndex, nextText) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    typeof lineIndex !== 'number' ||
    lineIndex < 0 ||
    lineIndex >= lines.length
  ) {
    return original;
  }

  const parsed = parseDocumentLines(original)[lineIndex];
  const cleanText = String(nextText ?? '').replace(/\r?\n/g, ' ');

  if (parsed.type === 'checkbox') {
    const marker = parsed.marker || '-';
    const markChar = parsed.checked ? 'x' : ' ';
    lines[lineIndex] = cleanText
      ? `${parsed.indent}${marker} [${markChar}] ${cleanText}`
      : `${parsed.indent}${marker} [${markChar}] `;
  } else if (parsed.type === 'heading') {
    lines[lineIndex] = `${'#'.repeat(parsed.level || 1)} ${cleanText}`;
  } else if (parsed.type === 'bullet') {
    lines[lineIndex] = `${parsed.indent}${parsed.marker || '-'} ${cleanText}`;
  } else {
    lines[lineIndex] = cleanText;
  }

  return lines.join('\n');
}

/**
 * Indents (+1) or outdents (-1) a checkbox or bullet line, clamped to levels 0..4.
 */
export function indentLineAt(content, lineIndex, delta) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    typeof lineIndex !== 'number' ||
    lineIndex < 0 ||
    lineIndex >= lines.length
  ) {
    return original;
  }

  const parsed = parseDocumentLines(original)[lineIndex];
  if (parsed.type !== 'checkbox' && parsed.type !== 'bullet') {
    return original;
  }

  const nextLevel = Math.max(0, Math.min(4, parsed.indentLevel + (delta >= 0 ? 1 : -1)));
  if (nextLevel === parsed.indentLevel) {
    return original;
  }

  const newIndent = '  '.repeat(nextLevel);
  const rest = lines[lineIndex].replace(/^[ \t]*/, '');
  lines[lineIndex] = `${newIndent}${rest}`;
  return lines.join('\n');
}

/**
 * Moves the line at `fromIndex` to `toIndex` cleanly (clamped to valid range).
 */
export function moveLineToIndex(content, fromIndex, toIndex) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    lines.length <= 1 ||
    typeof fromIndex !== 'number' ||
    fromIndex < 0 ||
    fromIndex >= lines.length
  ) {
    return original;
  }

  const clampedTo = Math.max(0, Math.min(lines.length - 1, toIndex));
  if (clampedTo === fromIndex) return original;

  const [moved] = lines.splice(fromIndex, 1);
  lines.splice(clampedTo, 0, moved);
  return lines.join('\n');
}

/**
 * Inserts a new checkbox line right after `lineIndex`, indented one level deeper
 * when the parent line is a checkbox or bullet (max indent level 4).
 */
export function insertChildCheckboxAfter(content, lineIndex, label = '') {
  const original = String(content ?? '');
  const lines = original.split('\n');
  const safeIndex = Math.max(0, Math.min(lines.length - 1, lineIndex));
  const parsed = parseDocumentLines(original)[safeIndex];

  const targetLevel =
    parsed && (parsed.type === 'checkbox' || parsed.type === 'bullet')
      ? Math.min(4, parsed.indentLevel + 1)
      : 0;
  const indent = '  '.repeat(targetLevel);
  const insertedLineIndex = safeIndex + 1;
  const cleanLabel = String(label ?? '').replace(/\r?\n/g, ' ');
  lines.splice(insertedLineIndex, 0, `${indent}- [ ] ${cleanLabel}`);

  return {
    content: lines.join('\n'),
    insertedLineIndex,
  };
}

/**
 * Appends a raw line at the end of a document cleanly.
 */
export function appendLine(content, rawLine) {
  const original = String(content ?? '');
  if (!original) {
    return {
      content: String(rawLine ?? ''),
      insertedLineIndex: 0,
    };
  }
  const lines = original.split('\n');
  lines.push(String(rawLine ?? ''));
  return {
    content: lines.join('\n'),
    insertedLineIndex: lines.length - 1,
  };
}

/**
 * Appends a new `- [ ] <label>` checklist line at the end of the document.
 */
export function appendChecklistItem(content, label = '', indentLevel = 0) {
  const clampedLevel = Math.max(0, Math.min(4, Number(indentLevel) || 0));
  const indent = '  '.repeat(clampedLevel);
  const cleanLabel = String(label ?? '').replace(/\r?\n/g, ' ');
  return appendLine(content, `${indent}- [ ] ${cleanLabel}`);
}

/**
 * Deletes the line at `lineIndex`.
 */
export function deleteLineAt(content, lineIndex) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    typeof lineIndex !== 'number' ||
    lineIndex < 0 ||
    lineIndex >= lines.length
  ) {
    return original;
  }
  lines.splice(lineIndex, 1);
  return lines.join('\n');
}

/**
 * Removes all checked checkbox lines outside fenced code blocks.
 */
export function clearCompletedCheckboxes(content) {
  const original = String(content ?? '');
  const parsed = parseDocumentLines(original);
  const remaining = parsed
    .filter((item) => !(item.type === 'checkbox' && item.checked))
    .map((item) => item.raw);
  return remaining.join('\n');
}

/**
 * Converts a line cleanly between 'checkbox', 'heading1', 'heading2', 'bullet', and 'text'
 * while preserving its text content.
 */
export function convertLineTypeAt(content, lineIndex, targetType) {
  const original = String(content ?? '');
  const lines = original.split('\n');
  if (
    typeof lineIndex !== 'number' ||
    lineIndex < 0 ||
    lineIndex >= lines.length
  ) {
    return original;
  }

  const parsed = parseDocumentLines(original)[lineIndex];
  const text = parsed.type === 'text' ? parsed.raw.trimStart() : parsed.text;
  const indent = parsed.indent || '';

  switch (targetType) {
    case 'checkbox':
      lines[lineIndex] = `${indent}- [ ] ${text}`;
      break;
    case 'heading1':
      lines[lineIndex] = `# ${text}`;
      break;
    case 'heading2':
      lines[lineIndex] = `## ${text}`;
      break;
    case 'bullet':
      lines[lineIndex] = `${indent}- ${text}`;
      break;
    case 'text':
      lines[lineIndex] = text;
      break;
    default:
      return original;
  }

  return lines.join('\n');
}

/**
 * Applies Markdown toolbar formatting to `content` at `selection`.
 * Returns `{ content, selection }` so the cursor stays positioned cleanly.
 */
export function applyMarkdownFormat(content, selection, action) {
  const text = String(content ?? '');
  const rawStart = typeof selection?.start === 'number' ? selection.start : text.length;
  const rawEnd = typeof selection?.end === 'number' ? selection.end : rawStart;
  const start = Math.max(0, Math.min(text.length, Math.min(rawStart, rawEnd)));
  const end = Math.max(0, Math.min(text.length, Math.max(rawStart, rawEnd)));
  const selected = text.slice(start, end);

  const replaceLinePrefix = (prefix) => {
    const lineStart = text.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
    const nextNl = text.indexOf('\n', start);
    const lineEnd = nextNl === -1 ? text.length : nextNl;
    const line = text.slice(lineStart, lineEnd);
    const stripped = line.replace(
      /^(?:[ \t]*(?:[-*+]\s+\[[ xX]\]\s*|[-*+]\s+|\d+\.\s+)|#{1,6}\s+)/,
      ''
    );
    const nextLine = `${prefix}${stripped}`;
    const nextContent = text.slice(0, lineStart) + nextLine + text.slice(lineEnd);
    const delta = nextLine.length - line.length;
    const nextPos = Math.max(lineStart + prefix.length, start + delta);
    return {
      content: nextContent,
      selection: { start: nextPos, end: nextPos },
    };
  };

  const wrapSelection = (before, after = before) => {
    const inner = selected || '';
    const replacement = `${before}${inner}${after}`;
    const nextContent = text.slice(0, start) + replacement + text.slice(end);
    if (inner) {
      return {
        content: nextContent,
        selection: {
          start: start + before.length,
          end: start + before.length + inner.length,
        },
      };
    }
    const cursor = start + before.length;
    return {
      content: nextContent,
      selection: { start: cursor, end: cursor },
    };
  };

  switch (action) {
    case 'h1':
      return replaceLinePrefix('# ');
    case 'h2':
      return replaceLinePrefix('## ');
    case 'plain':
      return replaceLinePrefix('');
    case 'bullet':
      return replaceLinePrefix('- ');
    case 'numbered':
      return replaceLinePrefix('1. ');
    case 'checkbox':
      return replaceLinePrefix('- [ ] ');
    case 'bold':
      return wrapSelection('**', '**');
    case 'italic':
      return wrapSelection('*', '*');
    case 'code':
      return selected.includes('\n')
        ? wrapSelection('```\n', '\n```')
        : wrapSelection('`', '`');
    case 'tag': {
      const before = text.slice(0, start);
      const needsSpace = before.length > 0 && !/\s$/.test(before);
      const insert = `${needsSpace ? ' ' : ''}#`;
      const nextContent = text.slice(0, start) + insert + text.slice(end);
      const cursor = start + insert.length;
      return {
        content: nextContent,
        selection: { start: cursor, end: cursor },
      };
    }
    default:
      return { content: text, selection: { start, end } };
  }
}

/**
 * Client-side filter, calendar, content-type, and tag utilities
 * modeled after the official Memos v0.24.0 Web Sidebar.
 */

import { hasExternalLink } from './linkParser';

const LINK_REGEX = /(https?:\/\/[^\s]+|\[.*?\]\(.*?\))/;
const TODO_REGEX = /^[ \t]*[-*+]\s+\[[ xX]\]/m;
const CODE_REGEX = /(```[\s\S]*?```|`[^`]+`)/;
const TAG_REGEX = /#([\w\u00C0-\u017F]+)/g;

const WEEKDAYS_SHORT_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEKDAYS_SHORT_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS_FULL_DE = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];
const MONTHS_FULL_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT_DE = [
  'Jan.',
  'Feb.',
  'März',
  'Apr.',
  'Mai',
  'Juni',
  'Juli',
  'Aug.',
  'Sept.',
  'Okt.',
  'Nov.',
  'Dez.',
];
const MONTHS_SHORT_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/**
 * Parses a memo's creation timestamp into a valid Date object.
 */
export function parseMemoDate(memoOrDate) {
  if (!memoOrDate) return null;
  if (memoOrDate instanceof Date) {
    return isNaN(memoOrDate.getTime()) ? null : memoOrDate;
  }

  const raw =
    typeof memoOrDate === 'object'
      ? memoOrDate.createTime ||
        memoOrDate.displayTime ||
        memoOrDate.createdTs ||
        memoOrDate.timestamp
      : memoOrDate;

  if (!raw) return null;

  if (typeof raw === 'number') {
    const ms = raw < 10000000000 ? raw * 1000 : raw;
    const d = new Date(ms);
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Formats a Date or memo into a local calendar key 'YYYY-MM-DD'.
 */
export function toDateKey(memoOrDate) {
  const d = parseMemoDate(memoOrDate);
  if (!d) return null;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Formats a 'YYYY-MM-DD' dateKey into a readable label in EN (default) or DE.
 */
export function formatDateKeyLabel(dateKey, language = 'en') {
  if (!dateKey) return '';
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const year = parseInt(parts[0], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const now = new Date();
  const isDe = language === 'de';
  const monthName = (isDe ? MONTHS_SHORT_DE : MONTHS_SHORT_EN)[monthIdx] || parts[1];
  if (year === now.getFullYear()) {
    return isDe ? `${day}. ${monthName}` : `${monthName} ${day}`;
  }
  return isDe ? `${day}. ${monthName} ${year}` : `${monthName} ${day}, ${year}`;
}

/**
 * Checks if content contains a URL, domain, mailto/tel, or Markdown link.
 */
export function hasLinkContent(content) {
  if (!content || typeof content !== 'string') return false;
  return hasExternalLink(content) || LINK_REGEX.test(content);
}

/**
 * Checks if content contains a Markdown checkbox (- [ ] or - [x] or - [X]).
 */
export function hasTodoContent(content) {
  if (!content || typeof content !== 'string') return false;
  return TODO_REGEX.test(content);
}

/**
 * Checks if content contains a fenced code block or inline code.
 */
export function hasCodeContent(content) {
  if (!content || typeof content !== 'string') return false;
  return CODE_REGEX.test(content);
}

/**
 * Extracts unique #tags (without leading #) from memo content.
 */
export function extractTagsFromContent(content) {
  if (!content || typeof content !== 'string') return [];
  const found = new Set();
  const regex = new RegExp(TAG_REGEX.source, 'g');
  let match;
  while ((match = regex.exec(content)) !== null) {
    if (match[1]) {
      found.add(match[1]);
    }
  }
  return Array.from(found);
}

/**
 * Computes activity map (memos per date), content-type counts, and tag counts
 * across the loaded memos list.
 */
export function computeMemoFilterStats(memos = []) {
  const activityMap = {};
  let linksCount = 0;
  let todoCount = 0;
  let codeCount = 0;
  const tagCountsMap = {};

  for (const memo of memos) {
    if (!memo) continue;
    const content = memo.content || '';

    // 1. Calendar activity map
    const dateKey = toDateKey(memo);
    if (dateKey) {
      activityMap[dateKey] = (activityMap[dateKey] || 0) + 1;
    }

    // 2. Content-type counters
    if (hasLinkContent(content)) linksCount += 1;
    if (hasTodoContent(content)) todoCount += 1;
    if (hasCodeContent(content)) codeCount += 1;

    // 3. Tags extraction
    const memoTags = extractTagsFromContent(content);
    for (const tag of memoTags) {
      tagCountsMap[tag] = (tagCountsMap[tag] || 0) + 1;
    }
  }

  const tags = Object.entries(tagCountsMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  return {
    activityMap,
    counts: {
      links: linksCount,
      todo: todoCount,
      code: codeCount,
    },
    tags,
  };
}

/**
 * Sorts memos so offline pending items come first, then pinned memos,
 * then regular memos (preserving relative order within each bucket).
 */
export function sortMemosPinnedFirst(memos = []) {
  if (!Array.isArray(memos)) return [];
  const indexed = memos.map((memo, index) => ({ memo, index }));
  indexed.sort((a, b) => {
    const rank = (m) => {
      if (!m) return 3;
      if (m.isPendingSync) return 0;
      if (m.pinned) return 1;
      return 2;
    };
    const diff = rank(a.memo) - rank(b.memo);
    return diff !== 0 ? diff : a.index - b.index;
  });
  return indexed.map((entry) => entry.memo);
}

/**
 * Filters memos reactively based on searchQuery, selectedDate, selectedType, and selectedTag.
 * Excludes child comments (memos with a non-empty `parent`) and sorts pinned memos first.
 */
export function filterMemos(
  memos = [],
  {
    searchQuery = '',
    selectedDate = null,
    selectedType = null,
    selectedTag = null,
  } = {}
) {
  const trimmedSearch = searchQuery.trim().toLowerCase();

  const filtered = memos.filter((memo) => {
    if (!memo) return false;
    if (memo.parent) return false;

    const content = memo.content || '';

    // 1. Fulltext search
    if (trimmedSearch && !content.toLowerCase().includes(trimmedSearch)) {
      return false;
    }

    // 2. Calendar date filter
    if (selectedDate) {
      const memoDateKey = toDateKey(memo);
      if (memoDateKey !== selectedDate) {
        return false;
      }
    }

    // 3. Content-type filter ('links' | 'todo' | 'code')
    if (selectedType === 'links' && !hasLinkContent(content)) {
      return false;
    }
    if (selectedType === 'todo' && !hasTodoContent(content)) {
      return false;
    }
    if (selectedType === 'code' && !hasCodeContent(content)) {
      return false;
    }

    // 4. Tag filter
    if (selectedTag) {
      const memoTags = extractTagsFromContent(content);
      const hasMatchingTag = memoTags.some(
        (t) => t.toLowerCase() === selectedTag.toLowerCase()
      );
      if (!hasMatchingTag) {
        return false;
      }
    }

    return true;
  });

  return sortMemosPinnedFirst(filtered);
}

/**
 * Generates an array of day objects for the horizontal mini-calendar strip.
 * Includes the last `daysCount` days (starting from today backwards).
 */
export function generateRecentDays(daysCount = 14, language = 'en') {
  const days = [];
  const today = new Date();
  const todayKey = toDateKey(today);
  const isDe = language === 'de';
  const weekdays = isDe ? WEEKDAYS_SHORT_DE : WEEKDAYS_SHORT_EN;
  const months = isDe ? MONTHS_SHORT_DE : MONTHS_SHORT_EN;

  for (let i = 0; i < daysCount; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const dateKey = toDateKey(d);
    days.push({
      dateKey,
      dayNumber: d.getDate(),
      weekdayShort: weekdays[d.getDay()],
      monthShort: months[d.getMonth()],
      isToday: dateKey === todayKey,
    });
  }
  return days;
}

/**
 * Generates a full month grid (Monday-first, 7 columns) for the Memos calendar view.
 */
export function generateMonthGrid(year, month, language = 'en') {
  const firstDayOfMonth = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = toDateKey(new Date());
  const isDe = language === 'de';
  const monthsFull = isDe ? MONTHS_FULL_DE : MONTHS_FULL_EN;

  // Convert JS Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDayOfMonth.getDay() + 6) % 7;

  const cells = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day);
    const dateKey = toDateKey(d);
    cells.push({
      dateKey,
      dayNumber: day,
      isToday: dateKey === todayKey,
    });
  }

  return {
    monthTitle: `${monthsFull[month]} ${year}`,
    weekdays: isDe
      ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    cells,
  };
}

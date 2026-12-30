/**
 * Pure-JS helpers for grouping and toggling Memos emoji reactions.
 * No React Native imports so Node test scripts can import directly.
 */

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '🔥', '🚀', '👀', '✅', '🎉', '🤔'];

function normalizeUserKey(value) {
  return String(value || '').trim().toLowerCase();
}

/**
 * Groups raw Memos reaction objects by emoji type and marks which ones belong
 * to the currently signed-in user.
 *
 * @param {Array<object>} reactions
 * @param {Array<string>} currentUserKeys
 * @returns {Array<{ emoji: string, count: number, reactedByMe: boolean, myReaction: object|null }>}
 */
export function groupMemoReactions(reactions = [], currentUserKeys = []) {
  if (!Array.isArray(reactions) || reactions.length === 0) return [];

  const keySet = new Set();
  for (const rawKey of Array.isArray(currentUserKeys) ? currentUserKeys : []) {
    const norm = normalizeUserKey(rawKey);
    if (!norm) continue;
    keySet.add(norm);
    const short = norm.replace(/^users\//i, '');
    if (short) keySet.add(short);
  }

  const groups = new Map();

  for (let i = 0; i < reactions.length; i += 1) {
    const item = reactions[i];
    if (!item || typeof item !== 'object') continue;
    const emoji = String(item.reactionType || item.reaction_type || '').trim();
    if (!emoji) continue;

    if (!groups.has(emoji)) {
      groups.set(emoji, {
        emoji,
        count: 0,
        reactedByMe: false,
        myReaction: null,
      });
    }

    const entry = groups.get(emoji);
    entry.count += 1;

    const creatorRaw = String(item.creator || item.creatorId || '').trim();
    const creatorShort = creatorRaw.replace(/^users\//i, '');
    const isMine =
      (creatorRaw && keySet.has(normalizeUserKey(creatorRaw))) ||
      (creatorShort && keySet.has(normalizeUserKey(creatorShort)));

    if (isMine && !entry.myReaction) {
      entry.reactedByMe = true;
      entry.myReaction = item;
    }
  }

  return Array.from(groups.values());
}

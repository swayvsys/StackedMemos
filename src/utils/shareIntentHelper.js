import {
  sanitizeUri,
  sanitizeFileName,
  getMimeType,
} from './attachmentHelper.js';

/**
 * Converts a share intent payload from expo-share-intent into a clean
 * MemoEditor draft `{ text, attachments }` without duplicating shared URLs.
 * Returns null if the intent carries no usable content.
 */
export function buildDraftFromShareIntent(shareIntent) {
  if (!shareIntent || typeof shareIntent !== 'object') return null;

  const rawText = typeof shareIntent.text === 'string' ? shareIntent.text.trim() : '';
  const rawUrl = typeof shareIntent.webUrl === 'string' ? shareIntent.webUrl.trim() : '';

  let text = '';
  if (rawText && rawUrl) {
    text = rawText.includes(rawUrl) ? rawText : `${rawText}\n${rawUrl}`;
  } else {
    text = rawText || rawUrl;
  }

  const rawFiles = Array.isArray(shareIntent.files) ? shareIntent.files : [];
  const attachments = rawFiles
    .map((file) => {
      if (!file || typeof file !== 'object') return null;
      const rawUri = file.path || file.uri || '';
      const uri = sanitizeUri(rawUri);
      if (!uri) return null;

      const name = sanitizeFileName(file.fileName || file.name, uri);
      const mimeType = getMimeType({
        mimeType: file.mimeType,
        name,
        uri,
      });
      const size = Number(file.size || file.fileSize || 0);

      return {
        uri,
        name,
        mimeType,
        size: Number.isFinite(size) && size >= 0 ? size : 0,
      };
    })
    .filter(Boolean);

  if (!text && attachments.length === 0) {
    return null;
  }

  return { text, attachments };
}

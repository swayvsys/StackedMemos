import { getOfflineQueue, removeOfflineMemo } from './storage.js';
import { normalizeMemo, detectApiCapabilities } from './api.js';
import {
  uploadSingleAttachment,
  buildMemoPayload,
  cleanupPersistedAttachments,
} from '../utils/attachmentHelper.js';

/**
 * Determines whether an error or HTTP status indicates a temporary offline /
 * unreachable-server state (vs. an authentication or validation error).
 */
export function isLikelyOfflineError(err, status) {
  if (typeof status === 'number') {
    if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422) {
      return false;
    }
    if (status === 0 || status === 502 || status === 503 || status === 504) {
      return true;
    }
  }

  if (!err) return false;

  const name = String(err.name || '').toLowerCase();
  const message = String(err.message || err).toLowerCase();

  if (name === 'aborterror' || name === 'timeouterror') {
    return true;
  }

  return (
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('fetch failed') ||
    message.includes('network error') ||
    message.includes('unknownhostexception') ||
    message.includes('unable to resolve host') ||
    message.includes('no address associated with hostname') ||
    message.includes('connectexception') ||
    message.includes('failed to connect') ||
    message.includes('sockettimeoutexception') ||
    message.includes('socketexception') ||
    message.includes('noroutetohostexception') ||
    message.includes('network is unreachable') ||
    message.includes('timed out') ||
    message.includes('timeout') ||
    message.includes('zeitüberschreitung') ||
    message.includes('aborted') ||
    message.includes('econnrefused') ||
    message.includes('econnreset') ||
    message.includes('enetunreach') ||
    message.includes('etimedout') ||
    message.includes('enotfound') ||
    message.includes('ehostunreach') ||
    message.includes('eai_again') ||
    message.includes('internet') ||
    message.includes('offline') ||
    message.includes('connection')
  );
}

/**
 * Flushes pending offline memos (and their persisted attachments) in FIFO order.
 * Stops cleanly on network errors or 401/403 so no queued items are ever lost.
 */
export async function flushOfflineQueue({ baseUrl, token, apiPrefix = '', deps = {} }) {
  const _getOfflineQueue = deps.getOfflineQueue || getOfflineQueue;
  const _removeOfflineMemo = deps.removeOfflineMemo || removeOfflineMemo;
  const _uploadSingleAttachment =
    deps.uploadSingleAttachment || uploadSingleAttachment;
  const _cleanupPersistedAttachments =
    deps.cleanupPersistedAttachments || cleanupPersistedAttachments;
  const _normalizeMemo = deps.normalizeMemo || normalizeMemo;
  const _detectApiCapabilities =
    deps.detectApiCapabilities || detectApiCapabilities;
  const _fetch = deps.fetch || fetch;
  const timeoutMs = deps.timeoutMs || 12000;

  const queue = await _getOfflineQueue();
  if (!Array.isArray(queue) || queue.length === 0) {
    return {
      uploadedMemos: [],
      uploadedCount: 0,
      remainingQueue: [],
      authError: false,
    };
  }

  const cleanBaseUrl = String(baseUrl || '').trim().replace(/\/+$/, '');
  const resolvedPrefix =
    apiPrefix ||
    (await _detectApiCapabilities(cleanBaseUrl))?.apiPrefix ||
    '/api/v1';
  const uploadedMemos = [];
  let authError = false;

  for (let i = 0; i < queue.length; i += 1) {
    const item = queue[i];
    if (!item) continue;

    try {
      const uploadedResourceIds = [];
      const attachments = Array.isArray(item.attachments) ? item.attachments : [];

      for (let j = 0; j < attachments.length; j += 1) {
        const asset = attachments[j];
        const resId = await _uploadSingleAttachment({
          baseUrl: cleanBaseUrl,
          token,
          asset,
          apiPrefix: resolvedPrefix,
        });
        uploadedResourceIds.push(resId);
      }

      const payload = buildMemoPayload(
        item.content || '',
        item.visibility || 'PRIVATE',
        uploadedResourceIds,
        resolvedPrefix
      );

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      let response;
      try {
        response = await _fetch(`${cleanBaseUrl}${resolvedPrefix}/memos`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      if (response.status === 401 || response.status === 403) {
        authError = true;
        break;
      }

      if (response.status !== 200 && response.status !== 201) {
        break;
      }

      const createdMemo = await response.json();
      const rawServerMemo =
        createdMemo?.memo ||
        createdMemo?.data?.memo ||
        createdMemo?.data ||
        createdMemo;
      const normalized = _normalizeMemo(rawServerMemo, 0, cleanBaseUrl);
      const memoToInsert = {
        ...rawServerMemo,
        ...(normalized || {}),
      };

      await _removeOfflineMemo(item.tempId);
      await _cleanupPersistedAttachments(attachments);
      uploadedMemos.push(memoToInsert);
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        break;
      }
      // Keep item in queue and stop FIFO to avoid silent data loss
      console.warn(
        '[OfflineSync] Upload fehlgeschlagen, verbleibt in Queue:',
        item.tempId,
        err?.message || err
      );
      break;
    }
  }

  const remainingQueue = await _getOfflineQueue();
  return {
    uploadedMemos,
    uploadedCount: uploadedMemos.length,
    remainingQueue,
    authError,
  };
}

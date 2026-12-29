import AsyncStorage from '@react-native-async-storage/async-storage';
import { normalizeServerUrl, sanitizeToken } from './storage';
import { normalizeClickableUrl } from '../utils/linkParser';

const CACHE_STORAGE_KEY = '@memos_link_metadata_cache';
const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 150;
const MAX_CONCURRENT_REQUESTS = 3;
const FETCH_TIMEOUT_MS = 8000;

const HTTP_IMAGE_URL_REGEX = /^https?:\/\/\S+$/i;

const memoryCache = new Map();
const inFlightMap = new Map();
const unsupportedServers = new Set();

let hydrationPromise = null;
let persistTimer = null;
let activeRequests = 0;
const requestQueue = [];

function isEntryFresh(entry, now = Date.now()) {
  if (!entry || typeof entry.cachedAt !== 'number') return false;
  const ttl = entry.ok ? SUCCESS_TTL_MS : FAILURE_TTL_MS;
  return now - entry.cachedAt < ttl;
}

function sanitizeImageUrl(rawImage) {
  if (typeof rawImage !== 'string') return '';
  const trimmed = rawImage.trim();
  if (!trimmed) return '';
  if (!HTTP_IMAGE_URL_REGEX.test(trimmed)) return '';
  return trimmed;
}

function sanitizeLinkMetadata(raw, fallbackUrl) {
  if (!raw || typeof raw !== 'object') return null;

  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const description =
    typeof raw.description === 'string' ? raw.description.trim() : '';

  if (!title && !description) {
    return null;
  }

  const cleanUrl =
    typeof raw.url === 'string' ? normalizeClickableUrl(raw.url.trim()) : null;
  const image = sanitizeImageUrl(raw.image);

  return {
    url: cleanUrl || fallbackUrl,
    title,
    description,
    image,
  };
}

function pruneCacheEntries() {
  const now = Date.now();
  for (const [key, entry] of memoryCache.entries()) {
    if (!isEntryFresh(entry, now)) {
      memoryCache.delete(key);
    }
  }

  if (memoryCache.size <= MAX_CACHE_ENTRIES) return;

  const sorted = Array.from(memoryCache.entries()).sort(
    (a, b) => (a[1]?.cachedAt || 0) - (b[1]?.cachedAt || 0)
  );
  const removeCount = memoryCache.size - MAX_CACHE_ENTRIES;
  for (let i = 0; i < removeCount; i += 1) {
    memoryCache.delete(sorted[i][0]);
  }
}

function schedulePersistCache() {
  if (persistTimer) return;
  persistTimer = setTimeout(async () => {
    persistTimer = null;
    try {
      pruneCacheEntries();
      const serialized = {};
      for (const [url, entry] of memoryCache.entries()) {
        if (entry && entry.ok && entry.data) {
          serialized[url] = entry;
        }
      }
      await AsyncStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(serialized));
    } catch (_err) {
      // Ignore storage persistence errors
    }
  }, 500);
}

async function hydrateCacheOnce() {
  if (hydrationPromise) return hydrationPromise;
  hydrationPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(CACHE_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;
      const now = Date.now();
      for (const [url, entry] of Object.entries(parsed)) {
        if (!memoryCache.has(url) && isEntryFresh(entry, now) && entry.ok && entry.data) {
          memoryCache.set(url, entry);
        }
      }
    } catch (_err) {
      // Ignore corrupt cache entries
    }
  })();
  return hydrationPromise;
}

function processQueue() {
  while (activeRequests < MAX_CONCURRENT_REQUESTS && requestQueue.length > 0) {
    const job = requestQueue.shift();
    activeRequests += 1;
    job
      .run()
      .then(job.resolve, job.reject)
      .finally(() => {
        activeRequests -= 1;
        processQueue();
      });
  }
}

function runWithConcurrencyLimit(taskFn) {
  return new Promise((resolve, reject) => {
    requestQueue.push({ run: taskFn, resolve, reject });
    processQueue();
  });
}

async function fetchJsonWithTimeout(url, options, fetchImpl) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const doFetch = fetchImpl || fetch;
    return await doFetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Synchronously reads fresh metadata from the in-memory cache.
 */
export function getCachedLinkMetadata(url) {
  const normalizedUrl = normalizeClickableUrl(url);
  if (!normalizedUrl) return null;
  const entry = memoryCache.get(normalizedUrl);
  if (!entry || !entry.ok || !isEntryFresh(entry)) return null;
  return entry.data;
}

/**
 * Fetches OpenGraph metadata via Memos 26.11.3's server-side endpoint
 * (`GET /api/memos/-/linkMetadata?url=...`) with caching, in-flight deduplication,
 * and concurrency limiting.
 */
export async function fetchLinkMetadata(
  url,
  { serverUrl = '', accessToken = '', fetchImpl } = {}
) {
  const normalizedUrl = normalizeClickableUrl(url);
  if (
    !normalizedUrl ||
    (!normalizedUrl.startsWith('http://') && !normalizedUrl.startsWith('https://'))
  ) {
    return null;
  }

  const cleanServer = normalizeServerUrl(serverUrl);
  if (!cleanServer) return null;

  if (unsupportedServers.has(cleanServer)) {
    return null;
  }

  await hydrateCacheOnce();

  const cachedEntry = memoryCache.get(normalizedUrl);
  if (cachedEntry && isEntryFresh(cachedEntry)) {
    return cachedEntry.ok ? cachedEntry.data : null;
  }

  if (inFlightMap.has(normalizedUrl)) {
    return inFlightMap.get(normalizedUrl);
  }

  const cleanToken = sanitizeToken(accessToken);
  const endpoint = `${cleanServer}/api/memos/-/linkMetadata?url=${encodeURIComponent(normalizedUrl)}`;
  const headers = {
    Accept: 'application/json',
  };
  if (cleanToken) {
    headers.Authorization = `Bearer ${cleanToken}`;
  }

  const promise = runWithConcurrencyLimit(async () => {
    try {
      const response = await fetchJsonWithTimeout(
        endpoint,
        { method: 'GET', headers },
        fetchImpl
      );

      if (!response) {
        memoryCache.set(normalizedUrl, { ok: false, data: null, cachedAt: Date.now() });
        return null;
      }

      if (
        response.status === 404 ||
        response.status === 405 ||
        response.status === 410 ||
        response.status === 501
      ) {
        unsupportedServers.add(cleanServer);
        return null;
      }

      const contentType = String(
        response.headers?.get?.('content-type') || ''
      ).toLowerCase();
      if (response.ok && !contentType.includes('application/json')) {
        // Legacy Memos 0.24 returns SPA HTML with HTTP 200 for unknown API paths.
        unsupportedServers.add(cleanServer);
        return null;
      }

      if (!response.ok) {
        memoryCache.set(normalizedUrl, { ok: false, data: null, cachedAt: Date.now() });
        return null;
      }

      const json = await response.json();
      const sanitized = sanitizeLinkMetadata(json, normalizedUrl);
      if (!sanitized) {
        memoryCache.set(normalizedUrl, { ok: false, data: null, cachedAt: Date.now() });
        return null;
      }

      memoryCache.set(normalizedUrl, {
        ok: true,
        data: sanitized,
        cachedAt: Date.now(),
      });
      schedulePersistCache();
      return sanitized;
    } catch (_err) {
      memoryCache.set(normalizedUrl, { ok: false, data: null, cachedAt: Date.now() });
      return null;
    } finally {
      inFlightMap.delete(normalizedUrl);
    }
  });

  inFlightMap.set(normalizedUrl, promise);
  return promise;
}

/**
 * Clears in-memory link metadata cache and unsupported-server markers.
 */
export function clearLinkMetadataCache() {
  memoryCache.clear();
  inFlightMap.clear();
  unsupportedServers.clear();
  hydrationPromise = null;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
}

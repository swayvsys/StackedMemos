import { normalizeServerUrl, getAccessToken, sanitizeToken } from './storage';

// Per-server cache of detected Memos API capabilities (/api for 26.x, /api/v1 for 0.24.x)
const apiCapabilitiesCache = new Map();

export function clearApiCapabilitiesCache(serverUrl) {
  if (!serverUrl) {
    apiCapabilitiesCache.clear();
    return;
  }
  const baseUrl = normalizeServerUrl(serverUrl);
  if (baseUrl) apiCapabilitiesCache.delete(baseUrl);
}

export function getCachedApiCapabilities(serverUrl) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) return null;
  return apiCapabilitiesCache.get(baseUrl) || null;
}

/**
 * Auto-detects whether the target Memos server uses the modern `/api` prefix
 * (Memos 26.x+, `attachments`) or legacy `/api/v1` (Memos 0.24.x, `resources`).
 * Note: Memos 0.24 returns HTTP 200 HTML for `/api/instance/profile`, so we
 * strictly require a JSON content-type and object response.
 */
export async function detectApiCapabilities(serverUrl, { force = false, fetchImpl } = {}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) {
    return { apiPrefix: '/api/v1', attachmentKind: 'resources', version: '' };
  }

  if (!force && apiCapabilitiesCache.has(baseUrl)) {
    return apiCapabilitiesCache.get(baseUrl);
  }

  const doFetch = fetchImpl || fetchWithTimeout;
  let receivedHttpResponse = false;

  // 1. Modern Memos (26.x+): GET /api/instance/profile
  try {
    const res = await doFetch(
      `${baseUrl}/api/instance/profile`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      5000
    );
    if (res && typeof res.status === 'number') {
      receivedHttpResponse = true;
    }
    if (res && res.status === 200) {
      const contentType = res.headers?.get?.('content-type') || '';
      if (contentType.toLowerCase().includes('application/json')) {
        const json = await res.json();
        if (json && typeof json === 'object' && ('version' in json || 'accessMode' in json || 'instanceUrl' in json)) {
          const caps = {
            apiPrefix: '/api',
            attachmentKind: 'attachments',
            version: json.version || '',
            detectedAt: Date.now(),
          };
          apiCapabilitiesCache.set(baseUrl, caps);
          return caps;
        }
      }
    }
  } catch (_err) {
    // Fall through to legacy probe
  }

  // 2. Legacy Memos (0.24.x): GET /api/v1/workspace/profile
  try {
    const res = await doFetch(
      `${baseUrl}/api/v1/workspace/profile`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      5000
    );
    if (res && typeof res.status === 'number') {
      receivedHttpResponse = true;
    }
    if (res && res.status === 200) {
      const contentType = res.headers?.get?.('content-type') || '';
      if (contentType.toLowerCase().includes('application/json')) {
        const json = await res.json();
        if (json && typeof json === 'object') {
          const caps = {
            apiPrefix: '/api/v1',
            attachmentKind: 'resources',
            version: json.version || '0.24.0',
            detectedAt: Date.now(),
          };
          apiCapabilitiesCache.set(baseUrl, caps);
          return caps;
        }
      }
    }
  } catch (_err) {
    // Fall through to default
  }

  const fallback = {
    apiPrefix: '/api/v1',
    attachmentKind: 'resources',
    version: '',
    detectedAt: Date.now(),
  };
  if (receivedHttpResponse) {
    apiCapabilitiesCache.set(baseUrl, fallback);
  }
  return fallback;
}

/**
 * Base64 decoder without polyfill dependencies
 */
function base64Decode(str) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
  let output = '';
  str = String(str).replace(/=+$/, '');
  if (str.length % 4 === 1) {
    throw new Error('Invalid base64 string');
  }
  for (
    let bc = 0, bs, buffer, idx = 0;
    (buffer = str.charAt(idx++));
    ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
      ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
      : 0
  ) {
    buffer = chars.indexOf(buffer);
  }
  return output;
}

/**
 * Parses payload from JWT (eyJh...)
 */
export function parseJwtPayload(token) {
  if (!token || typeof token !== 'string') return null;
  const trimmed = token.trim();
  if (!trimmed.startsWith('ey')) return null;

  try {
    const parts = trimmed.split('.');
    if (parts.length < 2) return null;
    let base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    const decoded = base64Decode(base64);
    return JSON.parse(decoded);
  } catch (err) {
    return null;
  }
}

/**
 * Extracts the Memos v0.24 parent resource name ("users/<sub_id>") from the JWT access token.
 * Required by Memos v0.24 ListMemos (`GET /api/v1/memos?parent=users/<id>`) to include PRIVATE memos.
 */
export function getCreatorParentFromToken(token) {
  const jwt = parseJwtPayload(token);
  if (jwt && jwt.sub) {
    const sub = String(jwt.sub).trim();
    if (!sub) return '';
    return sub.startsWith('users/') ? sub : `users/${sub}`;
  }
  return '';
}

/**
 * Resolves avatar URL. Handles relative server paths by prefixing server URL.
 */
export function resolveAvatarUrl(avatarUrl, serverUrl) {
  if (!avatarUrl || typeof avatarUrl !== 'string') return '';
  const trimmed = avatarUrl.trim();
  if (!trimmed) return '';
  if (/^(https?:\/\/|data:image)/i.test(trimmed)) {
    return trimmed;
  }
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) return trimmed;
  return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Headers for GET and DELETE requests.
 * WICHTIG: Kein 'Content-Type' und kein Body!
 */
export function createGetHeaders(token) {
  const clean = sanitizeToken(token);
  const headers = {
    Accept: 'application/json',
  };
  if (clean) {
    headers['Authorization'] = `Bearer ${clean}`;
  }
  return headers;
}

/**
 * Headers for POST, PUT, PATCH requests with JSON body.
 */
export function createPostHeaders(token) {
  const clean = sanitizeToken(token);
  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (clean) {
    headers['Authorization'] = `Bearer ${clean}`;
  }
  return headers;
}

/**
 * Custom fetch with timeout.
 * Garantiert, dass bei GET kein Body (auch nicht null oder undefined) übergeben wird.
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const cleanOptions = {
    ...options,
    signal: controller.signal,
  };

  // Prevent sending body on GET/HEAD requests (fixes 501 / Method Not Allowed on gRPC-gateways)
  if (!cleanOptions.body || cleanOptions.method === 'GET' || cleanOptions.method === 'HEAD') {
    delete cleanOptions.body;
  }

  try {
    const response = await fetch(url, cleanOptions);
    return response;
  } catch (err) {
    if (err.name === 'AbortError') {
      console.error('[Memos API Timeout]', { url, method: cleanOptions.method });
      throw new Error('Zeitüberschreitung beim Server-Request (Timeout). Prüfe IP/URL und Netzwerk.');
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Normalizes a Memos user object from various API response shapes.
 */
export function normalizeUserProfile(rawUser, baseUrl = '', jwtFallback = null) {
  const u = rawUser?.user || rawUser?.data?.user || rawUser?.data || rawUser || {};
  const rawName = typeof u.name === 'string' ? u.name.trim() : '';
  const id = String(
    u.id ||
      (rawName.startsWith('users/') ? rawName.slice(6) : rawName) ||
      jwtFallback?.sub ||
      'user'
  );
  const name = rawName || (id ? `users/${id}` : '');
  const username = u.username || jwtFallback?.username || jwtFallback?.name || '';
  const nickname = u.nickname || u.displayName || '';
  const displayName =
    u.displayName ||
    u.nickname ||
    u.username ||
    jwtFallback?.nickname ||
    jwtFallback?.displayName ||
    jwtFallback?.name ||
    'Benutzer';
  const avatarUrl = resolveAvatarUrl(u.avatarUrl || u.avatar_url || '', baseUrl);
  const role = String(u.role || jwtFallback?.role || 'USER').toUpperCase();
  const email = u.email || jwtFallback?.email || '';

  return {
    id,
    name,
    username,
    nickname,
    displayName,
    avatarUrl,
    role,
    email,
  };
}

function hasMeaningfulUserData(raw) {
  if (!raw || typeof raw !== 'object') return false;
  const u = raw?.user || raw?.data?.user || raw?.data || raw;
  if (!u || typeof u !== 'object') return false;
  return Boolean(u.username || u.displayName || u.nickname || u.avatarUrl || u.avatar_url);
}

/**
 * Fetches the authenticated user's real profile (displayName, username, avatarUrl)
 * from the Memos server, trying both v0.24+ and newer API endpoints.
 */
export async function fetchCurrentUser({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  const cleanToken = sanitizeToken(accessToken);
  if (!baseUrl || !cleanToken) return null;

  const jwt = parseJwtPayload(cleanToken);
  const creatorParent = getCreatorParentFromToken(cleanToken);
  const caps = await detectApiCapabilities(baseUrl);
  const prefix = caps.apiPrefix;
  const getHeaders = createGetHeaders(cleanToken);
  const postHeaders = createPostHeaders(cleanToken);

  const candidates = [];
  if (prefix === '/api') {
    candidates.push({
      url: `${baseUrl}/api/auth/me`,
      options: { method: 'GET', headers: getHeaders },
    });
  }
  if (creatorParent) {
    candidates.push({
      url: `${baseUrl}${prefix}/${creatorParent}`,
      options: { method: 'GET', headers: getHeaders },
    });
  }
  if (prefix !== '/api') {
    candidates.push({
      url: `${baseUrl}${prefix}/auth/me`,
      options: { method: 'GET', headers: getHeaders },
    });
  }
  candidates.push(
    {
      url: `${baseUrl}${prefix}/auth/status`,
      options: { method: 'POST', headers: postHeaders, body: JSON.stringify({}) },
    },
    {
      url: `${baseUrl}${prefix}/auth/sessions/current`,
      options: { method: 'GET', headers: getHeaders },
    }
  );

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    try {
      const response = await fetchWithTimeout(candidate.url, candidate.options, 8000);
      if (response.status === 200) {
        const json = await response.json();
        if (hasMeaningfulUserData(json)) {
          const profile = normalizeUserProfile(json, baseUrl, jwt);
          console.log('[Auth] Benutzerprofil geladen:', {
            displayName: profile.displayName,
            username: profile.username,
            hasAvatar: Boolean(profile.avatarUrl),
          });
          return profile;
        }
      }
    } catch {
      // Try next endpoint
    }
  }

  // Fallback: list users and find matching current user
  try {
    const response = await fetchWithTimeout(
      `${baseUrl}${prefix}/users`,
      { method: 'GET', headers: getHeaders },
      8000
    );
    if (response.status === 200) {
      const json = await response.json();
      const rawList = Array.isArray(json)
        ? json
        : json.users || json.data?.users || json.data || [];
      const match = rawList.find((u) => {
        if (!u) return false;
        if (creatorParent && u.name === creatorParent) return true;
        if (jwt?.sub && String(u.id) === String(jwt.sub)) return true;
        if (jwt?.name && u.username === jwt.name) return true;
        return false;
      });
      if (match && hasMeaningfulUserData(match)) {
        const profile = normalizeUserProfile(match, baseUrl, jwt);
        console.log('[Auth] Benutzerprofil geladen:', {
          displayName: profile.displayName,
          username: profile.username,
          hasAvatar: Boolean(profile.avatarUrl),
        });
        return profile;
      }
    }
  } catch {
    // Ignore fallback failure
  }

  return null;
}

/**
 * Best-effort lookup map of Memos users keyed by `users/<id>` and `<id>`.
 */
export async function fetchUsersMap({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  const cleanToken = sanitizeToken(accessToken);
  if (!baseUrl || !cleanToken) return {};

  try {
    const caps = await detectApiCapabilities(baseUrl);
    const response = await fetchWithTimeout(
      `${baseUrl}${caps.apiPrefix}/users`,
      { method: 'GET', headers: createGetHeaders(cleanToken) },
      10000
    );
    if (response.status !== 200) return {};

    const json = await response.json();
    const rawList = Array.isArray(json)
      ? json
      : json.users || json.data?.users || json.data || [];

    const map = {};
    for (let i = 0; i < rawList.length; i += 1) {
      const raw = rawList[i];
      if (!raw) continue;
      const profile = normalizeUserProfile(raw, baseUrl);
      if (profile.name) map[profile.name] = profile;
      if (profile.id) {
        map[`users/${profile.id}`] = profile;
        map[String(profile.id)] = profile;
      }
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Authentifizierungs- & Status-Check für Memos v0.24.0:
 * Route: GET ${baseUrl}/api/v1/memos?pageSize=1
 * Header: Accept: application/json, Authorization: Bearer <TOKEN>
 */
export async function validateAuthentication({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) {
    return { ok: false, error: 'Server-URL darf nicht leer sein.' };
  }
  const cleanToken = sanitizeToken(accessToken);
  if (!cleanToken) {
    return { ok: false, error: 'Access Token darf nicht leer sein.' };
  }

  const caps = await detectApiCapabilities(baseUrl, { force: true });
  const headers = createGetHeaders(cleanToken);

  // Modern Memos (26.x+): /api/auth/me requires valid authentication
  if (caps.apiPrefix === '/api') {
    const meEndpoint = `${baseUrl}/api/auth/me`;
    let meResp;
    try {
      meResp = await fetchWithTimeout(meEndpoint, { method: 'GET', headers }, 10000);
    } catch (err) {
      return {
        ok: false,
        error: `Verbindungsfehler: ${err.message || 'Server nicht erreichbar.'}`,
      };
    }

    if (meResp.status === 200) {
      const jwt = parseJwtPayload(cleanToken);
      const json = await meResp.json().catch(() => ({}));
      const user = hasMeaningfulUserData(json)
        ? normalizeUserProfile(json, baseUrl, jwt)
        : normalizeUserProfile({}, baseUrl, jwt);
      return {
        ok: true,
        user,
        serverVersion: caps.version,
        apiPrefix: caps.apiPrefix,
        message: 'Verbindung erfolgreich hergestellt!',
      };
    }

    if (meResp.status === 401 || meResp.status === 403) {
      return {
        ok: false,
        status: meResp.status,
        error: `Zugriffstoken ungültig oder abgelaufen (Status ${meResp.status}).`,
      };
    }

    const errText = await meResp.text().catch(() => '');
    return {
      ok: false,
      status: meResp.status,
      error: `Server antwortete mit HTTP ${meResp.status}: ${errText.slice(0, 100)}`,
    };
  }

  // Legacy Memos (0.24.x): /api/v1/memos liefert für Gäste Status 200 (öffentliche Notizen).
  // Daher MUSS ein authentifizierter Endpunkt wie /api/v1/inboxes (oder /api/v1/users) geprüft werden,
  // um ungültige oder abgelaufene Tokens zuverlässig mit HTTP 401 abzufangen!
  const endpoint = `${baseUrl}/api/v1/inboxes`;

  let response;
  try {
    response = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers,
    }, 10000);

    // Fallback falls /api/v1/inboxes auf einer älteren Version 404 liefert
    if (response.status === 404) {
      const fallbackEndpoint = `${baseUrl}/api/v1/users`;
      response = await fetchWithTimeout(fallbackEndpoint, {
        method: 'GET',
        headers,
      }, 10000);
    }
  } catch (err) {
    return {
      ok: false,
      error: `Verbindungsfehler: ${err.message || 'Server nicht erreichbar.'}`,
    };
  }

  // Status 200: Verbindung erfolgreich
  if (response.status === 200) {
    const jwt = parseJwtPayload(cleanToken);
    const fetchedUser = await fetchCurrentUser({
      serverUrl: baseUrl,
      accessToken: cleanToken,
    });
    const user = fetchedUser || normalizeUserProfile({}, baseUrl, jwt);

    return {
      ok: true,
      user,
      serverVersion: caps.version,
      apiPrefix: caps.apiPrefix,
      message: `Verbindung erfolgreich hergestellt!`,
    };
  }

  // Status 401 oder 403: Token ungültig oder abgelaufen
  if (response.status === 401 || response.status === 403) {
    return {
      ok: false,
      status: response.status,
      error: 'Zugriffstoken ungültig oder abgelaufen (Status ' + response.status + ').',
    };
  }

  // Status 501 oder 404: Route nicht unterstützt
  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', {
      method: 'GET',
      url: endpoint,
      status: response.status,
    });
    return {
      ok: false,
      status: response.status,
      error: 'Server unterstützt Endpunkt nicht (HTTP ' + response.status + '). Überprüfe die Memos-Version.',
    };
  }

  const errText = await response.text().catch(() => '');
  console.error('[Memos API Error]', {
    method: 'GET',
    url: endpoint,
    status: response.status,
    details: errText,
  });
  return {
    ok: false,
    status: response.status,
    error: `Server antwortete mit HTTP ${response.status}: ${errText.slice(0, 100)}`,
  };
}

/**
 * Tests connection and validates token.
 */
export async function testConnection({ serverUrl, accessToken }) {
  const result = await validateAuthentication({ serverUrl, accessToken });
  if (result.ok) {
    return {
      ok: true,
      message: result.message,
      user: result.user,
    };
  }
  return {
    ok: false,
    message: result.error,
  };
}

/**
 * Extrahiert das Memos-Array robust aus jeder v0.24 Response-Variante
 */
export function extractMemosFromResponse(json) {
  if (!json) return [];
  if (Array.isArray(json)) return json;
  if (Array.isArray(json.memos)) return json.memos;
  if (json.data) {
    if (Array.isArray(json.data.memos)) return json.data.memos;
    if (Array.isArray(json.data)) return json.data;
  }
  return [];
}

/**
 * Normalizes memo data for v0.24.0
 */
export function normalizeMemo(memo, index = 0, serverUrl = '') {
  if (!memo) return null;

  let createdDate = new Date();
  const rawTime = memo.createTime || memo.displayTime || memo.createdTs;

  if (rawTime) {
    if (typeof rawTime === 'number') {
      createdDate = new Date(rawTime > 1e11 ? rawTime : rawTime * 1000);
    } else {
      createdDate = new Date(rawTime);
    }
  }

  // Canonical name in Memos v0.24 is "memos/..."
  const memoName = memo.name || (memo.id ? `memos/${memo.id}` : `memos/local-${index}-${createdDate.getTime()}`);
  const numericOrShortId = String(memo.id || memoName.replace(/^memos\//, ''));
  const normalizedState = memo.rowStatus || memo.state || 'NORMAL';

  const cleanServer = normalizeServerUrl(serverUrl);
  const rawResources = Array.isArray(memo.attachments)
    ? memo.attachments
    : Array.isArray(memo.resources)
    ? memo.resources
    : Array.isArray(memo.resourceList)
    ? memo.resourceList
    : [];

  const normalizedResources = rawResources.map((res) => {
    const isAttachment =
      typeof res.name === 'string' && res.name.startsWith('attachments/');
    const rawName =
      res.name ||
      (res.id
        ? isAttachment
          ? `attachments/${res.id}`
          : `resources/${res.id}`
        : '');
    const filename = res.filename ? encodeURIComponent(res.filename) : '';
    const resourcePath =
      rawName.startsWith('attachments/') || rawName.startsWith('resources/')
        ? rawName
        : `resources/${rawName}`;
    const fullUrl =
      cleanServer && resourcePath
        ? `${cleanServer}/file/${resourcePath}/${filename}`
        : '';

    return {
      ...res,
      externalLink: res.externalLink || res.external_link || '',
      url: res.url || res.uri || res.externalLink || res.external_link || fullUrl,
    };
  });

  const commentCountFromMeta =
    typeof memo.commentCount === 'number'
      ? memo.commentCount
      : typeof memo.comment_count === 'number'
      ? memo.comment_count
      : null;
  const rawRelations = Array.isArray(memo.relations) ? memo.relations : [];
  const derivedCommentCount = rawRelations.filter(
    (r) =>
      r &&
      (r.type === 'COMMENT' || r.type === 2) &&
      (r.relatedMemo?.name === memoName || r.related_memo?.name === memoName)
  ).length;

  return {
    id: numericOrShortId,
    name: memoName,
    content: memo.content || '',
    createTime: memo.createTime || createdDate.toISOString(),
    timestamp: isNaN(createdDate.getTime()) ? Date.now() : createdDate.getTime(),
    visibility: (memo.visibility || 'PRIVATE').toUpperCase(),
    rowStatus: normalizedState,
    state: normalizedState,
    pinned: Boolean(memo.pinned),
    parent: typeof memo.parent === 'string' ? memo.parent : '',
    reactions: Array.isArray(memo.reactions) ? memo.reactions : [],
    relations: rawRelations,
    commentCount:
      commentCountFromMeta !== null ? commentCountFromMeta : derivedCommentCount,
    creator: memo.creator || memo.creatorId || '',
    creatorName: memo.creatorName || '',
    creatorAvatarUrl: resolveAvatarUrl(memo.creatorAvatarUrl || memo.avatarUrl, serverUrl),
    serverUrl: cleanServer || memo.serverUrl || '',
    resources: normalizedResources,
    raw: memo,
  };
}

/**
 * Notizen abrufen: GET ${baseUrl}/api/v1/memos?pageSize=${pageSize}&parent=users/<sub_id>
 * Header: Accept: application/json, Authorization: Bearer <TOKEN>
 * (Kein Body! Mit parent=users/<sub_id>, damit Memos v0.24 auch PRIVATE Notizen liefert!)
 */
export async function fetchMemos({ serverUrl, accessToken, filter = '', pageSize = 50 }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) {
    throw new Error('Server-URL fehlt. Bitte konfigurieren.');
  }

  // Ensure fresh token from storage if not provided in args
  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) {
    cleanToken = ((await getAccessToken()) || '').trim();
  }
  if (!cleanToken) {
    throw new Error('Kein Access Token hinterlegt. Bitte in den Einstellungen anmelden.');
  }

  const caps = await detectApiCapabilities(baseUrl);
  const parent = getCreatorParentFromToken(cleanToken);
  let endpoint = `${baseUrl}${caps.apiPrefix}/memos?pageSize=${pageSize}`;
  if (caps.apiPrefix === '/api/v1' && parent) {
    endpoint += `&parent=${encodeURIComponent(parent)}`;
  }
  if (filter) {
    endpoint += `&filter=${encodeURIComponent(filter)}`;
  }

  const headers = createGetHeaders(cleanToken);
  const response = await fetchWithTimeout(endpoint, {
    method: 'GET',
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }

  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'GET', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Server-Fehler (${response.status}): ${text.slice(0, 100)}`);
  }

  const json = await response.json();
  const rawList = extractMemosFromResponse(json);

  // Normalize & deduplicate by canonical name
  const seen = new Set();
  const normalized = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = normalizeMemo(rawList[i], i, baseUrl);
    if (!item) continue;
    const uniqueKey = item.name || item.id;
    if (!seen.has(uniqueKey)) {
      seen.add(uniqueKey);
      normalized.push(item);
    }
  }

  // Newest memos first
  normalized.sort((a, b) => b.timestamp - a.timestamp);

  return normalized;
}

/**
 * Memo erstellen (POST): POST ${baseUrl}/api/v1/memos
 * Header: Content-Type: application/json, Accept: application/json, Authorization: Bearer <TOKEN>
 * Body: { "content": "Notiztext...", "visibility": "PROTECTED" }
 */
export async function createMemo({ serverUrl, accessToken, content, visibility = 'PROTECTED' }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) {
    throw new Error('Server-URL fehlt. Bitte in den Einstellungen konfigurieren.');
  }
  if (!content || !content.trim()) {
    throw new Error('Notizinhalt darf nicht leer sein.');
  }

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) {
    cleanToken = ((await getAccessToken()) || '').trim();
  }
  if (!cleanToken) {
    throw new Error('Authentifizierung fehlt: Kein Access Token hinterlegt.');
  }

  // Consistent visibility: default to PROTECTED for shared timeline, or PRIVATE/PUBLIC
  const cleanVisibility = (visibility || 'PROTECTED').toUpperCase();

  const caps = await detectApiCapabilities(baseUrl);
  const endpoint = `${baseUrl}${caps.apiPrefix}/memos`;
  const headers = createPostHeaders(cleanToken);

  const response = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      content: content.trim(),
      visibility: cleanVisibility,
    }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }

  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'POST', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Fehler beim Erstellen (${response.status}): ${text.slice(0, 100)}`);
  }

  const json = await response.json();
  const raw = json.memo || json.data?.memo || json.data || json;
  return normalizeMemo(raw, 0, baseUrl);
}

/**
 * Memo löschen (DELETE): DELETE ${baseUrl}/api/v1/{name}
 */
export async function deleteMemo({ serverUrl, accessToken, memoName }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) {
    cleanToken = ((await getAccessToken()) || '').trim();
  }

  const caps = await detectApiCapabilities(baseUrl);
  const formattedName = memoName.startsWith('memos/') ? memoName : `memos/${memoName}`;
  const endpoint = `${baseUrl}${caps.apiPrefix}/${formattedName}`;
  const headers = createGetHeaders(cleanToken);

  const response = await fetchWithTimeout(endpoint, {
    method: 'DELETE',
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }

  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'DELETE', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    throw new Error(`Löschen fehlgeschlagen (HTTP ${response.status})`);
  }
  return true;
}

/**
 * Memo archivieren (PATCH): PATCH ${baseUrl}/api/v1/{name}?updateMask=rowStatus
 */
export async function archiveMemo({ serverUrl, accessToken, memoName }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) {
    cleanToken = ((await getAccessToken()) || '').trim();
  }

  const caps = await detectApiCapabilities(baseUrl);
  const formattedName = memoName.startsWith('memos/') ? memoName : `memos/${memoName}`;
  const isModern = caps.apiPrefix === '/api';
  const endpoint = isModern
    ? `${baseUrl}/api/${formattedName}?updateMask=state`
    : `${baseUrl}/api/v1/${formattedName}?updateMask=rowStatus`;
  const headers = createPostHeaders(cleanToken);

  const response = await fetchWithTimeout(endpoint, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(
      isModern ? { state: 'ARCHIVED' } : { rowStatus: 'ARCHIVED' }
    ),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }

  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'PATCH', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    throw new Error(`Archivieren fehlgeschlagen (HTTP ${response.status})`);
  }
  return true;
}

/**
 * Memo aktualisieren (PATCH): PATCH ${baseUrl}{apiPrefix}/{name}?updateMask=content[,visibility]
 * Kompatibel mit Memos 26.x (`/api`) und Legacy 0.24.x (`/api/v1`).
 */
export async function updateMemo({
  serverUrl,
  accessToken,
  memoName,
  content,
  visibility,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) {
    throw new Error('Server-URL fehlt.');
  }
  if (!memoName) {
    throw new Error('Memo-ID fehlt.');
  }

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) {
    cleanToken = sanitizeToken((await getAccessToken()) || '');
  }
  if (!cleanToken) {
    throw new Error('Authentifizierung fehlt: Kein Access Token hinterlegt.');
  }

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedName = memoName.startsWith('memos/')
    ? memoName
    : `memos/${memoName}`;

  const maskFields = ['content'];
  const bodyObj = {
    name: formattedName,
    content: String(content ?? ''),
  };

  if (visibility) {
    maskFields.push('visibility');
    bodyObj.visibility = String(visibility).toUpperCase();
  }

  const endpoint = `${baseUrl}${caps.apiPrefix}/${formattedName}?updateMask=${maskFields.join(',')}`;
  const headers = createPostHeaders(cleanToken);
  const doFetch = fetchImpl || fetchWithTimeout;

  const response = await doFetch(endpoint, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(bodyObj),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }

  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', {
      method: 'PATCH',
      url: endpoint,
      status: response.status,
    });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Speichern fehlgeschlagen (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
    );
  }

  const json = await response.json();
  const raw = json?.memo || json?.data?.memo || json?.data || json;
  return normalizeMemo(raw, 0, baseUrl);
}

/* =====================================================================
 * ADMINISTRATION ENDPOINTS (v0.24.0)
 * ===================================================================== */

export async function fetchAdminUsers({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) cleanToken = ((await getAccessToken()) || '').trim();

  const caps = await detectApiCapabilities(baseUrl);
  const endpoint = `${baseUrl}${caps.apiPrefix}/users`;
  const headers = createGetHeaders(cleanToken);

  const response = await fetchWithTimeout(endpoint, {
    method: 'GET',
    headers,
  });

  if (response.status === 403) {
    throw new Error('Keine Administrator-Rechte (HTTP 403). Dieser Bereich ist nur für Host/Admin verfügbar.');
  }
  if (response.status === 401) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }
  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'GET', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Fehler beim Laden der Benutzer (${response.status}): ${errText.slice(0, 80)}`);
  }

  const json = await response.json();
  const rawList = Array.isArray(json)
    ? json
    : json.users || json.data?.users || json.data || [];

  return rawList.map((u, idx) => ({
    id: u.id || u.name || `u-${idx}`,
    username: u.username || 'Unbekannt',
    nickname: u.nickname || '',
    displayName: u.nickname || u.displayName || u.username || 'Benutzer',
    role: (u.role || 'USER').toUpperCase(),
    email: u.email || '',
    avatarUrl: resolveAvatarUrl(u.avatarUrl, baseUrl),
    rowStatus: u.rowStatus || 'ACTIVE',
    createTime: u.createTime || null,
  }));
}

export async function fetchAdminSystemInfo({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) cleanToken = ((await getAccessToken()) || '').trim();

  const caps = await detectApiCapabilities(baseUrl);
  let endpoint = `${baseUrl}${caps.apiPrefix}/instance/profile`;
  const headers = createGetHeaders(cleanToken);

  let response = await fetchWithTimeout(endpoint, {
    method: 'GET',
    headers,
  });

  if (response.status === 404 || !(response.headers?.get?.('content-type') || '').includes('application/json')) {
    endpoint = `${baseUrl}/api/v1/system/info`;
    response = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers,
    });
  }

  if (response.status === 404) {
    endpoint = `${baseUrl}/api/v1/workspace/profile`;
    response = await fetchWithTimeout(endpoint, {
      method: 'GET',
      headers,
    });
  }

  if (response.status === 403) {
    throw new Error('Keine Administrator-Rechte (HTTP 403).');
  }
  if (response.status === 401) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }
  if (response.status === 501 || response.status === 404) {
    console.error('[Memos API Error]', { method: 'GET', url: endpoint, status: response.status });
    throw new Error('Server unterstützt Endpunkt nicht. Überprüfe die Memos-Version.');
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Systeminfo nicht verfügbar (${response.status}): ${errText.slice(0, 80)}`);
  }

  const json = await response.json();
  const data = json.systemInfo || json.profile || json.data || json;

  return {
    version: data.version || 'v0.24.0',
    mode: data.mode || 'prod',
    profile: data.profile || {},
    dbSize: data.dbSize || null,
    serverTime: new Date().toISOString(),
    raw: data,
  };
}

export async function fetchAdminIdentityProviders({ serverUrl, accessToken }) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = (accessToken || '').trim();
  if (!cleanToken) cleanToken = ((await getAccessToken()) || '').trim();

  const caps = await detectApiCapabilities(baseUrl);
  let endpoint =
    caps.apiPrefix === '/api'
      ? `${baseUrl}/api/identity-providers`
      : `${baseUrl}/api/v1/identityProviders`;
  const headers = createGetHeaders(cleanToken);

  const response = await fetchWithTimeout(endpoint, {
    method: 'GET',
    headers,
  });

  if (response.status === 403) {
    throw new Error('Keine Administrator-Rechte (HTTP 403).');
  }
  if (response.status === 401) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }
  if (response.status === 404 || response.status === 501) {
    return [];
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`SSO-Anbieter konnten nicht geladen werden (${response.status}): ${errText.slice(0, 80)}`);
  }

  const json = await response.json();
  const rawList = Array.isArray(json)
    ? json
    : json.identityProviders || json.identity_providers || json.data?.identityProviders || json.data || [];

  return rawList.map((idp, idx) => ({
    id: idp.id || idp.name || `idp-${idx}`,
    name: idp.title || idp.name || 'OIDC Provider',
    type: idp.type || 'OAUTH2 / OIDC',
    identifierFilter: idp.identifierFilter || '',
    clientId: idp.config?.oauth2Config?.clientId || idp.clientId || '',
    authUrl: idp.config?.oauth2Config?.authUrl || '',
    status: idp.status || 'ACTIVE',
  }));
}

function normalizeUserIdSegment(userId) {
  const raw = String(userId || '').trim();
  if (!raw) return '';
  return raw.replace(/^users\//i, '');
}

/**
 * Aktualisiert Profilfelder (Anzeigename, Bio/Beschreibung, E-Mail) über Dual-API PATCH.
 */
export async function updateUserProfile({
  serverUrl,
  accessToken,
  userId,
  displayName,
  description,
  email,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) {
    cleanToken = sanitizeToken((await getAccessToken()) || '');
  }
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const cleanId = normalizeUserIdSegment(userId);
  if (!cleanId) throw new Error('Benutzer-ID fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createPostHeaders(cleanToken);

  const attempts =
    caps.apiPrefix === '/api'
      ? [
          {
            endpoint: `${baseUrl}/api/users/${encodeURIComponent(cleanId)}?updateMask=display_name,description,email`,
            body: {
              name: `users/${cleanId}`,
              displayName: String(displayName ?? '').trim(),
              description: String(description ?? '').trim(),
              email: String(email ?? '').trim(),
            },
          },
          {
            endpoint: `${baseUrl}/api/users/${encodeURIComponent(cleanId)}?updateMask=nickname,description,email`,
            body: {
              name: `users/${cleanId}`,
              nickname: String(displayName ?? '').trim(),
              description: String(description ?? '').trim(),
              email: String(email ?? '').trim(),
            },
          },
        ]
      : [
          {
            endpoint: `${baseUrl}/api/v1/users/${encodeURIComponent(cleanId)}?updateMask=nickname,description,email`,
            body: {
              name: `users/${cleanId}`,
              nickname: String(displayName ?? '').trim(),
              description: String(description ?? '').trim(),
              email: String(email ?? '').trim(),
            },
          },
        ];

  let lastError = null;
  for (const attempt of attempts) {
    const response = await doFetch(attempt.endpoint, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(attempt.body),
    });

    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder keine Berechtigung.');
    }

    if (response.ok) {
      const json = await response.json();
      const rawUser = json?.user || json?.data?.user || json?.data || json;
      return normalizeUserProfile(rawUser, baseUrl);
    }

    const errText = await response.text().catch(() => '');
    lastError = new Error(
      `Profil konnte nicht gespeichert werden (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
    );
    if (response.status !== 400 && response.status !== 404 && response.status !== 501) {
      throw lastError;
    }
  }

  throw lastError || new Error('Profil konnte nicht aktualisiert werden.');
}

/**
 * Listet persönliche Zugangstoken (PATs) des aktuellen Benutzers auf.
 * Unterstützt Memos 26.x (`/api/users/{id}/personalAccessTokens`) und 0.24.x (`/api/v1/users/{id}/access_tokens`).
 */
export async function fetchPersonalAccessTokens({
  serverUrl,
  accessToken,
  userId,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) {
    cleanToken = sanitizeToken((await getAccessToken()) || '');
  }
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const cleanId = normalizeUserIdSegment(userId);
  if (!cleanId) throw new Error('Benutzer-ID fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createGetHeaders(cleanToken);

  const endpoints =
    caps.apiPrefix === '/api'
      ? [
          `${baseUrl}/api/users/${encodeURIComponent(cleanId)}/personalAccessTokens`,
          `${baseUrl}/api/v1/users/${encodeURIComponent(cleanId)}/access_tokens`,
        ]
      : [
          `${baseUrl}/api/v1/users/${encodeURIComponent(cleanId)}/access_tokens`,
          `${baseUrl}/api/users/${encodeURIComponent(cleanId)}/personalAccessTokens`,
        ];

  let lastStatus = 0;
  for (const endpoint of endpoints) {
    const response = await doFetch(endpoint, { method: 'GET', headers });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder keine Berechtigung.');
    }
    if (!response.ok) {
      if (response.status === 404 || response.status === 501) continue;
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Zugangstoken konnten nicht geladen werden (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
    const contentType = response.headers?.get?.('content-type') || '';
    if (contentType && !contentType.includes('application/json')) continue;

    const json = await response.json();
    const rawList = Array.isArray(json)
      ? json
      : json.personalAccessTokens ||
        json.personal_access_tokens ||
        json.accessTokens ||
        json.access_tokens ||
        json.data ||
        [];

    return rawList.map((tok, idx) => {
      const fullName = tok.name || '';
      const shortId =
        tok.id ||
        (fullName ? fullName.split('/').pop() : '') ||
        tok.accessToken ||
        `tok-${idx}`;
      return {
        name: fullName,
        id: String(shortId),
        description: tok.description || 'Ohne Beschreibung',
        createdAt: tok.createdAt || tok.createTime || tok.issuedAt || null,
        expiresAt: tok.expiresAt || tok.expireTime || null,
        lastUsedAt: tok.lastUsedAt || tok.lastUsedTime || null,
      };
    });
  }

  throw new Error(
    `Zugangstoken-Endpunkt nicht verfügbar (HTTP ${lastStatus || 404}).`
  );
}

/**
 * Widerruft / löscht ein persönliches Zugangstoken (PAT).
 */
export async function deletePersonalAccessToken({
  serverUrl,
  accessToken,
  userId,
  tokenName,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!tokenName) throw new Error('Token-ID fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) {
    cleanToken = sanitizeToken((await getAccessToken()) || '');
  }
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const cleanId = normalizeUserIdSegment(userId);
  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createGetHeaders(cleanToken);

  const rawName = String(tokenName).trim();
  let endpoints = [];
  if (rawName.startsWith('users/')) {
    endpoints = [`${baseUrl}${caps.apiPrefix}/${rawName}`];
  } else if (cleanId) {
    endpoints =
      caps.apiPrefix === '/api'
        ? [
            `${baseUrl}/api/users/${encodeURIComponent(cleanId)}/personalAccessTokens/${encodeURIComponent(rawName)}`,
            `${baseUrl}/api/v1/users/${encodeURIComponent(cleanId)}/access_tokens/${encodeURIComponent(rawName)}`,
          ]
        : [
            `${baseUrl}/api/v1/users/${encodeURIComponent(cleanId)}/access_tokens/${encodeURIComponent(rawName)}`,
            `${baseUrl}/api/users/${encodeURIComponent(cleanId)}/personalAccessTokens/${encodeURIComponent(rawName)}`,
          ];
  } else {
    throw new Error('Benutzer-ID fehlt.');
  }

  let lastStatus = 0;
  for (const endpoint of endpoints) {
    const response = await doFetch(endpoint, { method: 'DELETE', headers });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder keine Berechtigung.');
    }
    if (response.ok) return true;
    if (response.status !== 404 && response.status !== 501) {
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Token konnte nicht gelöscht werden (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
  }

  throw new Error(`Token konnte nicht gelöscht werden (HTTP ${lastStatus || 404}).`);
}

/* =====================================================================
 * PINNING, REACTIONS & COMMENTS (Dual-API: Memos 26.x & v0.24.x)
 * ===================================================================== */

/**
 * Pins or unpins a memo via Dual-API PATCH (`updateMask=pinned`).
 */
export async function togglePinMemo({
  serverUrl,
  accessToken,
  memoName,
  pinned,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!memoName) throw new Error('Memo-ID fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) cleanToken = sanitizeToken((await getAccessToken()) || '');
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedName = String(memoName).startsWith('memos/')
    ? String(memoName)
    : `memos/${memoName}`;
  const targetPinned = Boolean(pinned);
  const endpoint = `${baseUrl}${caps.apiPrefix}/${formattedName}?updateMask=pinned`;
  const doFetch = fetchImpl || fetchWithTimeout;

  const response = await doFetch(endpoint, {
    method: 'PATCH',
    headers: createPostHeaders(cleanToken),
    body: JSON.stringify({ name: formattedName, pinned: targetPinned }),
  });

  if (response.status === 401 || response.status === 403) {
    throw new Error('Zugriffstoken ungültig oder abgelaufen.');
  }
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `Pin update failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
    );
  }

  const json = await response.json();
  const raw = json?.memo || json?.data?.memo || json?.data || json;
  const normalized = normalizeMemo(raw, 0, baseUrl);
  return {
    ...(normalized || {}),
    pinned: targetPinned,
  };
}

/**
 * Adds or updates an emoji reaction on a memo.
 */
export async function upsertMemoReaction({
  serverUrl,
  accessToken,
  memoName,
  reactionType,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!memoName) throw new Error('Memo-ID fehlt.');
  if (!reactionType) throw new Error('Reaction emoji fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) cleanToken = sanitizeToken((await getAccessToken()) || '');
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedName = String(memoName).startsWith('memos/')
    ? String(memoName)
    : `memos/${memoName}`;
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createPostHeaders(cleanToken);

  const prefixes =
    caps.apiPrefix === '/api' ? ['/api', '/api/v1'] : ['/api/v1', '/api'];

  let lastStatus = 0;
  for (const prefix of prefixes) {
    const endpoint = `${baseUrl}${prefix}/${formattedName}/reactions`;
    const response = await doFetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        reaction: {
          contentId: formattedName,
          reactionType: String(reactionType),
        },
      }),
    });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder abgelaufen.');
    }
    if (response.ok) {
      const json = await response.json();
      const raw = json?.reaction || json?.data?.reaction || json?.data || json;
      return {
        id: raw?.id ?? raw?.name ?? `react-${Date.now()}`,
        name: raw?.name || '',
        creator: raw?.creator || raw?.creatorId || '',
        contentId: raw?.contentId || raw?.content_id || formattedName,
        reactionType: raw?.reactionType || raw?.reaction_type || String(reactionType),
      };
    }
    if (response.status !== 404 && response.status !== 501) {
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Reaction failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
  }

  throw new Error(`Reaction endpoint unavailable (HTTP ${lastStatus || 404}).`);
}

/**
 * Deletes an emoji reaction from a memo.
 */
export async function deleteMemoReaction({
  serverUrl,
  accessToken,
  memoName,
  reactionId,
  reactionName,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!reactionId && !reactionName) throw new Error('Reaction-ID fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) cleanToken = sanitizeToken((await getAccessToken()) || '');
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedMemo = memoName
    ? String(memoName).startsWith('memos/')
      ? String(memoName)
      : `memos/${memoName}`
    : '';
  const cleanName = String(reactionName || '').trim().replace(/^\/+/, '');
  const cleanId = String(reactionId || '').trim().split('/').pop();
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createGetHeaders(cleanToken);

  const candidates = [];
  if (cleanName && (cleanName.startsWith('memos/') || cleanName.startsWith('reactions/'))) {
    candidates.push(`${baseUrl}${caps.apiPrefix}/${cleanName}`);
  }
  if (formattedMemo && cleanId) {
    candidates.push(`${baseUrl}${caps.apiPrefix}/${formattedMemo}/reactions/${encodeURIComponent(cleanId)}`);
  }
  if (cleanId) {
    candidates.push(`${baseUrl}/api/v1/reactions/${encodeURIComponent(cleanId)}`);
    candidates.push(`${baseUrl}/api/reactions/${encodeURIComponent(cleanId)}`);
  }

  let lastStatus = 0;
  for (const endpoint of candidates) {
    const response = await doFetch(endpoint, { method: 'DELETE', headers });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder abgelaufen.');
    }
    if (response.ok) return true;
    if (response.status !== 404 && response.status !== 501) {
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Delete reaction failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
  }

  throw new Error(`Delete reaction endpoint unavailable (HTTP ${lastStatus || 404}).`);
}

/**
 * Fetches comments for a memo across legacy (`/comments`) and modern (`?filter=parent == "..."`) Memos APIs.
 */
export async function fetchMemoComments({
  serverUrl,
  accessToken,
  memoName,
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!memoName) throw new Error('Memo-ID fehlt.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) cleanToken = sanitizeToken((await getAccessToken()) || '');
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedName = String(memoName).startsWith('memos/')
    ? String(memoName)
    : `memos/${memoName}`;
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createGetHeaders(cleanToken);

  const filterExpr = `parent == "${formattedName}"`;
  const endpoints = [
    `${baseUrl}${caps.apiPrefix}/${formattedName}/comments`,
    `${baseUrl}${caps.apiPrefix}/memos?filter=${encodeURIComponent(filterExpr)}`,
    `${baseUrl}/api/v1/${formattedName}/comments`,
  ];

  let lastStatus = 0;
  for (const endpoint of endpoints) {
    const response = await doFetch(endpoint, { method: 'GET', headers });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder abgelaufen.');
    }
    if (!response.ok) {
      if (response.status === 404 || response.status === 501) continue;
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Comments load failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
    const contentType = response.headers?.get?.('content-type') || '';
    if (contentType && !contentType.includes('application/json')) continue;

    const json = await response.json();
    const rawList = extractMemosFromResponse(json);
    return rawList.map((m, idx) => normalizeMemo(m, idx, baseUrl)).filter(Boolean);
  }

  throw new Error(`Comments endpoint unavailable (HTTP ${lastStatus || 404}).`);
}

/**
 * Creates a comment on a memo across legacy (`POST /comments`) and modern (`POST /memos` with `parent`) Memos APIs.
 */
export async function createMemoComment({
  serverUrl,
  accessToken,
  memoName,
  content,
  visibility = 'PRIVATE',
  fetchImpl,
}) {
  const baseUrl = normalizeServerUrl(serverUrl);
  if (!baseUrl) throw new Error('Server-URL fehlt.');
  if (!memoName) throw new Error('Memo-ID fehlt.');
  const trimmed = String(content || '').trim();
  if (!trimmed) throw new Error('Comment cannot be empty.');

  let cleanToken = sanitizeToken(accessToken || '');
  if (!cleanToken) cleanToken = sanitizeToken((await getAccessToken()) || '');
  if (!cleanToken) throw new Error('Authentifizierung fehlt.');

  const caps = await detectApiCapabilities(baseUrl, { fetchImpl });
  const formattedName = String(memoName).startsWith('memos/')
    ? String(memoName)
    : `memos/${memoName}`;
  const doFetch = fetchImpl || fetchWithTimeout;
  const headers = createPostHeaders(cleanToken);
  const vis = String(visibility || 'PRIVATE').toUpperCase();

  const attempts = [
    {
      endpoint: `${baseUrl}${caps.apiPrefix}/${formattedName}/comments`,
      body: { content: trimmed, visibility: vis },
    },
    {
      endpoint: `${baseUrl}${caps.apiPrefix}/memos`,
      body: { parent: formattedName, content: trimmed, visibility: vis },
    },
    {
      endpoint: `${baseUrl}/api/v1/${formattedName}/comments`,
      body: { content: trimmed, visibility: vis },
    },
  ];

  let lastStatus = 0;
  for (const attempt of attempts) {
    const response = await doFetch(attempt.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(attempt.body),
    });
    lastStatus = response.status;
    if (response.status === 401 || response.status === 403) {
      throw new Error('Zugriffstoken ungültig oder abgelaufen.');
    }
    if (response.ok) {
      const json = await response.json();
      const raw = json?.memo || json?.data?.memo || json?.data || json;
      const normalized = normalizeMemo(raw, 0, baseUrl);
      return {
        ...(normalized || {}),
        parent: normalized?.parent || formattedName,
        content: normalized?.content || trimmed,
      };
    }
    if (response.status !== 404 && response.status !== 501) {
      const errText = await response.text().catch(() => '');
      throw new Error(
        `Comment failed (HTTP ${response.status})${errText ? `: ${errText.slice(0, 80)}` : ''}`
      );
    }
  }

  throw new Error(`Comment endpoint unavailable (HTTP ${lastStatus || 404}).`);
}

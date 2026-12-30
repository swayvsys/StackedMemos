import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_THEME_ID as THEME_DEFAULT_ID,
  THEME_LIST,
} from '../theme/colors';
import {
  DEFAULT_LANGUAGE as I18N_DEFAULT_LANGUAGE,
  VALID_LANGUAGE_IDS as I18N_VALID_LANGUAGE_IDS,
} from '../i18n/translations';

const STORAGE_KEYS = {
  SERVER_URL: '@memos_server_url',
  LEGACY_SERVER_URL: 'memos_server_url',
  ACCESS_TOKEN: '@memos_access_token',
  LEGACY_ACCESS_TOKEN: 'memos_access_token',
  USERNAME: 'memos_username',
  USER_PROFILE: 'memos_user_profile',
  AUTO_SYNC_ENABLED: 'memos_auto_sync_enabled',
  SYNC_INTERVAL_SECONDS: 'memos_sync_interval_seconds',
  OFFLINE_QUEUE: '@memos_offline_queue',
  WIREGUARD_ENABLED: '@memos_wireguard_enabled',
  WIREGUARD_TUNNEL_NAME: '@memos_wireguard_tunnel_name',
  THEME_ID: '@memos_theme_id',
  EDITOR_SETTINGS: '@memos_editor_settings',
  LANGUAGE: '@memos_language',
  APP_LOCK_SETTINGS: '@memos_app_lock_settings',
  SERVER_PROFILES: '@memos_server_profiles',
  ACTIVE_PROFILE_ID: '@memos_active_profile_id',
};

export const VALID_APP_LOCK_TIMEOUTS = [0, 60, 300];
export const DEFAULT_APP_LOCK_SETTINGS = {
  enabled: false,
  timeoutSeconds: 0,
};

export const DEFAULT_WIREGUARD_TUNNEL = '';
export const DEFAULT_THEME_ID = THEME_DEFAULT_ID;
export const VALID_THEME_IDS = THEME_LIST.map((t) => t.id);
export const DEFAULT_LANGUAGE = I18N_DEFAULT_LANGUAGE;
export const VALID_LANGUAGE_IDS = I18N_VALID_LANGUAGE_IDS;
export const VALID_VISIBILITIES = ['PRIVATE', 'PROTECTED', 'PUBLIC'];
export const VALID_LINK_TAP_BEHAVIORS = ['open', 'ask'];
export const DEFAULT_EDITOR_SETTINGS = {
  defaultVisibility: 'PRIVATE',
  linkPreviewsEnabled: true,
  linkTapBehavior: 'open',
  autoListContinuation: true,
};

/**
 * Normalizes the server URL by trimming whitespace,
 * retaining http:// or https:// (allows local IPs like http://192.168.1.10:5230),
 * and removing trailing slashes.
 */
export function normalizeServerUrl(url) {
  if (!url) return '';
  let cleaned = url.trim();

  // If no protocol was provided
  if (!/^https?:\/\//i.test(cleaned)) {
    // If it looks like a local IP, localhost, or port is specified, default to http
    if (/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|localhost|127\.0\.0\.1)(:\d+)?/i.test(cleaned)) {
      cleaned = `http://${cleaned}`;
    } else {
      cleaned = `https://${cleaned}`;
    }
  }

  // Remove trailing slashes and spaces
  return cleaned.replace(/\/+$/, '');
}

/**
 * Saves the server URL to AsyncStorage (both @memos_server_url and legacy key)
 */
export async function saveServerUrl(url) {
  const normalized = normalizeServerUrl(url);
  await Promise.all([
    AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, normalized),
    AsyncStorage.setItem(STORAGE_KEYS.LEGACY_SERVER_URL, normalized),
  ]);
  return normalized;
}

/**
 * Retrieves the stored server URL (checks @memos_server_url and legacy memos_server_url)
 */
export async function getServerUrl() {
  try {
    const primary = await AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL);
    if (primary && primary.trim()) {
      return primary.trim();
    }
    const legacy = await AsyncStorage.getItem(STORAGE_KEYS.LEGACY_SERVER_URL);
    if (legacy && legacy.trim()) {
      const clean = normalizeServerUrl(legacy);
      await AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, clean);
      return clean;
    }
    return '';
  } catch (error) {
    console.error('Failed to get server URL:', error);
    return '';
  }
}

/**
 * Sanitizes access token by stripping outer quotes, trimming,
 * and removing any duplicate "Bearer " prefix.
 */
export function sanitizeToken(token) {
  if (!token) return '';
  let clean = String(token).trim().replace(/^["']|["']$/g, '');
  if (clean.toLowerCase().startsWith('bearer ')) {
    clean = clean.slice(7).trim();
  }
  return clean.replace(/^["']|["']$/g, '').trim();
}

/**
 * Saves the access token to AsyncStorage (both @memos_access_token and legacy key)
 */
export async function saveAccessToken(token) {
  const clean = sanitizeToken(token);
  await Promise.all([
    AsyncStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, clean),
    AsyncStorage.setItem(STORAGE_KEYS.LEGACY_ACCESS_TOKEN, clean),
  ]);
  return clean;
}

/**
 * Retrieves the stored access token (checks @memos_access_token and legacy memos_access_token)
 */
export async function getAccessToken() {
  try {
    const primary = await AsyncStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    if (primary && primary.trim()) {
      return sanitizeToken(primary);
    }
    const legacy = await AsyncStorage.getItem(STORAGE_KEYS.LEGACY_ACCESS_TOKEN);
    if (legacy && legacy.trim()) {
      const clean = sanitizeToken(legacy);
      await AsyncStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, clean);
      return clean;
    }
    return '';
  } catch (err) {
    console.error('Failed to get access token:', err);
    return '';
  }
}

/**
 * Saves display username
 */
export async function saveUsername(username) {
  const trimmed = (username || '').trim();
  await AsyncStorage.setItem(STORAGE_KEYS.USERNAME, trimmed);
  return trimmed;
}

/**
 * Retrieves stored username
 */
export async function getUsername() {
  try {
    const name = await AsyncStorage.getItem(STORAGE_KEYS.USERNAME);
    return name || 'User';
  } catch (_e) {
    return 'User';
  }
}

/**
 * Saves the full user profile object (avatarUrl, nickname, etc.)
 */
export async function saveUserProfile(profile) {
  try {
    if (profile) {
      await AsyncStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));
    } else {
      await AsyncStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
    }
  } catch (e) {
    console.error('Failed to save user profile:', e);
  }
}

/**
 * Retrieves the stored user profile object
 */
export async function getUserProfile() {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEYS.USER_PROFILE);
    return data ? JSON.parse(data) : null;
  } catch (e) {
    return null;
  }
}

/**
 * Loads all credentials & user settings at once
 */
export async function loadCredentials() {
  const [serverUrl, accessToken, username, userProfile] = await Promise.all([
    getServerUrl(),
    getAccessToken(),
    getUsername(),
    getUserProfile(),
  ]);
  return {
    serverUrl,
    accessToken,
    username: (userProfile && (userProfile.displayName || userProfile.nickname)) || username || 'User',
    userProfile,
  };
}

/**
 * Clears saved credentials completely (Logout)
 */
export async function clearCredentials() {
  await AsyncStorage.multiRemove([
    STORAGE_KEYS.SERVER_URL,
    STORAGE_KEYS.LEGACY_SERVER_URL,
    STORAGE_KEYS.ACCESS_TOKEN,
    STORAGE_KEYS.LEGACY_ACCESS_TOKEN,
    STORAGE_KEYS.USERNAME,
    STORAGE_KEYS.USER_PROFILE,
  ]);
}

/**
 * Saves whether automatic background polling is enabled (boolean, default true)
 */
export async function saveAutoSyncEnabled(enabled) {
  const boolVal = Boolean(enabled);
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.AUTO_SYNC_ENABLED, JSON.stringify(boolVal));
  } catch (e) {
    console.error('Failed to save autoSyncEnabled:', e);
  }
  return boolVal;
}

/**
 * Retrieves whether automatic background polling is enabled (default true)
 */
export async function getAutoSyncEnabled() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.AUTO_SYNC_ENABLED);
    if (raw === null || raw === undefined) return true;
    return JSON.parse(raw) !== false;
  } catch (e) {
    return true;
  }
}

/**
 * Saves the polling interval in seconds (5 | 8 | 15 | 30, default 8)
 */
export async function saveSyncIntervalSeconds(seconds) {
  const validIntervals = [5, 8, 15, 30];
  const parsed = Number(seconds);
  const finalVal = validIntervals.includes(parsed) ? parsed : 8;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.SYNC_INTERVAL_SECONDS, String(finalVal));
  } catch (e) {
    console.error('Failed to save syncIntervalSeconds:', e);
  }
  return finalVal;
}

/**
 * Retrieves the stored polling interval in seconds (default 8)
 */
export async function getSyncIntervalSeconds() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.SYNC_INTERVAL_SECONDS);
    if (!raw) return 8;
    const parsed = parseInt(raw, 10);
    return [5, 8, 15, 30].includes(parsed) ? parsed : 8;
  } catch (e) {
    return 8;
  }
}

/**
 * Loads both auto-sync settings at once
 */
export async function loadSyncSettings() {
  const [autoSyncEnabled, syncIntervalSeconds] = await Promise.all([
    getAutoSyncEnabled(),
    getSyncIntervalSeconds(),
  ]);
  return {
    autoSyncEnabled,
    syncIntervalSeconds,
  };
}

/**
 * Saves whether the WireGuard VPN toggle button is shown in the header.
 */
export async function saveWireGuardEnabled(enabled) {
  const boolVal = Boolean(enabled);
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.WIREGUARD_ENABLED,
      boolVal ? 'true' : 'false'
    );
  } catch (e) {
    console.error('Failed to save wireGuardEnabled:', e);
  }
  return boolVal;
}

/**
 * Reads whether the WireGuard VPN toggle button is shown in the header (default: false for public release).
 */
export async function getWireGuardEnabled() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.WIREGUARD_ENABLED);
    if (raw === null) return false;
    return raw === 'true';
  } catch (_e) {
    return false;
  }
}

/**
 * Saves the WireGuard tunnel name exactly as configured in the WireGuard Android app.
 */
export async function saveWireGuardTunnelName(name) {
  const cleaned = String(name || '').trim();
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.WIREGUARD_TUNNEL_NAME, cleaned);
  } catch (e) {
    console.error('Failed to save wireGuardTunnelName:', e);
  }
  return cleaned;
}

/**
 * Reads the configured WireGuard tunnel name (defaults to empty string when unset).
 */
export async function getWireGuardTunnelName() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.WIREGUARD_TUNNEL_NAME);
    if (raw === null) return DEFAULT_WIREGUARD_TUNNEL;
    return raw.trim();
  } catch (_e) {
    return DEFAULT_WIREGUARD_TUNNEL;
  }
}

/**
 * Loads both WireGuard settings at once.
 */
export async function loadWireGuardSettings() {
  const [enabled, tunnelName] = await Promise.all([
    getWireGuardEnabled(),
    getWireGuardTunnelName(),
  ]);
  return { enabled, tunnelName };
}

/**
 * Saves the selected UI theme ID (any ID defined in THEME_LIST).
 */
export async function saveThemeId(themeId) {
  const valid = VALID_THEME_IDS.includes(themeId) ? themeId : DEFAULT_THEME_ID;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.THEME_ID, valid);
  } catch (e) {
    console.error('Failed to save themeId:', e);
  }
  return valid;
}

/**
 * Reads the persisted UI theme ID (defaults to 'obsidian').
 */
export async function getThemeId() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.THEME_ID);
    if (raw && VALID_THEME_IDS.includes(raw)) {
      return raw;
    }
    return DEFAULT_THEME_ID;
  } catch (_e) {
    return DEFAULT_THEME_ID;
  }
}

/**
 * Saves the selected UI language ('en' | 'de').
 */
export async function saveLanguage(language) {
  const valid = VALID_LANGUAGE_IDS.includes(language) ? language : DEFAULT_LANGUAGE;
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.LANGUAGE, valid);
  } catch (e) {
    console.error('Failed to save language:', e);
  }
  return valid;
}

/**
 * Reads the persisted UI language (defaults to 'en').
 */
export async function getLanguage() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (raw && VALID_LANGUAGE_IDS.includes(raw)) {
      return raw;
    }
    return DEFAULT_LANGUAGE;
  } catch (_e) {
    return DEFAULT_LANGUAGE;
  }
}

/**
 * Normalizes editor settings safely against defaults and allowed enum values.
 */
export function normalizeEditorSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const vis = String(input.defaultVisibility || '').toUpperCase();
  const tap = String(input.linkTapBehavior || '').toLowerCase();
  return {
    defaultVisibility: VALID_VISIBILITIES.includes(vis)
      ? vis
      : DEFAULT_EDITOR_SETTINGS.defaultVisibility,
    linkPreviewsEnabled:
      typeof input.linkPreviewsEnabled === 'boolean'
        ? input.linkPreviewsEnabled
        : DEFAULT_EDITOR_SETTINGS.linkPreviewsEnabled,
    linkTapBehavior: VALID_LINK_TAP_BEHAVIORS.includes(tap)
      ? tap
      : DEFAULT_EDITOR_SETTINGS.linkTapBehavior,
    autoListContinuation:
      typeof input.autoListContinuation === 'boolean'
        ? input.autoListContinuation
        : DEFAULT_EDITOR_SETTINGS.autoListContinuation,
  };
}

/**
 * Loads persisted editor & link behavior settings.
 */
export async function loadEditorSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.EDITOR_SETTINGS);
    if (!raw) return { ...DEFAULT_EDITOR_SETTINGS };
    return normalizeEditorSettings(JSON.parse(raw));
  } catch (_e) {
    return { ...DEFAULT_EDITOR_SETTINGS };
  }
}

/**
 * Merges and persists partial editor & link behavior settings.
 */
export async function saveEditorSettings(partial) {
  const current = await loadEditorSettings();
  const merged = normalizeEditorSettings({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.EDITOR_SETTINGS,
      JSON.stringify(merged)
    );
  } catch (e) {
    console.error('Failed to save editorSettings:', e);
  }
  return merged;
}

/**
 * Retrieves the persistent offline outbox queue from AsyncStorage (@memos_offline_queue)
 * Structure of each item: { tempId: string, content: string, visibility: string, createdAt: string }
 */
export async function getOfflineQueue() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Failed to read offline queue:', e);
    return [];
  }
}

/**
 * Saves the offline outbox queue array to AsyncStorage (@memos_offline_queue)
 */
export async function saveOfflineQueue(queue) {
  try {
    const safeQueue = Array.isArray(queue) ? queue : [];
    await AsyncStorage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(safeQueue));
    return safeQueue;
  } catch (e) {
    console.error('Failed to save offline queue:', e);
    return [];
  }
}

/**
 * Adds a memo (and optional persisted attachments) to the persistent offline outbox queue
 */
export async function enqueueOfflineMemo({
  content = '',
  visibility = 'PRIVATE',
  attachments = [],
}) {
  const queue = await getOfflineQueue();
  const newItem = {
    tempId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    content: (content || '').trim(),
    visibility: visibility || 'PRIVATE',
    attachments: Array.isArray(attachments) ? attachments : [],
    createdAt: new Date().toISOString(),
  };
  const updated = [...queue, newItem];
  await saveOfflineQueue(updated);
  return newItem;
}

/**
 * Removes a single uploaded or deleted memo by tempId from the offline outbox queue
 */
export async function removeOfflineMemo(tempId) {
  const queue = await getOfflineQueue();
  const updated = queue.filter((item) => item.tempId !== tempId);
  await saveOfflineQueue(updated);
  return updated;
}

/**
 * Maps an offline queue entry into a displayable Memo item for the feed list
 */
export function offlineItemToDisplayMemo(
  item,
  username = 'Benutzer',
  avatarUrl = ''
) {
  const createdMs = item.createdAt ? new Date(item.createdAt).getTime() : Date.now();
  const rawAttachments = Array.isArray(item.attachments) ? item.attachments : [];
  const resources = rawAttachments.map((att, idx) => ({
    id: `${item.tempId}-att-${idx}`,
    name: att.name || `Anhang ${idx + 1}`,
    filename: att.name || `Anhang ${idx + 1}`,
    type: att.mimeType || 'application/octet-stream',
    size: att.size || 0,
    url: att.uri || '',
    uri: att.uri || '',
  }));

  return {
    id: item.tempId,
    name: `memos/${item.tempId}`,
    tempId: item.tempId,
    content: item.content || '',
    visibility: item.visibility || 'PRIVATE',
    createTime: item.createdAt,
    timestamp: isNaN(createdMs) ? Date.now() : createdMs,
    creatorName: username,
    creatorAvatarUrl: avatarUrl || '',
    resources,
    rowStatus: 'NORMAL',
    isPendingSync: true,
  };
}

/**
 * Normalizes biometric App Lock settings.
 */
export function normalizeAppLockSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const parsedTimeout = Number(src.timeoutSeconds);
  return {
    enabled: Boolean(src.enabled),
    timeoutSeconds: VALID_APP_LOCK_TIMEOUTS.includes(parsedTimeout)
      ? parsedTimeout
      : DEFAULT_APP_LOCK_SETTINGS.timeoutSeconds,
  };
}

export async function loadAppLockSettings() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.APP_LOCK_SETTINGS);
    if (!raw) return { ...DEFAULT_APP_LOCK_SETTINGS };
    return normalizeAppLockSettings(JSON.parse(raw));
  } catch (_e) {
    return { ...DEFAULT_APP_LOCK_SETTINGS };
  }
}

export async function saveAppLockSettings(partial) {
  const current = await loadAppLockSettings();
  const next = normalizeAppLockSettings({
    ...current,
    ...(partial && typeof partial === 'object' ? partial : {}),
  });
  try {
    await AsyncStorage.setItem(
      STORAGE_KEYS.APP_LOCK_SETTINGS,
      JSON.stringify(next)
    );
  } catch (e) {
    console.error('Failed to save appLockSettings:', e);
  }
  return next;
}

/**
 * Derives a short human-friendly profile label from a server URL without `new URL()`.
 */
export function deriveProfileLabel(serverUrl, fallback = 'Server') {
  const raw = String(serverUrl || '').trim();
  if (!raw) return fallback;
  const hostMatch = /^https?:\/\/([^/:?#]+)/i.exec(raw);
  const host = hostMatch ? hostMatch[1] : raw.split(/[/:?#]/)[0];
  return host && host.trim() ? host.trim() : fallback;
}

async function saveServerProfilesList(profiles) {
  const safeList = Array.isArray(profiles) ? profiles : [];
  await AsyncStorage.setItem(
    STORAGE_KEYS.SERVER_PROFILES,
    JSON.stringify(safeList)
  );
  return safeList;
}

/**
 * Loads saved Multi-Server profiles, automatically migrating legacy single-server
 * credentials into an initial profile when no profiles exist yet.
 */
export async function loadServerProfiles() {
  let profiles = [];
  let activeProfileId = '';

  try {
    const [rawProfiles, rawActiveId] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEYS.SERVER_PROFILES),
      AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_PROFILE_ID),
    ]);
    if (rawProfiles) {
      const parsed = JSON.parse(rawProfiles);
      if (Array.isArray(parsed)) {
        profiles = parsed.filter((p) => p && p.id && p.serverUrl && p.accessToken);
      }
    }
    if (rawActiveId && rawActiveId.trim()) {
      activeProfileId = rawActiveId.trim();
    }
  } catch (_e) {
    profiles = [];
  }

  if (profiles.length === 0) {
    const [url, token, username, userProfile, wgTunnel] = await Promise.all([
      getServerUrl(),
      getAccessToken(),
      getUsername(),
      getUserProfile(),
      getWireGuardTunnelName(),
    ]);
    if (url && token) {
      const migrated = {
        id: 'profile-primary',
        label: deriveProfileLabel(url),
        serverUrl: normalizeServerUrl(url),
        accessToken: sanitizeToken(token),
        wireGuardTunnelName: String(wgTunnel || '').trim(),
        username: username || 'User',
        userProfile: userProfile || null,
      };
      profiles = [migrated];
      activeProfileId = migrated.id;
      await Promise.all([
        saveServerProfilesList(profiles),
        AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, activeProfileId),
      ]);
    }
  } else if (!profiles.some((p) => p.id === activeProfileId)) {
    activeProfileId = profiles[0].id;
    await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, activeProfileId);
  }

  return { profiles, activeProfileId };
}

/**
 * Adds or updates a server profile in `@memos_server_profiles`.
 */
export async function upsertServerProfile(profile) {
  const cleanUrl = normalizeServerUrl(profile?.serverUrl || '');
  const cleanToken = sanitizeToken(profile?.accessToken || '');
  if (!cleanUrl || !cleanToken) {
    throw new Error('Server URL and access token are required.');
  }

  const { profiles } = await loadServerProfiles();
  const id =
    (profile?.id && String(profile.id).trim()) ||
    `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const savedProfile = {
    id,
    label: String(profile?.label || '').trim() || deriveProfileLabel(cleanUrl),
    serverUrl: cleanUrl,
    accessToken: cleanToken,
    wireGuardTunnelName: String(profile?.wireGuardTunnelName || '').trim(),
    username: String(profile?.username || '').trim() || 'User',
    userProfile: profile?.userProfile || null,
  };

  const existingIdx = profiles.findIndex((p) => p.id === id);
  const nextProfiles =
    existingIdx >= 0
      ? profiles.map((p, idx) => (idx === existingIdx ? { ...p, ...savedProfile } : p))
      : [...profiles, savedProfile];

  await saveServerProfilesList(nextProfiles);
  return { profiles: nextProfiles, savedProfile };
}

/**
 * Activates a saved server profile and syncs its credentials into primary storage keys
 * so existing components (MemoEditor, MemoCard, offlineSync) stay seamlessly in sync.
 */
export async function setActiveServerProfile(profileId) {
  const { profiles } = await loadServerProfiles();
  const target = profiles.find((p) => p.id === profileId);
  if (!target) return null;

  await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_PROFILE_ID, target.id);
  await Promise.all([
    saveServerUrl(target.serverUrl),
    saveAccessToken(target.accessToken),
    saveUsername(target.username || target.userProfile?.displayName || 'User'),
    saveUserProfile(target.userProfile || null),
  ]);
  if (target.wireGuardTunnelName) {
    await saveWireGuardTunnelName(target.wireGuardTunnelName);
  }
  return target;
}

/**
 * Deletes a saved server profile. If the active profile is deleted, activates
 * the first remaining profile (or clears credentials when none remain).
 */
export async function deleteServerProfile(profileId) {
  const { profiles, activeProfileId } = await loadServerProfiles();
  const nextProfiles = profiles.filter((p) => p.id !== profileId);
  await saveServerProfilesList(nextProfiles);

  if (nextProfiles.length === 0) {
    await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_PROFILE_ID);
    await clearCredentials();
    return { profiles: [], activeProfileId: '', activeProfile: null };
  }

  if (activeProfileId === profileId) {
    const fallback = nextProfiles[0];
    await setActiveServerProfile(fallback.id);
    return {
      profiles: nextProfiles,
      activeProfileId: fallback.id,
      activeProfile: fallback,
    };
  }

  const activeProfile =
    nextProfiles.find((p) => p.id === activeProfileId) || nextProfiles[0];
  return {
    profiles: nextProfiles,
    activeProfileId: activeProfile.id,
    activeProfile,
  };
}



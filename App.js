import './global.css';
import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  AppState,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import { Server, Check, X } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  normalizeServerUrl,
  loadCredentials,
  getServerUrl,
  getAccessToken,
  saveServerUrl,
  saveAccessToken,
  saveUsername,
  saveUserProfile,
  clearCredentials,
  loadSyncSettings,
  saveAutoSyncEnabled,
  saveSyncIntervalSeconds,
  loadWireGuardSettings,
  saveWireGuardEnabled,
  saveWireGuardTunnelName,
  DEFAULT_WIREGUARD_TUNNEL,
  DEFAULT_EDITOR_SETTINGS,
  loadEditorSettings,
  saveEditorSettings,
  getOfflineQueue,
  removeOfflineMemo,
  offlineItemToDisplayMemo,
  sanitizeToken,
  DEFAULT_APP_LOCK_SETTINGS,
  loadAppLockSettings,
  saveAppLockSettings,
  loadServerProfiles,
  upsertServerProfile,
  setActiveServerProfile,
  deleteServerProfile,
} from './src/services/storage';
import {
  deleteMemo,
  archiveMemo,
  updateMemo,
  togglePinMemo,
  upsertMemoReaction,
  deleteMemoReaction,
  validateAuthentication,
  extractMemosFromResponse,
  normalizeMemo,
  getCreatorParentFromToken,
  fetchCurrentUser,
  fetchUsersMap,
  detectApiCapabilities,
  updateUserProfile,
} from './src/services/api';
import { shouldLockOnResume } from './src/services/appLock';
import { parseQuickCaptureUrl } from './src/utils/quickCaptureHelper';
import { renameTagInContent, removeTagInContent } from './src/utils/tagHelper';

import { flushOfflineQueue } from './src/services/offlineSync';
import {
  isNativeWireGuardAvailable,
  getWireGuardStatus,
  toggleWireGuardTunnel,
  openWireGuardApp,
  openOwnAppSettings,
} from './src/services/wireguard';
import { cleanupPersistedAttachments } from './src/utils/attachmentHelper';

import Header from './src/components/Header';
import BottomTabBar from './src/components/BottomTabBar';
import AnimatedScreenWrapper from './src/components/AnimatedScreenWrapper';
import ShareIntentListener from './src/components/ShareIntentListener';
import AppLockOverlay from './src/components/AppLockOverlay';
import CommentsModal from './src/components/CommentsModal';
import AdvancedMemoEditorModal from './src/components/AdvancedMemoEditorModal';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { I18nProvider, useI18n } from './src/i18n/I18nContext';

import HomeScreen from './src/screens/HomeScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import ResourcesScreen from './src/screens/ResourcesScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';

function computeMemosFingerprint(list) {
  if (!Array.isArray(list)) return '';
  return list
    .map((m) => {
      if (!m) return '';
      const content = typeof m.content === 'string' ? m.content : '';
      const rxLen = Array.isArray(m.reactions) ? m.reactions.length : 0;
      const resLen = Array.isArray(m.resources) ? m.resources.length : 0;
      const attLen = Array.isArray(m.attachments) ? m.attachments.length : 0;
      return [
        m.name || m.id || '',
        m.updateTime || '',
        content.length,
        content.slice(0, 24),
        content.slice(-24),
        m.pinned ? 1 : 0,
        m.rowStatus || '',
        m.isPendingSync ? 1 : 0,
        rxLen,
        m.commentCount || 0,
        resLen,
        attLen,
      ].join('|');
    })
    .join('\n');
}

export default function App() {
  return (
    <I18nProvider>
      <ThemeProvider>
        <AppContent />
      </ThemeProvider>
    </I18nProvider>
  );
}

function AppContent() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [isInitializing, setIsInitializing] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState('home');

  const [credentials, setCredentials] = useState({
    serverUrl: '',
    accessToken: '',
    username: 'User',
    userProfile: null,
  });

  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [syncIntervalSeconds, setSyncIntervalSeconds] = useState(8);
  const [editorSettings, setEditorSettings] = useState(DEFAULT_EDITOR_SETTINGS);
  const [homeSelectedTag, setHomeSelectedTag] = useState(null);
  const [settingsInitialSubScreen, setSettingsInitialSubScreen] = useState(null);

  // App Lock state
  const [appLockSettings, setAppLockSettings] = useState(DEFAULT_APP_LOCK_SETTINGS);
  const [isAppLocked, setIsAppLocked] = useState(false);

  // Multi-Server profiles state
  const [serverProfiles, setServerProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState('');
  const [showServerSwitcher, setShowServerSwitcher] = useState(false);

  // Comments Modal, Advanced Editor & Quick-Capture state
  const [commentsMemo, setCommentsMemo] = useState(null);
  const [advancedEditorMemo, setAdvancedEditorMemo] = useState(null);
  const [quickCaptureSignal, setQuickCaptureSignal] = useState(null);

  // WireGuard VPN quick toggle state (opt-in default false for public release)
  const [wireGuardEnabled, setWireGuardEnabled] = useState(false);
  const [wireGuardTunnelName, setWireGuardTunnelName] = useState(
    DEFAULT_WIREGUARD_TUNNEL
  );
  const [vpnActive, setVpnActive] = useState(false);
  const [vpnToggling, setVpnToggling] = useState(false);
  const vpnAvailable = isNativeWireGuardAvailable();

  const [memos, setMemos] = useState([]);
  const [serverVersion, setServerVersion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Discreet Offline & Outbox State
  const [isOffline, setIsOffline] = useState(false);
  const [justSynced, setJustSynced] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [sharedDraft, setSharedDraft] = useState(null);

  // Refs for lock-free, always-unlocked sync & timer stability
  const isSyncingRef = useRef(false);
  const lastMemosFingerprintRef = useRef('');
  const wasOfflineRef = useRef(false);
  const syncedTimeoutRef = useRef(null);
  const credentialsRef = useRef(credentials);
  const usersMapRef = useRef({});
  const appStateRef = useRef(AppState.currentState);
  const backgroundedAtRef = useRef(0);
  const appLockSettingsRef = useRef(appLockSettings);

  useEffect(() => {
    appLockSettingsRef.current = appLockSettings;
  }, [appLockSettings]);

  useEffect(() => {
    credentialsRef.current = credentials;
  }, [credentials]);

  const handleReceiveShare = useCallback((draft) => {
    if (!draft) return;
    setSharedDraft({
      ...draft,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    });
    setActiveTab('home');
  }, []);

  const handleConsumeIncomingDraft = useCallback(() => {
    setSharedDraft(null);
  }, []);

  const currentUserKeys = useMemo(
    () =>
      [
        credentials.userProfile?.name,
        credentials.userProfile?.id,
        credentials.userProfile?.username,
      ].filter(Boolean),
    [
      credentials.userProfile?.name,
      credentials.userProfile?.id,
      credentials.userProfile?.username,
    ]
  );

  const handleOpenSettings = useCallback(() => {
    setActiveTab('settings');
  }, []);

  const handleConsumeQuickCapture = useCallback(() => {
    setQuickCaptureSignal(null);
  }, []);

  const handleOpenAdvancedEditor = useCallback((memo) => {
    if (memo && !memo.isPendingSync) {
      setAdvancedEditorMemo(memo);
    }
  }, []);

  const handleQueueOfflineMemo = useCallback(async (queuedItem) => {
    const queue = await getOfflineQueue();
    setPendingCount(queue.length);
    wasOfflineRef.current = true;
    setIsOffline(true);

    if (!queuedItem) return;
    const creds = credentialsRef.current;
    const displayName =
      creds.userProfile?.displayName ||
      creds.userProfile?.nickname ||
      creds.userProfile?.username ||
      creds.username ||
      'User';
    const avatarUrl = creds.userProfile?.avatarUrl || '';
    const displayMemo = offlineItemToDisplayMemo(queuedItem, displayName, avatarUrl);

    lastMemosFingerprintRef.current = '';
    setMemos((prev) => {
      const filtered = prev.filter(
        (m) => m.tempId !== queuedItem.tempId && m.id !== queuedItem.tempId
      );
      return [displayMemo, ...filtered];
    });
  }, []);

  const registerUserInMap = useCallback((user) => {
    if (!user) return;
    if (user.name) usersMapRef.current[user.name] = user;
    if (user.id) {
      usersMapRef.current[`users/${user.id}`] = user;
      usersMapRef.current[String(user.id)] = user;
    }
  }, []);

  const triggerJustSynced = useCallback(() => {
    setJustSynced(true);
    if (syncedTimeoutRef.current) {
      clearTimeout(syncedTimeoutRef.current);
    }
    syncedTimeoutRef.current = setTimeout(() => {
      setJustSynced(false);
    }, 2500);
  }, []);

  // Central Sync Function (Always reads fresh token & URL from AsyncStorage to prevent stale closures)
  const performSync = useCallback(
    async ({ isManual = false } = {}) => {
      if (isSyncingRef.current) {
        console.log('[Sync] Übersprungen: Vorheriger Sync läuft noch.');
        return;
      }

      isSyncingRef.current = true;
      if (isManual) {
        setIsRefreshing(true);
        setIsLoading(true);
      }

      try {
        // IMMER frisch aus AsyncStorage holen, um veraltete State-Closures zu verhindern
        const storedToken =
          (await AsyncStorage.getItem('@memos_access_token')) ||
          (await AsyncStorage.getItem('memos_access_token'));
        const storedUrl =
          (await AsyncStorage.getItem('@memos_server_url')) ||
          (await AsyncStorage.getItem('memos_server_url'));

        if (!storedToken || !storedUrl) {
          console.warn(
            '[Sync] Abgebrochen: Token oder ServerUrl nicht im Speicher gefunden.'
          );
          return;
        }

        const cleanBaseUrl = normalizeServerUrl(storedUrl)
          .trim()
          .replace(/\/+$/, '');
        const cleanToken = sanitizeToken(storedToken);

        if (!cleanBaseUrl || !cleanToken) {
          console.warn(
            '[Sync] Abgebrochen: Bereinigter Token oder ServerUrl ist leer.'
          );
          return;
        }

        // API-Version erkennen (/api für Memos 26.x+, /api/v1 für Legacy 0.24.x)
        const caps = await detectApiCapabilities(cleanBaseUrl, { force: isManual });
        if (caps.version) {
          setServerVersion(caps.version);
        }
        const apiPrefix = caps.apiPrefix || '/api/v1';

        // Memos v0.24 erfordert zwingend parent=users/<sub_id> beim GET /api/v1/memos,
        // um eigene PRIVATE Notizen zurückzuliefern; ab Memos 26.x (/api/memos) entfällt parent.
        const creatorParent = getCreatorParentFromToken(cleanToken);
        const listEndpoint =
          apiPrefix === '/api/v1' && creatorParent
            ? `${cleanBaseUrl}${apiPrefix}/memos?pageSize=50&parent=${encodeURIComponent(creatorParent)}`
            : `${cleanBaseUrl}${apiPrefix}/memos?pageSize=50`;

        if (isManual) {
          console.log(
            '[Sync] Rufe Memos ab:',
            apiPrefix,
            '| Version:',
            caps.version || 'unbekannt',
            '| Parent:',
            creatorParent || 'none'
          );
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        let response;
        try {
          response = await fetch(listEndpoint, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              Authorization: `Bearer ${cleanToken}`,
            },
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }

        if (!response.ok) {
          console.error('[Sync] Serverfehler Status:', response.status);
          wasOfflineRef.current = true;
          setIsOffline(true);
          const offlineQueue = await getOfflineQueue();
          setPendingCount(offlineQueue.length);
          if (offlineQueue.length > 0) {
            const creds = credentialsRef.current;
            const dName =
              creds.userProfile?.displayName ||
              creds.userProfile?.nickname ||
              creds.userProfile?.username ||
              creds.username ||
              'User';
            const aUrl = creds.userProfile?.avatarUrl || '';
            const pendingDisplay = [...offlineQueue]
              .reverse()
              .map((item) => offlineItemToDisplayMemo(item, dName, aUrl));
            setMemos((prev) => {
              const nonPending = prev.filter((m) => !m.isPendingSync);
              return [...pendingDisplay, ...nonPending];
            });
          }
          return;
        }

        const data = await response.json();
        const serverMemos = Array.isArray(data)
          ? data
          : data.memos || extractMemosFromResponse(data) || [];

        if (isManual) {
          console.log(`[Sync] Vom Server empfangen: ${serverMemos.length} Memos`);
        }

        // Profil & Benutzerliste bei Bedarf aktualisieren (Avatar, echter Name)
        let activeProfile = credentialsRef.current.userProfile;
        const needsProfileRefresh =
          isManual || !activeProfile?.avatarUrl || !activeProfile?.username;
        const needsUsersMapRefresh =
          isManual || Object.keys(usersMapRef.current).length <= 1;

        const [fetchedProfile, fetchedUsersMap] = await Promise.all([
          needsProfileRefresh
            ? fetchCurrentUser({
                serverUrl: cleanBaseUrl,
                accessToken: cleanToken,
              })
            : Promise.resolve(null),
          needsUsersMapRefresh
            ? fetchUsersMap({
                serverUrl: cleanBaseUrl,
                accessToken: cleanToken,
              })
            : Promise.resolve(null),
        ]);

        if (fetchedProfile) {
          activeProfile = fetchedProfile;
          registerUserInMap(fetchedProfile);
          await saveUserProfile(fetchedProfile);
          await saveUsername(fetchedProfile.displayName);

          const updatedCreds = {
            ...credentialsRef.current,
            serverUrl: cleanBaseUrl,
            accessToken: cleanToken,
            username: fetchedProfile.displayName,
            userProfile: fetchedProfile,
          };
          credentialsRef.current = updatedCreds;
          setCredentials(updatedCreds);
        } else if (activeProfile) {
          registerUserInMap(activeProfile);
        }

        if (fetchedUsersMap && Object.keys(fetchedUsersMap).length > 0) {
          usersMapRef.current = {
            ...usersMapRef.current,
            ...fetchedUsersMap,
          };
        }

        // Ausstehende Offline-Outbox-Memos in FIFO-Reihenfolge hochladen
        const preSyncQueue = await getOfflineQueue();
        let flushedResult = {
          uploadedMemos: [],
          uploadedCount: 0,
          remainingQueue: preSyncQueue,
          authError: false,
        };
        if (preSyncQueue.length > 0) {
          flushedResult = await flushOfflineQueue({
            baseUrl: cleanBaseUrl,
            token: cleanToken,
            apiPrefix,
          });
        }
        setPendingCount(flushedResult.remainingQueue.length);

        // Nur aktualisieren, wenn ein gültiges Array vorliegt
        if (Array.isArray(serverMemos)) {
          const currentUserKey = activeProfile?.id ? `users/${activeProfile.id}` : '';
          const seenKeys = new Set();
          const mergedRaw = [
            ...flushedResult.uploadedMemos,
            ...serverMemos,
          ].filter((m) => {
            if (!m) return false;
            const key = m.name || m.id;
            if (!key) return true;
            if (seenKeys.has(key)) return false;
            seenKeys.add(key);
            return true;
          });

          const normalizedMemos = mergedRaw.map((m, idx) => {
            const base = {
              ...m,
              ...(normalizeMemo(m, idx, cleanBaseUrl) || {}),
            };
            const creatorKey = base.creator || '';
            const creatorProfile =
              usersMapRef.current[creatorKey] ||
              (creatorKey &&
              (creatorKey === creatorParent || creatorKey === currentUserKey)
                ? activeProfile
                : null);

            if (creatorProfile) {
              if (!base.creatorName) {
                base.creatorName = creatorProfile.displayName || creatorProfile.username || '';
              }
              if (!base.creatorAvatarUrl && creatorProfile.avatarUrl) {
                base.creatorAvatarUrl = creatorProfile.avatarUrl;
              }
            }
            return base;
          });

          const pendingDisplayName =
            activeProfile?.displayName ||
            activeProfile?.nickname ||
            activeProfile?.username ||
            credentialsRef.current.username ||
            'User';
          const pendingAvatarUrl = activeProfile?.avatarUrl || '';
          const pendingDisplayMemos = [...flushedResult.remainingQueue]
            .reverse()
            .map((item) =>
              offlineItemToDisplayMemo(item, pendingDisplayName, pendingAvatarUrl)
            );

          const nextList = [...pendingDisplayMemos, ...normalizedMemos];
          const nextFingerprint = computeMemosFingerprint(nextList);
          if (isManual || nextFingerprint !== lastMemosFingerprintRef.current) {
            lastMemosFingerprintRef.current = nextFingerprint;
            setMemos(nextList);
          }
        }

        setError(null);
        if (wasOfflineRef.current || flushedResult.uploadedCount > 0) {
          wasOfflineRef.current = false;
          setIsOffline(false);
          triggerJustSynced();
        } else {
          setIsOffline(false);
        }
      } catch (err) {
        console.error('[Sync] Unerwarteter Fehler im Fetch:', err);
        wasOfflineRef.current = true;
        setIsOffline(true);
        const offlineQueue = await getOfflineQueue();
        setPendingCount(offlineQueue.length);
        if (offlineQueue.length > 0) {
          const creds = credentialsRef.current;
          const dName =
            creds.userProfile?.displayName ||
            creds.userProfile?.nickname ||
            creds.userProfile?.username ||
            creds.username ||
            'User';
          const aUrl = creds.userProfile?.avatarUrl || '';
          const pendingDisplay = [...offlineQueue]
            .reverse()
            .map((item) => offlineItemToDisplayMemo(item, dName, aUrl));
          setMemos((prev) => {
            const nonPending = prev.filter((m) => !m.isPendingSync);
            return [...pendingDisplay, ...nonPending];
          });
        }
      } finally {
        isSyncingRef.current = false;
        setIsRefreshing(false);
        setIsLoading(false);
      }
    },
    [triggerJustSynced, registerUserInMap]
  );

  // Keep latest performSync in a ref so the interval timer never gets recreated on state renders
  const performSyncRef = useRef(performSync);
  useEffect(() => {
    performSyncRef.current = performSync;
  }, [performSync]);

  const refreshVpnStatus = useCallback(async () => {
    const status = await getWireGuardStatus();
    setVpnActive(Boolean(status.vpnActive));
    return status;
  }, []);

  // 1. App Startup: Load credentials, sync settings, WireGuard settings, offline queue & validate token
  useEffect(() => {
    async function init() {
      try {
        const [stored, syncPrefs, wgPrefs, editorPrefs, lockPrefs, profileData, initialQueue] = await Promise.all([
          loadCredentials(),
          loadSyncSettings(),
          loadWireGuardSettings(),
          loadEditorSettings(),
          loadAppLockSettings(),
          loadServerProfiles(),
          getOfflineQueue(),
        ]);

        setAutoSyncEnabled(syncPrefs.autoSyncEnabled);
        setSyncIntervalSeconds(syncPrefs.syncIntervalSeconds);
        setWireGuardEnabled(wgPrefs.enabled);
        setWireGuardTunnelName(wgPrefs.tunnelName);
        setEditorSettings(editorPrefs);
        setAppLockSettings(lockPrefs);
        appLockSettingsRef.current = lockPrefs;
        setServerProfiles(profileData.profiles);
        setActiveProfileId(profileData.activeProfileId);
        setPendingCount(initialQueue.length);

        const initialVpn = await getWireGuardStatus();
        setVpnActive(Boolean(initialVpn.vpnActive));

        if (stored.serverUrl && stored.accessToken) {
          if (lockPrefs.enabled) {
            setIsAppLocked(true);
          }
          const authResult = await validateAuthentication({
            serverUrl: stored.serverUrl,
            accessToken: stored.accessToken,
          });

          if (authResult.ok) {
            const user = authResult.user;
            if (authResult.serverVersion) {
              setServerVersion(authResult.serverVersion);
            }
            registerUserInMap(user);
            await saveUserProfile(user);
            await saveUsername(user.displayName);

            const nextCreds = {
              serverUrl: stored.serverUrl,
              accessToken: stored.accessToken,
              username: user.displayName,
              userProfile: user,
            };
            credentialsRef.current = nextCreds;
            setCredentials(nextCreds);
            setIsOffline(false);
            wasOfflineRef.current = false;
            setIsAuthenticated(true);
          } else if (authResult.status === 401 || authResult.status === 403) {
            console.warn('Stored credentials failed validation:', authResult.error);
            credentialsRef.current = stored;
            setCredentials(stored);
            setIsAuthenticated(false);
          } else {
            // Server unreachable at startup -> start in offline mode with stored credentials
            credentialsRef.current = stored;
            setCredentials(stored);
            setIsOffline(true);
            wasOfflineRef.current = true;
            setIsAuthenticated(true);

            if (initialQueue.length > 0) {
              const displayQueue = [...initialQueue]
                .reverse()
                .map((item) => offlineItemToDisplayMemo(item, stored.username));
              setMemos(displayQueue);
            }
          }
        } else {
          setIsAuthenticated(false);
        }
      } catch (err) {
        console.error('Initialization error:', err);
        setIsAuthenticated(false);
      } finally {
        setIsInitializing(false);
      }
    }
    init();

    return () => {
      if (syncedTimeoutRef.current) {
        clearTimeout(syncedTimeoutRef.current);
      }
    };
  }, [registerUserInMap]);

  // Trigger initial sync once authenticated
  useEffect(() => {
    if (isAuthenticated && credentials.serverUrl && credentials.accessToken) {
      performSyncRef.current({ isManual: true });
    }
  }, [isAuthenticated, credentials.serverUrl, credentials.accessToken]);

  // 2. Stable Reactive Background Auto-Polling Timer
  useEffect(() => {
    if (!isAuthenticated || !autoSyncEnabled) {
      return undefined;
    }

    const intervalMs = Math.max(5, Number(syncIntervalSeconds) || 8) * 1000;
    console.log(`[Sync] Auto-Sync aktiv (Intervall: ${intervalMs / 1000}s)`);

    const timerId = setInterval(() => {
      performSyncRef.current({ isManual: false });
    }, intervalMs);

    return () => {
      clearInterval(timerId);
    };
  }, [isAuthenticated, autoSyncEnabled, syncIntervalSeconds]);

  // 2b. Sync immediately when app returns to foreground & enforce biometric App Lock timeout
  useEffect(() => {
    if (!isAuthenticated) return undefined;

    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background' && prevState === 'active') {
        backgroundedAtRef.current = Date.now();
      }

      if (
        (prevState === 'background' || prevState === 'inactive') &&
        nextState === 'active'
      ) {
        const lockPrefs = appLockSettingsRef.current;
        if (
          shouldLockOnResume({
            enabled: lockPrefs?.enabled,
            timeoutSeconds: lockPrefs?.timeoutSeconds,
            backgroundedAt: backgroundedAtRef.current,
          })
        ) {
          setIsAppLocked(true);
        }
        backgroundedAtRef.current = 0;
        refreshVpnStatus();
        performSyncRef.current({ isManual: false });
      }
    });

    return () => {
      subscription.remove();
    };
  }, [isAuthenticated, refreshVpnStatus]);

  // 2c. Quick-Capture Deep Link Listener (Android launcher shortcuts & Quick Settings tile)
  useEffect(() => {
    const handleDeepLink = (url) => {
      const parsed = parseQuickCaptureUrl(url);
      if (!parsed) return;
      setActiveTab('home');
      setQuickCaptureSignal({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        mode: parsed.mode,
      });
    };

    Linking.getInitialURL()
      .then((initialUrl) => {
        if (initialUrl) handleDeepLink(initialUrl);
      })
      .catch(() => {});

    const sub = Linking.addEventListener('url', ({ url }) => {
      handleDeepLink(url);
    });

    return () => {
      sub?.remove?.();
    };
  }, []);

  const handleChangeWireGuardEnabled = useCallback(async (enabled) => {
    const saved = await saveWireGuardEnabled(enabled);
    setWireGuardEnabled(saved);
  }, []);

  const handleChangeWireGuardTunnelName = useCallback(async (name) => {
    const saved = await saveWireGuardTunnelName(name);
    setWireGuardTunnelName(saved);
  }, []);

  const handleOpenWireGuardApp = useCallback(async () => {
    const opened = await openWireGuardApp();
    if (!opened) {
      Alert.alert(
        'WireGuard not found',
        'Could not open the official WireGuard app (com.wireguard.android).'
      );
    }
  }, []);

  const handleToggleVpn = useCallback(async () => {
    if (vpnToggling) return;
    const targetUp = !vpnActive;
    setVpnToggling(true);

    try {
      const result = await toggleWireGuardTunnel({
        tunnelName: wireGuardTunnelName,
        targetUp,
      });

      if (!result?.ok) {
        switch (result?.reason) {
          case 'EXPO_GO_UNSUPPORTED':
            Alert.alert(
              'Available in release APK',
              'Expo Go cannot send WireGuard control broadcasts on Android. Install the compiled APK to toggle your tunnel directly.'
            );
            break;
          case 'MISSING_TUNNEL_NAME':
            Alert.alert(
              'Tunnel name missing',
              'Please enter your exact WireGuard tunnel name in App Settings.',
              [
                { text: t('common.cancel'), style: 'cancel' },
                { text: t('common.settings'), onPress: () => setActiveTab('settings') },
              ]
            );
            break;
          case 'WIREGUARD_NOT_INSTALLED':
            Alert.alert(
              'WireGuard not installed',
              'Please install the official WireGuard app (com.wireguard.android) from F-Droid or Play Store.'
            );
            break;
          case 'PERMISSION_REQUIRED':
            Alert.alert(
              'WireGuard permission required',
              'One-time setup:\n1. In WireGuard → Settings → Advanced, enable "Allow remote control apps".\n2. In Android App Info for StackedMemos, allow the tunnel control permission.',
              [
                { text: t('appSettings.wgOpenApp'), onPress: () => openWireGuardApp() },
                { text: 'App Info', onPress: () => openOwnAppSettings() },
                { text: t('common.ok'), style: 'cancel' },
              ]
            );
            break;
          default:
            Alert.alert(
              'WireGuard error',
              result?.message || 'Could not toggle the tunnel.'
            );
            break;
        }
        return;
      }

      // Poll up to 6 times (3s total) until Android reports the updated VPN state
      let latestActive = targetUp;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        const status = await getWireGuardStatus();
        latestActive = Boolean(status.vpnActive);
        if (latestActive === targetUp) break;
      }
      setVpnActive(latestActive);

      if (targetUp && latestActive) {
        performSyncRef.current({ isManual: true });
      }
    } finally {
      setVpnToggling(false);
    }
  }, [vpnToggling, vpnActive, wireGuardTunnelName]);

  const handleChangeAutoSync = useCallback(async (enabled) => {
    const saved = await saveAutoSyncEnabled(enabled);
    setAutoSyncEnabled(saved);
  }, []);

  const handleChangeSyncInterval = useCallback(async (seconds) => {
    const saved = await saveSyncIntervalSeconds(seconds);
    setSyncIntervalSeconds(saved);
  }, []);

  const handleChangeEditorSettings = useCallback(async (partial) => {
    const saved = await saveEditorSettings(partial);
    setEditorSettings(saved);
  }, []);

  const handleSelectTagFromSettings = useCallback((tag) => {
    setHomeSelectedTag(tag);
    setActiveTab('home');
  }, []);

  const handleEditProfileFromProfileTab = useCallback(() => {
    setSettingsInitialSubScreen('account');
    setActiveTab('settings');
  }, []);

  const handleUpdateProfile = useCallback(
    async ({ displayName, description, email }) => {
      const creds = credentialsRef.current;
      const userId = creds.userProfile?.id || creds.userProfile?.name || '';
      try {
        const updatedProfile = await updateUserProfile({
          serverUrl: creds.serverUrl,
          accessToken: creds.accessToken,
          userId,
          displayName,
          description,
          email,
        });
        const mergedProfile = {
          ...(creds.userProfile || {}),
          ...(updatedProfile || {}),
          displayName: updatedProfile?.displayName || displayName,
          description: updatedProfile?.description ?? description,
          email: updatedProfile?.email ?? email,
        };
        await saveUserProfile(mergedProfile);
        await saveUsername(mergedProfile.displayName);
        registerUserInMap(mergedProfile);

        const nextCreds = {
          ...creds,
          username: mergedProfile.displayName,
          userProfile: mergedProfile,
        };
        credentialsRef.current = nextCreds;
        setCredentials(nextCreds);
        return true;
      } catch (err) {
        Alert.alert(
          t('common.error'),
          err?.message || 'Could not update profile.'
        );
        return false;
      }
    },
    [registerUserInMap]
  );

  const handleBulkTagTransform = useCallback(
    async (transformFn) => {
      const targets = memos.filter((m) => {
        if (!m || m.isPendingSync) return false;
        const next = transformFn(m.content || '');
        return next !== (m.content || '');
      });
      if (targets.length === 0) return 0;

      let updatedCount = 0;
      for (const memo of targets) {
        const nextContent = transformFn(memo.content || '');
        const ok = await handleUpdateMemo(memo, nextContent);
        if (ok) updatedCount += 1;
      }
      return updatedCount;
    },
    [memos, handleUpdateMemo]
  );

  const handleRenameTag = useCallback(
    async (oldTag, newTag) =>
      handleBulkTagTransform((content) =>
        renameTagInContent(content, oldTag, newTag)
      ),
    [handleBulkTagTransform]
  );

  const handleDeleteTag = useCallback(
    async (tag) =>
      handleBulkTagTransform((content) => removeTagInContent(content, tag)),
    [handleBulkTagTransform]
  );

  const handleRefresh = useCallback(async () => {
    await performSync({ isManual: true });
  }, [performSync]);

  // 3. Create Memo (Direct POST /api/v1/memos with explicit error reporting)
  const handleCreateMemo = useCallback(async (contentOrMemo, visibility = 'PRIVATE') => {
    // If MemoEditor already performed the POST and passed the created server memo object:
    if (contentOrMemo && typeof contentOrMemo === 'object') {
      lastMemosFingerprintRef.current = '';
      setMemos((prev) => {
        const filtered = prev.filter(
          (m) =>
            (m.name || m.id) !== (contentOrMemo.name || contentOrMemo.id)
        );
        return [contentOrMemo, ...filtered];
      });
      setIsOffline(false);
      wasOfflineRef.current = false;
      setError(null);
      return true;
    }

    const text = String(contentOrMemo || '').trim();
    if (!text) return false;

    const rawUrl =
      credentialsRef.current.serverUrl || (await getServerUrl()) || '';
    const rawToken =
      credentialsRef.current.accessToken || (await getAccessToken()) || '';
    const baseUrl = normalizeServerUrl(rawUrl);
    const token = sanitizeToken(rawToken);

    if (!baseUrl || !token) {
      Alert.alert(
        t('editor.saveErrorTitle'),
        'Credentials (server URL or token) are missing.'
      );
      return false;
    }

    const payload = {
      content: text,
      visibility: visibility || 'PRIVATE',
    };

    setIsLoading(true);
    try {
      const caps = await detectApiCapabilities(baseUrl);
      const memosEndpoint = `${baseUrl}${caps.apiPrefix || '/api/v1'}/memos`;
      const response = await fetch(memosEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        const errText = await response.text().catch(() => '');
        console.error('[CreateMemo] 401 Authentifizierungsfehler:', errText);
        Alert.alert(
          t('editor.authErrorTitle'),
          'Invalid or expired access token. Please check or renew it in Settings.'
        );
        return false;
      }

      if (response.status !== 200 && response.status !== 201) {
        const errText = await response.text();
        console.error(
          '[CreateMemo] Fehler-Antwort vom Server:',
          response.status,
          errText
        );
        Alert.alert(t('editor.saveErrorTitle'), `Status ${response.status}: ${errText}`);
        return false;
      }

      const createdMemo = await response.json();
      console.log('[CreateMemo] Server-Antwort (Erfolg):', createdMemo);

      const rawServerMemo =
        createdMemo?.memo ||
        createdMemo?.data?.memo ||
        createdMemo?.data ||
        createdMemo;
      const normalized = normalizeMemo(rawServerMemo, 0, baseUrl);
      const memoToInsert = {
        ...rawServerMemo,
        ...(normalized || {}),
      };

      lastMemosFingerprintRef.current = '';
      setMemos((prev) => {
        const filtered = prev.filter(
          (m) =>
            (m.name || m.id) !== (memoToInsert.name || memoToInsert.id)
        );
        return [memoToInsert, ...filtered];
      });

      if (wasOfflineRef.current) {
        wasOfflineRef.current = false;
        setIsOffline(false);
        triggerJustSynced();
      } else {
        setIsOffline(false);
      }

      setError(null);
      return true;
    } catch (err) {
      console.error('[CreateMemo] Netzwerk-/Request-Fehler:', err);
      Alert.alert(
        t('editor.saveErrorTitle'),
        `Request failed: ${err?.message || String(err)}`
      );
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [t, triggerJustSynced]);

  // 4. Delete Memo (Handles both local offline queue items and remote server memos)
  const handleDeleteMemo = useCallback(async (memo) => {
    if (memo.isPendingSync || memo.tempId) {
      const queueBefore = await getOfflineQueue();
      const targetItem = queueBefore.find(
        (item) => item.tempId === (memo.tempId || memo.id)
      );
      if (targetItem && Array.isArray(targetItem.attachments)) {
        await cleanupPersistedAttachments(targetItem.attachments);
      }
      const updatedQueue = await removeOfflineMemo(memo.tempId || memo.id);
      setPendingCount(updatedQueue.length);
      lastMemosFingerprintRef.current = '';
      setMemos((prev) =>
        prev.filter((m) => m.id !== memo.id && m.tempId !== memo.tempId)
      );
      return;
    }

    try {
      await deleteMemo({
        serverUrl: credentialsRef.current.serverUrl,
        accessToken: credentialsRef.current.accessToken,
        memoName: memo.name || memo.id,
      });
      lastMemosFingerprintRef.current = '';
      setMemos((prev) => prev.filter((m) => m.id !== memo.id));
    } catch (err) {
      wasOfflineRef.current = true;
      setIsOffline(true);
    }
  }, []);

  // 5. Archive Memo
  const handleArchiveMemo = useCallback(async (memo) => {
    if (memo.isPendingSync) return;
    try {
      await archiveMemo({
        serverUrl: credentialsRef.current.serverUrl,
        accessToken: credentialsRef.current.accessToken,
        memoName: memo.name || memo.id,
      });
      lastMemosFingerprintRef.current = '';
      setMemos((prev) =>
        prev.map((m) => (m.id === memo.id ? { ...m, rowStatus: 'ARCHIVED' } : m))
      );
    } catch (err) {
      wasOfflineRef.current = true;
      setIsOffline(true);
    }
  }, []);

  // 5b. Update Memo (inline edit save via Dual-API PATCH)
  const handleUpdateMemo = useCallback(
    async (memo, nextContent) => {
      if (!memo || memo.isPendingSync) return false;
      try {
        const updated = await updateMemo({
          serverUrl: credentialsRef.current.serverUrl,
          accessToken: credentialsRef.current.accessToken,
          memoName: memo.name || memo.id,
          content: nextContent,
        });
        lastMemosFingerprintRef.current = '';
        setMemos((prev) =>
          prev.map((m) => {
            if ((m.name || m.id) !== (memo.name || memo.id)) return m;
            return {
              ...m,
              ...(updated || {}),
              content: updated?.content ?? String(nextContent),
              updateTime: updated?.updateTime || new Date().toISOString(),
              creatorName: updated?.creatorName || m.creatorName,
              creatorAvatarUrl: updated?.creatorAvatarUrl || m.creatorAvatarUrl,
              resources:
                updated?.resources && updated.resources.length > 0
                  ? updated.resources
                  : m.resources,
              attachments:
                updated?.attachments && updated.attachments.length > 0
                  ? updated.attachments
                  : m.attachments,
              pinned: updated?.pinned ?? m.pinned,
              reactions:
                Array.isArray(updated?.reactions) && updated.reactions.length > 0
                  ? updated.reactions
                  : m.reactions,
              commentCount:
                typeof updated?.commentCount === 'number' && updated.commentCount > 0
                  ? updated.commentCount
                  : m.commentCount,
            };
          })
        );
        triggerJustSynced();
        return true;
      } catch (err) {
        Alert.alert(
          t('editor.saveErrorTitle'),
          err?.message || 'Could not update memo.'
        );
        return false;
      }
    },
    [triggerJustSynced]
  );

  // 5c. Pin / Unpin Memo
  const handleTogglePinMemo = useCallback(async (memo) => {
    if (!memo || memo.isPendingSync) return;
    const nextPinned = !memo.pinned;
    const targetKey = memo.name || memo.id;

    lastMemosFingerprintRef.current = '';
    setMemos((prev) =>
      prev.map((m) =>
        (m.name || m.id) === targetKey ? { ...m, pinned: nextPinned } : m
      )
    );

    try {
      await togglePinMemo({
        serverUrl: credentialsRef.current.serverUrl,
        accessToken: credentialsRef.current.accessToken,
        memoName: targetKey,
        pinned: nextPinned,
      });
    } catch (err) {
      lastMemosFingerprintRef.current = '';
      setMemos((prev) =>
        prev.map((m) =>
          (m.name || m.id) === targetKey ? { ...m, pinned: !nextPinned } : m
        )
      );
      Alert.alert(t('common.error'), err?.message || 'Could not update pin state.');
    }
  }, [t]);

  // 5d. Toggle Emoji Reaction on a Memo
  const handleToggleReaction = useCallback(async (memo, emoji, existingMyReaction) => {
    if (!memo || memo.isPendingSync || !emoji) return;
    const targetKey = memo.name || memo.id;
    const creds = credentialsRef.current;
    const myCreator =
      creds.userProfile?.name ||
      (creds.userProfile?.id ? `users/${creds.userProfile.id}` : '') ||
      creds.userProfile?.username ||
      '';

    try {
      if (existingMyReaction) {
        await deleteMemoReaction({
          serverUrl: creds.serverUrl,
          accessToken: creds.accessToken,
          memoName: targetKey,
          reactionId: existingMyReaction.id,
          reactionName: existingMyReaction.name,
        });
        lastMemosFingerprintRef.current = '';
        setMemos((prev) =>
          prev.map((m) => {
            if ((m.name || m.id) !== targetKey) return m;
            return {
              ...m,
              reactions: (Array.isArray(m.reactions) ? m.reactions : []).filter(
                (r) =>
                  r !== existingMyReaction &&
                  !(r?.id && existingMyReaction.id && String(r.id) === String(existingMyReaction.id)) &&
                  !(r?.name && existingMyReaction.name && r.name === existingMyReaction.name)
              ),
            };
          })
        );
      } else {
        const created = await upsertMemoReaction({
          serverUrl: creds.serverUrl,
          accessToken: creds.accessToken,
          memoName: targetKey,
          reactionType: emoji,
        });
        const reactionObj = {
          ...created,
          creator: created.creator || myCreator,
          reactionType: created.reactionType || emoji,
        };
        lastMemosFingerprintRef.current = '';
        setMemos((prev) =>
          prev.map((m) => {
            if ((m.name || m.id) !== targetKey) return m;
            return {
              ...m,
              reactions: [...(Array.isArray(m.reactions) ? m.reactions : []), reactionObj],
            };
          })
        );
      }
    } catch (err) {
      Alert.alert(t('common.error'), err?.message || 'Could not update reaction.');
    }
  }, [t]);

  // 5e. Comments Modal handlers
  const handleOpenComments = useCallback((memo) => {
    if (!memo || memo.isPendingSync) return;
    setCommentsMemo(memo);
  }, []);

  const handleCommentCreated = useCallback((memo) => {
    if (!memo) return;
    const targetKey = memo.name || memo.id;
    lastMemosFingerprintRef.current = '';
    setMemos((prev) =>
      prev.map((m) =>
        (m.name || m.id) === targetKey
          ? { ...m, commentCount: Number(m.commentCount || 0) + 1 }
          : m
      )
    );
  }, []);

  // 5f. App Lock settings handler
  const handleChangeAppLockSettings = useCallback(async (partial) => {
    const saved = await saveAppLockSettings(partial);
    setAppLockSettings(saved);
    appLockSettingsRef.current = saved;
    if (!saved.enabled) {
      setIsAppLocked(false);
    }
  }, []);

  // 5g. Multi-Server profile handlers
  const handleSwitchServerProfile = useCallback(async (profileId) => {
    const target = await setActiveServerProfile(profileId);
    if (!target) return;
    setActiveProfileId(target.id);
    setShowServerSwitcher(false);
    usersMapRef.current = {};
    if (target.userProfile) registerUserInMap(target.userProfile);
    if (target.wireGuardTunnelName) {
      setWireGuardTunnelName(target.wireGuardTunnelName);
    }
    const nextCreds = {
      serverUrl: target.serverUrl,
      accessToken: target.accessToken,
      username: target.username || target.userProfile?.displayName || 'User',
      userProfile: target.userProfile || null,
    };
    credentialsRef.current = nextCreds;
    setCredentials(nextCreds);
    lastMemosFingerprintRef.current = '';
    setMemos([]);
    setServerVersion('');
    setError(null);
  }, [registerUserInMap]);

  const handleAddServerProfile = useCallback(async (profile) => {
    const { profiles, savedProfile } = await upsertServerProfile(profile);
    setServerProfiles(profiles);
    await handleSwitchServerProfile(savedProfile.id);
  }, [handleSwitchServerProfile]);

  const handleDeleteServerProfile = useCallback(async (profileId) => {
    const { profiles, activeProfileId: nextId, activeProfile } =
      await deleteServerProfile(profileId);
    setServerProfiles(profiles);
    setActiveProfileId(nextId);
    if (!activeProfile) {
      setMemos([]);
      setIsAuthenticated(false);
      return;
    }
    if (credentialsRef.current.serverUrl !== activeProfile.serverUrl) {
      await handleSwitchServerProfile(activeProfile.id);
    }
  }, [handleSwitchServerProfile]);

  // 6. Onboarding Success Handler
  const handleConnectSuccess = async ({ serverUrl, accessToken, user, serverVersion: detectedVersion }) => {
    const savedUrl = await saveServerUrl(serverUrl);
    const savedToken = await saveAccessToken(accessToken);
    const savedUser = await saveUsername(user.displayName);
    await saveUserProfile(user);
    if (detectedVersion) {
      setServerVersion(detectedVersion);
    }

    const { profiles, savedProfile } = await upsertServerProfile({
      id: activeProfileId || 'profile-primary',
      serverUrl: savedUrl,
      accessToken: savedToken,
      username: savedUser,
      userProfile: user,
      wireGuardTunnelName,
    });
    await setActiveServerProfile(savedProfile.id);
    setServerProfiles(profiles);
    setActiveProfileId(savedProfile.id);

    registerUserInMap(user);
    const nextCreds = {
      serverUrl: savedUrl,
      accessToken: savedToken,
      username: savedUser,
      userProfile: user,
    };
    credentialsRef.current = nextCreds;
    setCredentials(nextCreds);
    setIsOffline(false);
    wasOfflineRef.current = false;
    setIsAuthenticated(true);
    setActiveTab('home');
  };

  // 7. Save Settings Handler
  const handleSaveSettings = async ({ serverUrl, accessToken, userProfile }) => {
    const savedUrl = await saveServerUrl(serverUrl);
    const savedToken = await saveAccessToken(accessToken);

    let updatedUser = userProfile;
    if (serverUrl !== credentials.serverUrl || accessToken !== credentials.accessToken) {
      const res = await validateAuthentication({ serverUrl: savedUrl, accessToken: savedToken });
      if (res.ok) {
        updatedUser = res.user;
        if (res.serverVersion) {
          setServerVersion(res.serverVersion);
        }
      }
    }

    if (updatedUser) {
      await saveUserProfile(updatedUser);
      await saveUsername(updatedUser.displayName);
    }

    const nextCreds = {
      serverUrl: savedUrl,
      accessToken: savedToken,
      username: (updatedUser && updatedUser.displayName) || credentials.username,
      userProfile: updatedUser || credentials.userProfile,
    };
    credentialsRef.current = nextCreds;
    setCredentials(nextCreds);
  };

  // 8. Logout Handler
  const handleLogout = async () => {
    await clearCredentials();
    usersMapRef.current = {};
    setServerVersion('');
    const emptyCreds = {
      serverUrl: '',
      accessToken: '',
      username: 'User',
      userProfile: null,
    };
    credentialsRef.current = emptyCreds;
    setCredentials(emptyCreds);
    lastMemosFingerprintRef.current = '';
    setMemos([]);
    setIsAuthenticated(false);
  };

  // Splash / Loading state while checking credentials
  let screenContent;
  if (isInitializing) {
    screenContent = (
      <View
        style={{ flex: 1, backgroundColor: colors.background }}
        className="flex-1 items-center justify-center"
      >
        <StatusBar style="light" backgroundColor={colors.background} />
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  } else if (!isAuthenticated) {
    // Not authenticated -> Show Onboarding Screen
    screenContent = (
      <SafeAreaProvider>
        <SafeAreaView
          style={{ backgroundColor: colors.background, flex: 1 }}
          edges={['top', 'left', 'right', 'bottom']}
        >
          <StatusBar style="light" backgroundColor={colors.background} />
          <AnimatedScreenWrapper keyId="onboarding">
            <OnboardingScreen
              initialServerUrl={credentials.serverUrl}
              initialToken={credentials.accessToken}
              onConnectSuccess={handleConnectSuccess}
            />
          </AnimatedScreenWrapper>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  } else {
    const currentDisplayName =
      credentials.userProfile?.displayName ||
      credentials.userProfile?.nickname ||
      credentials.userProfile?.username ||
      credentials.username ||
      'User';
    const currentAvatarUrl = credentials.userProfile?.avatarUrl || '';
    const activeProfile = serverProfiles.find((p) => p.id === activeProfileId);
    const activeServerLabel = activeProfile?.label || '';

    screenContent = (
      <SafeAreaProvider>
        <SafeAreaView
          style={{ backgroundColor: colors.background, flex: 1 }}
          edges={['top', 'left', 'right']}
        >
          <StatusBar style="light" backgroundColor={colors.background} />

          {/* Top Header with UserAvatar, centered username & discreet Offline/Sync pill */}
          <Header
            isConfigured={isAuthenticated}
            isLoading={isLoading}
            isOffline={isOffline}
            justSynced={justSynced}
            pendingCount={pendingCount}
            username={currentDisplayName}
            avatarUrl={currentAvatarUrl}
            accessToken={credentials.accessToken}
            serverVersion={serverVersion}
            onRefresh={() => performSync({ isManual: true })}
            showVpnButton={wireGuardEnabled}
            vpnActive={vpnActive}
            vpnToggling={vpnToggling}
            vpnTunnelName={wireGuardTunnelName}
            onToggleVpn={handleToggleVpn}
            onLongPressVpn={handleOpenWireGuardApp}
            activeServerLabel={activeServerLabel}
            serverProfileCount={serverProfiles.length}
            onOpenServerSwitcher={() => setShowServerSwitcher(true)}
          />

          {/* Tab Screens with flat opacity transition */}
          <View className="flex-1" style={{ flex: 1, backgroundColor: colors.background }}>
            <AnimatedScreenWrapper keyId={activeTab}>
              {activeTab === 'home' && (
                <HomeScreen
                  memos={memos}
                  setMemos={setMemos}
                  serverUrl={credentials.serverUrl}
                  accessToken={credentials.accessToken}
                  isLoading={isLoading}
                  isRefreshing={isRefreshing}
                  isConfigured={isAuthenticated}
                  error={error}
                  username={currentDisplayName}
                  avatarUrl={currentAvatarUrl}
                  onRefresh={handleRefresh}
                  onCreateMemo={handleCreateMemo}
                  onQueueOfflineMemo={handleQueueOfflineMemo}
                  incomingDraft={sharedDraft}
                  onConsumeIncomingDraft={handleConsumeIncomingDraft}
                  onDeleteMemo={handleDeleteMemo}
                  onArchiveMemo={handleArchiveMemo}
                  onUpdateMemo={handleUpdateMemo}
                  onOpenSettings={handleOpenSettings}
                  editorSettings={editorSettings}
                  selectedTag={homeSelectedTag}
                  onChangeSelectedTag={setHomeSelectedTag}
                  currentUserKeys={currentUserKeys}
                  onTogglePin={handleTogglePinMemo}
                  onToggleReaction={handleToggleReaction}
                  onOpenComments={handleOpenComments}
                  onOpenAdvancedEditor={handleOpenAdvancedEditor}
                  quickCaptureSignal={quickCaptureSignal}
                  onConsumeQuickCapture={handleConsumeQuickCapture}
                />
              )}

              {activeTab === 'explore' && (
                <ExploreScreen
                  memos={memos}
                  username={currentDisplayName}
                  avatarUrl={currentAvatarUrl}
                  serverUrl={credentials.serverUrl}
                  accessToken={credentials.accessToken}
                  onRefresh={handleRefresh}
                  isRefreshing={isRefreshing}
                  onDeleteMemo={handleDeleteMemo}
                  onArchiveMemo={handleArchiveMemo}
                  onUpdateMemo={handleUpdateMemo}
                  editorSettings={editorSettings}
                  currentUserKeys={currentUserKeys}
                  onTogglePin={handleTogglePinMemo}
                  onToggleReaction={handleToggleReaction}
                  onOpenComments={handleOpenComments}
                  onOpenAdvancedEditor={handleOpenAdvancedEditor}
                />
              )}

              {activeTab === 'resources' && (
                <ResourcesScreen
                  memos={memos}
                  serverUrl={credentials.serverUrl}
                  accessToken={credentials.accessToken}
                  onRefresh={handleRefresh}
                  isRefreshing={isRefreshing}
                />
              )}

              {activeTab === 'profile' && (
                <ProfileScreen
                  memos={memos}
                  username={currentDisplayName}
                  userProfile={credentials.userProfile}
                  serverUrl={credentials.serverUrl}
                  accessToken={credentials.accessToken}
                  serverVersion={serverVersion}
                  onRefresh={handleRefresh}
                  isRefreshing={isRefreshing}
                  onDeleteMemo={handleDeleteMemo}
                  onArchiveMemo={handleArchiveMemo}
                  onUpdateMemo={handleUpdateMemo}
                  onEditProfile={handleEditProfileFromProfileTab}
                  editorSettings={editorSettings}
                  currentUserKeys={currentUserKeys}
                  onTogglePin={handleTogglePinMemo}
                  onToggleReaction={handleToggleReaction}
                  onOpenComments={handleOpenComments}
                  onOpenAdvancedEditor={handleOpenAdvancedEditor}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsScreen
                  serverUrl={credentials.serverUrl}
                  accessToken={credentials.accessToken}
                  serverVersion={serverVersion}
                  username={currentDisplayName}
                  userProfile={credentials.userProfile}
                  memos={memos}
                  onSave={handleSaveSettings}
                  onUpdateProfile={handleUpdateProfile}
                  onLogout={handleLogout}
                  onClearCache={() => performSync({ isManual: true })}
                  autoSyncEnabled={autoSyncEnabled}
                  syncIntervalSeconds={syncIntervalSeconds}
                  onChangeAutoSync={handleChangeAutoSync}
                  onChangeSyncInterval={handleChangeSyncInterval}
                  wireGuardEnabled={wireGuardEnabled}
                  wireGuardTunnelName={wireGuardTunnelName}
                  vpnAvailable={vpnAvailable}
                  vpnActive={vpnActive}
                  onChangeWireGuardEnabled={handleChangeWireGuardEnabled}
                  onChangeWireGuardTunnelName={handleChangeWireGuardTunnelName}
                  onOpenWireGuardApp={handleOpenWireGuardApp}
                  editorSettings={editorSettings}
                  onChangeEditorSettings={handleChangeEditorSettings}
                  onSelectTagFilter={handleSelectTagFromSettings}
                  onRenameTag={handleRenameTag}
                  onDeleteTag={handleDeleteTag}
                  initialSubScreen={settingsInitialSubScreen}
                  onConsumeInitialSubScreen={() => setSettingsInitialSubScreen(null)}
                  appLockSettings={appLockSettings}
                  onChangeAppLockSettings={handleChangeAppLockSettings}
                  serverProfiles={serverProfiles}
                  activeProfileId={activeProfileId}
                  onSwitchProfile={handleSwitchServerProfile}
                  onAddProfile={handleAddServerProfile}
                  onDeleteProfile={handleDeleteServerProfile}
                  pendingCount={pendingCount}
                  activeServerLabel={activeServerLabel}
                />
              )}
            </AnimatedScreenWrapper>
          </View>

          {/* Bottom Tab Bar */}
          <BottomTabBar
            activeTab={activeTab}
            onSelectTab={setActiveTab}
          />

          {/* Comments Bottom Sheet Modal */}
          <CommentsModal
            visible={Boolean(commentsMemo)}
            memo={commentsMemo}
            serverUrl={credentials.serverUrl}
            accessToken={credentials.accessToken}
            username={currentDisplayName}
            avatarUrl={currentAvatarUrl}
            onClose={() => setCommentsMemo(null)}
            onCommentCreated={handleCommentCreated}
          />

          {/* Advanced 3-Tab Memo Editor Modal */}
          <AdvancedMemoEditorModal
            visible={Boolean(advancedEditorMemo)}
            memo={advancedEditorMemo}
            onClose={() => setAdvancedEditorMemo(null)}
            onSave={handleUpdateMemo}
          />

          {/* Quick Server Switcher Modal */}
          {showServerSwitcher && (
            <Modal
              visible={true}
              transparent
              animationType="fade"
              onRequestClose={() => setShowServerSwitcher(false)}
            >
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => setShowServerSwitcher(false)}
                style={{
                  flex: 1,
                  backgroundColor: 'rgba(0,0,0,0.62)',
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 24,
                }}
              >
                <View
                  style={{
                    width: '100%',
                    maxWidth: 340,
                    backgroundColor: colors.popover,
                    borderColor: colors.inputBorder,
                    borderWidth: 1,
                    borderRadius: 20,
                    padding: 14,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 10,
                      paddingHorizontal: 4,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Server size={15} color={colors.primary} />
                      <Text style={{ color: colors.foreground, fontSize: 14, fontWeight: '700' }}>
                        {t('servers.switchTitle')}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setShowServerSwitcher(false)}>
                      <X size={16} color={colors.mutedForeground} />
                    </TouchableOpacity>
                  </View>

                  {serverProfiles.map((profile) => {
                    const isActive = profile.id === activeProfileId;
                    return (
                      <TouchableOpacity
                        key={profile.id}
                        onPress={() => handleSwitchServerProfile(profile.id)}
                        activeOpacity={0.75}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          backgroundColor: isActive ? colors.primarySoft : colors.background,
                          borderColor: isActive ? colors.primaryBorder : colors.border,
                          borderWidth: 1,
                          borderRadius: 12,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          marginBottom: 8,
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
                          <Text
                            numberOfLines={1}
                            style={{ color: colors.foreground, fontSize: 13, fontWeight: '700' }}
                          >
                            {profile.label}
                          </Text>
                          <Text
                            numberOfLines={1}
                            style={{ color: colors.mutedForeground, fontSize: 11 }}
                          >
                            {profile.serverUrl}
                          </Text>
                        </View>
                        {isActive && <Check size={15} color={colors.success} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </TouchableOpacity>
            </Modal>
          )}

          {/* Biometric App Lock Overlay */}
          {appLockSettings.enabled && isAppLocked && (
            <AppLockOverlay onUnlock={() => setIsAppLocked(false)} />
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <>
      <ShareIntentListener onReceiveShare={handleReceiveShare} />
      {screenContent}
    </>
  );
}

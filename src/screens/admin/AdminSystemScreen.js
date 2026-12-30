import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import Constants from 'expo-constants';
import * as Clipboard from 'expo-clipboard';
import {
  ChevronLeft,
  Server,
  Cpu,
  Clock,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Activity,
  Shield,
  Wifi,
  Copy,
  Check,
  Layers,
  Hash,
  Paperclip,
  CloudOff,
  Globe,
  Database,
} from 'lucide-react-native';
import { fetchAdminSystemInfo, getCachedApiCapabilities } from '../../services/api';
import { extractMemoResources } from '../../utils/attachmentHelper';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

function InfoRow({ Icon, label, value, valueColor, mono = false, isLast = false, rightElement = null, onPress = null, colors, monoFont }) {
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 11,
        gap: 12,
        borderBottomWidth: isLast ? 0 : 1,
        borderBottomColor: colors.border,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          flexShrink: 0,
        }}
      >
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={14} color={colors.mutedForeground} />
        </View>
        <Text
          style={{
            color: colors.mutedForeground,
            fontSize: 13,
            fontWeight: '500',
          }}
        >
          {label}
        </Text>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 6,
          flex: 1,
          minWidth: 0,
        }}
      >
        {value !== undefined && value !== null ? (
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{
              color: valueColor || colors.foreground,
              fontSize: 12.5,
              fontWeight: '600',
              fontFamily: mono ? monoFont || 'monospace' : undefined,
              textAlign: 'right',
              flexShrink: 1,
            }}
          >
            {value}
          </Text>
        ) : null}
        {rightElement}
      </View>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
        {content}
      </TouchableOpacity>
    );
  }
  return content;
}

export default function AdminSystemScreen({
  serverUrl,
  accessToken,
  serverVersion = '',
  memos = [],
  pendingCount = 0,
  activeServerLabel = '',
  autoSyncEnabled = true,
  syncIntervalSeconds = 8,
  appLockSettings = {},
  wireGuardEnabled = false,
  vpnActive = false,
  onBack,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
  const { t } = useI18n();
  const [systemInfo, setSystemInfo] = useState(null);
  const [latencyMs, setLatencyMs] = useState(null);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadInfo = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setError(null);
    const startMs = Date.now();
    try {
      const data = await fetchAdminSystemInfo({ serverUrl, accessToken });
      const elapsed = Math.max(1, Date.now() - startMs);
      setSystemInfo(data);
      setLatencyMs(elapsed);
      setLastCheckedAt(new Date());
    } catch (err) {
      setError(err.message || t('admin.systemError'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [serverUrl, accessToken, t]);

  useEffect(() => {
    loadInfo(true);
  }, [loadInfo]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadInfo(false);
  };

  const handleCopyHost = async () => {
    if (!serverUrl) return;
    try {
      await Clipboard.setStringAsync(serverUrl);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 1800);
    } catch (_e) {
      // ignore
    }
  };

  const localStats = useMemo(() => {
    const tagSet = new Set();
    let attachmentCount = 0;
    let archivedCount = 0;

    for (const m of memos || []) {
      if (!m) continue;
      if (m.rowStatus === 'ARCHIVED') archivedCount += 1;
      const text = typeof m.content === 'string' ? m.content : '';
      const matches = text.match(/#[a-zA-Z0-9_\u00C0-\u017F\/\-]+/g);
      if (matches) {
        for (const tag of matches) {
          tagSet.add(tag.toLowerCase());
        }
      }
      attachmentCount += extractMemoResources(m).length;
    }

    return {
      totalMemos: (memos || []).length,
      archivedCount,
      uniqueTags: tagSet.size,
      attachmentCount,
    };
  }, [memos]);

  const cachedCaps = getCachedApiCapabilities(serverUrl);
  const apiProtocolLabel =
    cachedCaps?.apiPrefix === '/api'
      ? '/api (Memos 26.x)'
      : '/api/v1 (Legacy)';

  const appVersion = Constants.expoConfig?.version || '1.1.0';
  const sdkVersion = Constants.expoConfig?.sdkVersion || '58';
  const resolvedMemosVersion =
    systemInfo?.version || serverVersion || 'v0.24.0';

  const cardStyle = {
    backgroundColor: colors.card,
    borderColor: isTerminal ? colors.border : colors.borderSoft,
    borderWidth: 1,
    borderRadius: cardRadius,
    padding: 16,
    marginBottom: 14,
  };

  const statTileStyle = {
    flex: 1,
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          paddingVertical: 12,
          gap: 12,
          backgroundColor: colors.background,
          borderBottomWidth: 1,
          borderBottomColor: colors.card,
        }}
      >
        <TouchableOpacity
          onPress={onBack}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ChevronLeft size={18} color={colors.foreground} />
        </TouchableOpacity>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ color: colors.foreground, fontSize: 16, fontWeight: '700' }}
            numberOfLines={1}
          >
            {t('admin.systemTitle')}
          </Text>
          <Text
            style={{ color: colors.mutedForeground, fontSize: 12, marginTop: 1 }}
            numberOfLines={1}
          >
            {t('admin.systemSubtitle')}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => loadInfo(true)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <RefreshCw size={15} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <View
            style={{
              width: '100%',
              maxWidth: 340,
              padding: 20,
              borderRadius: cardRadius,
              backgroundColor: colors.card,
              borderColor: colors.destructive,
              borderWidth: 1,
              alignItems: 'center',
              gap: 10,
            }}
          >
            <AlertCircle size={28} color={colors.destructive} />
            <Text
              style={{
                fontSize: 14,
                fontWeight: '700',
                color: colors.foreground,
                textAlign: 'center',
              }}
            >
              {t('admin.systemFetchFailed')}
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: colors.mutedForeground,
                textAlign: 'center',
                lineHeight: 18,
              }}
            >
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => loadInfo(true)}
              style={{
                marginTop: 6,
                backgroundColor: colors.primary,
                paddingHorizontal: 16,
                paddingVertical: 9,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: colors.primaryForeground, fontSize: 12, fontWeight: '700' }}>
                {t('common.retry')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        >
          {/* 1. Server Status Hero Card */}
          <View style={cardStyle}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: 14,
                marginBottom: 4,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                gap: 8,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: colors.successSoft,
                    borderColor: colors.successBorder,
                    borderWidth: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <CheckCircle2 size={18} color={colors.success} />
                </View>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 14,
                    fontWeight: '700',
                    flexShrink: 1,
                  }}
                  numberOfLines={1}
                >
                  {t('admin.systemOnline')}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {latencyMs !== null && (
                  <View
                    style={{
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                      borderRadius: 8,
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                    }}
                  >
                    <Text
                      style={{
                        color: colors.mutedForeground,
                        fontSize: 10.5,
                        fontWeight: '700',
                        fontFamily: monoFont || 'monospace',
                      }}
                    >
                      {latencyMs} ms
                    </Text>
                  </View>
                )}
                <View
                  style={{
                    backgroundColor: colors.successSoft,
                    borderColor: colors.successBorder,
                    borderWidth: 1,
                    borderRadius: 8,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ color: colors.success, fontSize: 10.5, fontWeight: '800' }}>
                    {t('common.active')}
                  </Text>
                </View>
              </View>
            </View>

            {activeServerLabel ? (
              <InfoRow
                Icon={Layers}
                label={t('admin.systemProfile')}
                value={activeServerLabel}
                colors={colors}
                monoFont={monoFont}
              />
            ) : null}

            <InfoRow
              Icon={Server}
              label={t('admin.systemVersion')}
              value={resolvedMemosVersion}
              valueColor={colors.primary}
              mono
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Cpu}
              label={t('admin.systemApi')}
              value={apiProtocolLabel}
              mono
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Activity}
              label={t('admin.systemMode')}
              value={systemInfo?.mode || 'Production'}
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Globe}
              label={t('admin.systemHost')}
              value={copiedHost ? t('admin.systemCopiedHost') : serverUrl}
              valueColor={copiedHost ? colors.success : colors.mutedForeground}
              mono={!copiedHost}
              isLast
              onPress={handleCopyHost}
              rightElement={
                copiedHost ? (
                  <Check size={14} color={colors.success} />
                ) : (
                  <Copy size={13} color={colors.subtleForeground} />
                )
              }
              colors={colors}
              monoFont={monoFont}
            />
          </View>

          {/* 2. Instance & Local Stats Card */}
          <View style={cardStyle}>
            <Text
              style={{
                color: colors.mutedForeground,
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.8,
                textTransform: 'uppercase',
                marginBottom: 12,
              }}
            >
              {t('admin.systemStatsTitle')}
            </Text>

            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={statTileStyle}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Database size={14} color={colors.primary} />
                    <Text style={{ color: colors.mutedForeground, fontSize: 11.5, fontWeight: '600' }}>
                      {t('admin.systemMemos')}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontSize: 20,
                      fontWeight: '800',
                      fontFamily: monoFont,
                    }}
                  >
                    {localStats.totalMemos}
                  </Text>
                  {localStats.archivedCount > 0 ? (
                    <Text style={{ color: colors.subtleForeground, fontSize: 10.5 }}>
                      {t('admin.systemArchivedSuffix', { count: localStats.archivedCount })}
                    </Text>
                  ) : null}
                </View>

                <View style={statTileStyle}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Hash size={14} color={colors.tag} />
                    <Text style={{ color: colors.mutedForeground, fontSize: 11.5, fontWeight: '600' }}>
                      {t('admin.systemTags')}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontSize: 20,
                      fontWeight: '800',
                      fontFamily: monoFont,
                    }}
                  >
                    {localStats.uniqueTags}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={statTileStyle}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Paperclip size={14} color={colors.link} />
                    <Text style={{ color: colors.mutedForeground, fontSize: 11.5, fontWeight: '600' }}>
                      {t('admin.systemAttachments')}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontSize: 20,
                      fontWeight: '800',
                      fontFamily: monoFont,
                    }}
                  >
                    {localStats.attachmentCount}
                  </Text>
                </View>

                <View style={statTileStyle}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <CloudOff
                      size={14}
                      color={pendingCount > 0 ? colors.warning : colors.success}
                    />
                    <Text style={{ color: colors.mutedForeground, fontSize: 11.5, fontWeight: '600' }}>
                      {t('admin.systemOutbox')}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: pendingCount > 0 ? colors.warning : colors.success,
                      fontSize: 20,
                      fontWeight: '800',
                      fontFamily: monoFont,
                    }}
                  >
                    {pendingCount}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* 3. Client & Security Card */}
          <View style={cardStyle}>
            <Text
              style={{
                color: colors.mutedForeground,
                fontSize: 11,
                fontWeight: '700',
                letterSpacing: 0.8,
                textTransform: 'uppercase',
                marginBottom: 6,
              }}
            >
              {t('admin.systemClientTitle')}
            </Text>

            <InfoRow
              Icon={Layers}
              label={t('admin.systemAppVersion')}
              value={`v${String(appVersion).replace(/^v/i, '')}`}
              mono
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Server}
              label={t('admin.systemBuild')}
              value={`Expo SDK ${sdkVersion}`}
              mono
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={RefreshCw}
              label={t('admin.systemAutoSync')}
              value={
                autoSyncEnabled
                  ? t('admin.systemSyncEvery', { seconds: syncIntervalSeconds })
                  : t('admin.systemSyncOff')
              }
              valueColor={autoSyncEnabled ? colors.success : colors.mutedForeground}
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Shield}
              label={t('admin.systemAppLock')}
              value={
                appLockSettings?.enabled
                  ? t('admin.systemEnabled')
                  : t('admin.systemDisabled')
              }
              valueColor={
                appLockSettings?.enabled ? colors.success : colors.mutedForeground
              }
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Wifi}
              label={t('admin.systemWireGuard')}
              value={
                vpnActive
                  ? t('admin.systemConnected')
                  : wireGuardEnabled
                  ? t('admin.systemEnabled')
                  : t('admin.systemDisabled')
              }
              valueColor={
                vpnActive
                  ? colors.success
                  : wireGuardEnabled
                  ? colors.primary
                  : colors.mutedForeground
              }
              colors={colors}
              monoFont={monoFont}
            />

            <InfoRow
              Icon={Clock}
              label={t('admin.systemLastCheck')}
              value={
                lastCheckedAt
                  ? lastCheckedAt.toLocaleTimeString()
                  : new Date().toLocaleTimeString()
              }
              mono
              isLast
              colors={colors}
              monoFont={monoFont}
            />
          </View>
        </ScrollView>
      )}
    </View>
  );
}

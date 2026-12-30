import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  TextInput,
  Platform,
} from 'react-native';
import {
  ChevronLeft,
  Moon,
  Trash2,
  Smartphone,
  Check,
  RefreshCw,
  Clock,
  Shield,
  ExternalLink,
  Terminal,
  Cpu,
  Globe,
  Lock,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';
import {
  getBiometricCapabilities,
  authenticateWithBiometrics,
} from '../../services/appLock';

const APP_LOCK_TIMEOUT_OPTIONS = [
  { seconds: 0, labelKey: 'appLock.timeoutImmediate' },
  { seconds: 60, labelKey: 'appLock.timeout1m' },
  { seconds: 300, labelKey: 'appLock.timeout5m' },
];

const SYNC_INTERVAL_OPTIONS = [
  {
    seconds: 5,
    labelKey: 'appSettings.interval5',
    subtitleKey: 'appSettings.interval5Sub',
  },
  {
    seconds: 8,
    labelKey: 'appSettings.interval8',
    subtitleKey: 'appSettings.interval8Sub',
    recommended: true,
  },
  {
    seconds: 15,
    labelKey: 'appSettings.interval15',
    subtitleKey: 'appSettings.interval15Sub',
  },
  {
    seconds: 30,
    labelKey: 'appSettings.interval30',
    subtitleKey: 'appSettings.interval30Sub',
  },
];

export default function AppSettingsSubScreen({
  onBack,
  onClearCache,
  autoSyncEnabled = true,
  syncIntervalSeconds = 8,
  onChangeAutoSync,
  onChangeSyncInterval,
  wireGuardEnabled = false,
  wireGuardTunnelName = '',
  vpnAvailable = false,
  vpnActive = false,
  onChangeWireGuardEnabled,
  onChangeWireGuardTunnelName,
  onOpenWireGuardApp,
  appLockSettings = { enabled: false, timeoutSeconds: 0 },
  onChangeAppLockSettings,
}) {
  const { themeId, setThemeId, themes, colors } = useTheme();
  const { language, setLanguage, languages, t } = useI18n();
  const [cacheCleared, setCacheCleared] = useState(false);
  const [tunnelDraft, setTunnelDraft] = useState(wireGuardTunnelName);
  const [tunnelSaved, setTunnelSaved] = useState(false);

  const handleToggleAppLock = async (nextEnabled) => {
    if (!onChangeAppLockSettings) return;
    if (!nextEnabled) {
      await onChangeAppLockSettings({ enabled: false });
      return;
    }
    const caps = await getBiometricCapabilities();
    if (!caps.supported && !caps.enrolled) {
      Alert.alert(t('appLock.title'), t('appLock.unavailable'));
      return;
    }
    const auth = await authenticateWithBiometrics({
      promptMessage: t('appLock.promptMessage'),
      cancelLabel: t('common.cancel'),
      fallbackLabel: t('appLock.fallbackLabel'),
    });
    if (!auth.success) {
      Alert.alert(
        t('appLock.title'),
        auth.error === 'not_enrolled'
          ? t('appLock.notEnrolled')
          : t('appLock.failed')
      );
      return;
    }
    await onChangeAppLockSettings({ enabled: true });
  };

  const handleSaveTunnelName = () => {
    const cleaned = String(tunnelDraft || '').trim();
    setTunnelDraft(cleaned);
    if (onChangeWireGuardTunnelName) {
      onChangeWireGuardTunnelName(cleaned);
    }
    setTunnelSaved(true);
    setTimeout(() => setTunnelSaved(false), 2000);
  };

  const handleClearCache = () => {
    Alert.alert(
      t('appSettings.cacheAlertTitle'),
      t('appSettings.cacheAlertBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('appSettings.cacheAlertAction'),
          onPress: () => {
            if (onClearCache) onClearCache();
            setCacheCleared(true);
            setTimeout(() => setCacheCleared(false), 2500);
          },
        },
      ]
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} className="flex-1">
      {/* Header */}
      <View
        style={{
          backgroundColor: colors.background,
          borderBottomWidth: 1,
          borderBottomColor: colors.card,
        }}
        className="flex-row items-center px-4 py-3"
      >
        <TouchableOpacity
          onPress={onBack}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="w-8 h-8 rounded-lg items-center justify-center mr-3"
        >
          <ChevronLeft size={18} color={colors.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text style={{ color: colors.foreground }} className="text-base font-bold">
            {t('appSettings.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">
            {t('appSettings.subtitle')}
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-4">
        {/* 0. Language Switcher Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Globe size={16} color={colors.primary} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold">
              {t('appSettings.languageTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs mb-3 leading-5">
            {t('appSettings.languageDesc')}
          </Text>

          {languages.map((lang, idx) => {
            const isSelected = language === lang.id;
            return (
              <TouchableOpacity
                key={lang.id}
                onPress={() => setLanguage(lang.id)}
                activeOpacity={0.75}
                style={{
                  backgroundColor: isSelected ? colors.background : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                  borderWidth: 1,
                  marginBottom: idx < languages.length - 1 ? 8 : 0,
                }}
                className="flex-row items-center justify-between px-3.5 py-3 rounded-xl"
              >
                <View className="flex-row items-center flex-1 pr-2">
                  <View
                    style={{
                      borderColor: isSelected ? colors.primary : colors.subtleForeground,
                      borderWidth: 2,
                    }}
                    className="w-4 h-4 rounded-full items-center justify-center mr-3"
                  >
                    {isSelected && (
                      <View
                        style={{ backgroundColor: colors.primary }}
                        className="w-2 h-2 rounded-full"
                      />
                    )}
                  </View>
                  <View className="flex-1">
                    <View className="flex-row items-center">
                      <Text
                        style={{
                          color: isSelected
                            ? colors.foreground
                            : colors.foregroundSecondary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {lang.nativeName}
                      </Text>
                      {lang.id === 'en' && (
                        <View
                          style={{
                            backgroundColor: colors.primarySoft,
                            borderColor: colors.primaryBorder,
                            borderWidth: 1,
                          }}
                          className="ml-2 px-1.5 py-0.5 rounded"
                        >
                          <Text
                            style={{ color: colors.primary }}
                            className="text-[9px] font-bold"
                          >
                            {t('common.defaultBadge')}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] mt-0.5"
                    >
                      {lang.subtitle}
                    </Text>
                  </View>
                </View>
                {isSelected && <Check size={16} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 1. Appearance / Theme Switcher Card */}
        {(() => {
          const monoFont = Platform.OS === 'ios' ? 'Menlo' : 'monospace';
          const standardThemes = themes.filter((t) => t.category === 'standard');
          const opsThemes = themes.filter((t) => t.category === 'ops');
          const retroThemes = themes.filter((t) => t.category === 'retro');

          const renderThemeOption = (option, idx, listLength) => {
            const isSelected = themeId === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => setThemeId(option.id)}
                activeOpacity={0.75}
                style={{
                  backgroundColor: isSelected ? colors.background : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                  borderWidth: 1,
                  marginBottom: idx < listLength - 1 ? 8 : 0,
                }}
                className="flex-row items-center justify-between px-3.5 py-3 rounded-xl"
              >
                <View className="flex-row items-center flex-1 pr-2">
                  {/* Radio Indicator */}
                  <View
                    style={{
                      borderColor: isSelected ? colors.primary : colors.subtleForeground,
                      borderWidth: 2,
                    }}
                    className="w-4 h-4 rounded-full items-center justify-center mr-3"
                  >
                    {isSelected && (
                      <View
                        style={{ backgroundColor: colors.primary }}
                        className="w-2 h-2 rounded-full"
                      />
                    )}
                  </View>

                  <View className="flex-1">
                    <View className="flex-row items-center flex-wrap">
                      <Text
                        style={{
                          color: isSelected
                            ? colors.foreground
                            : colors.foregroundSecondary,
                        }}
                        className="text-xs font-semibold"
                      >
                        {option.name}
                      </Text>
                      {option.recommended && (
                        <View
                          style={{
                            backgroundColor: colors.primarySoft,
                            borderColor: colors.primaryBorder,
                            borderWidth: 1,
                          }}
                          className="ml-2 px-1.5 py-0.5 rounded"
                        >
                          <Text
                            style={{ color: colors.primary }}
                            className="text-[9px] font-bold"
                          >
                            {t('common.defaultBadge')}
                          </Text>
                        </View>
                      )}
                      {option.badge && (
                        <View
                          style={{
                            backgroundColor: option.colors.primarySoft,
                            borderColor: option.colors.primaryBorder,
                            borderWidth: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 3,
                          }}
                          className="ml-2 px-1.5 py-0.5 rounded"
                        >
                          {option.isTerminal && (
                            <Terminal size={9} color={option.colors.primary} />
                          )}
                          <Text
                            style={{ color: option.colors.primary }}
                            className="text-[9px] font-bold"
                          >
                            {option.badge}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] mt-0.5"
                    >
                      {t(`theme.${option.id}.subtitle`)}
                    </Text>

                    {option.terminal && (
                      <View
                        style={{
                          alignSelf: 'flex-start',
                          backgroundColor: option.colors.background,
                          borderColor: option.colors.border,
                          borderWidth: 1,
                          borderRadius: 6,
                          paddingHorizontal: 7,
                          paddingVertical: 2.5,
                          marginTop: 6,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: monoFont,
                            fontSize: 9.5,
                            color: option.colors.mutedForeground,
                          }}
                        >
                          <Text style={{ color: option.colors.primary }}>
                            {option.terminal.promptHost}
                          </Text>
                          {option.terminal.promptPath}
                        </Text>
                      </View>
                    )}

                    {/* Mini color swatch preview */}
                    <View style={{ flexDirection: 'row', gap: 5, marginTop: 6 }}>
                      {option.swatches.map((swatch, swatchIdx) => (
                        <View
                          key={`${option.id}-swatch-${swatchIdx}`}
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: 7,
                            backgroundColor: swatch,
                            borderWidth: 1,
                            borderColor: 'rgba(255, 255, 255, 0.22)',
                          }}
                        />
                      ))}
                    </View>
                  </View>
                </View>

                {isSelected && <Check size={16} color={colors.primary} />}
              </TouchableOpacity>
            );
          };

          return (
            <View
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="rounded-2xl p-4 mb-4 shadow-sm"
            >
              <View style={{ gap: 8 }} className="flex-row items-center mb-2">
                <Moon size={16} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                  {t('appSettings.appearanceTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs mb-3 leading-5">
                {t('appSettings.appearanceDesc')}
              </Text>

              <Text
                style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
                className="text-[10px] font-bold uppercase mb-2"
              >
                {t('appSettings.groupStandard')}
              </Text>
              {standardThemes.map((option, idx) =>
                renderThemeOption(option, idx, standardThemes.length)
              )}

              <View
                style={{ backgroundColor: colors.border }}
                className="h-[1px] w-full my-3.5 opacity-60"
              />

              <View style={{ gap: 6 }} className="flex-row items-center mb-2">
                <Terminal size={12} color={colors.primary} />
                <Text
                  style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
                  className="text-[10px] font-bold uppercase"
                >
                  {t('appSettings.groupOps')}
                </Text>
              </View>
              {opsThemes.map((option, idx) =>
                renderThemeOption(option, idx, opsThemes.length)
              )}

              <View
                style={{ backgroundColor: colors.border }}
                className="h-[1px] w-full my-3.5 opacity-60"
              />

              <View style={{ gap: 6 }} className="flex-row items-center mb-2">
                <Cpu size={12} color={colors.primary} />
                <Text
                  style={{ color: colors.mutedForeground, letterSpacing: 0.6 }}
                  className="text-[10px] font-bold uppercase"
                >
                  {t('appSettings.groupRetro')}
                </Text>
              </View>
              {retroThemes.map((option, idx) =>
                renderThemeOption(option, idx, retroThemes.length)
              )}
            </View>
          );
        })()}

        {/* 2. Automatischer Sync & Abfrage-Intervall Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          {/* Toggle Row: Automatischer Sync */}
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center mb-1">
                <RefreshCw size={16} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold ml-2">
                  {t('appSettings.autoSyncTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4">
                {t('appSettings.autoSyncDesc')}
              </Text>
            </View>
            <Switch
              value={Boolean(autoSyncEnabled)}
              onValueChange={(val) =>
                onChangeAutoSync && onChangeAutoSync(Boolean(val))
              }
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={autoSyncEnabled ? colors.foreground : colors.mutedForeground}
            />
          </View>

          {/* Divider */}
          <View
            style={{ backgroundColor: colors.border }}
            className="h-[1px] w-full my-3 opacity-60"
          />

          {/* Interval Selection Section */}
          <View style={{ opacity: autoSyncEnabled ? 1 : 0.45 }}>
            <View className="flex-row items-center justify-between mb-2.5">
              <View className="flex-row items-center">
                <Clock size={14} color={colors.mutedForeground} />
                <Text style={{ color: colors.foreground }} className="text-xs font-semibold ml-1.5">
                  {t('appSettings.intervalLabel')}
                </Text>
              </View>
              <Text style={{ color: colors.primary }} className="text-[11px] font-semibold">
                {autoSyncEnabled
                  ? t('appSettings.intervalActive', { seconds: syncIntervalSeconds })
                  : t('appSettings.intervalPaused')}
              </Text>
            </View>

            {SYNC_INTERVAL_OPTIONS.map((option) => {
              const isSelected = Number(syncIntervalSeconds) === option.seconds;
              return (
                <TouchableOpacity
                  key={option.seconds}
                  disabled={!autoSyncEnabled}
                  onPress={() =>
                    onChangeSyncInterval && onChangeSyncInterval(option.seconds)
                  }
                  activeOpacity={0.75}
                  style={{
                    backgroundColor: isSelected ? colors.background : 'transparent',
                    borderColor: isSelected ? colors.primary : colors.border,
                    borderWidth: 1,
                    marginBottom: 8,
                  }}
                  className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl"
                >
                  <View className="flex-row items-center flex-1">
                    {/* Radio Indicator */}
                    <View
                      style={{
                        borderColor: isSelected ? colors.primary : colors.subtleForeground,
                        borderWidth: 2,
                      }}
                      className="w-4 h-4 rounded-full items-center justify-center mr-3"
                    >
                      {isSelected && (
                        <View
                          style={{ backgroundColor: colors.primary }}
                          className="w-2 h-2 rounded-full"
                        />
                      )}
                    </View>

                    <View className="flex-1">
                      <View className="flex-row items-center">
                        <Text
                          style={{
                            color: isSelected
                              ? colors.foreground
                              : colors.foregroundSecondary,
                          }}
                          className="text-xs font-semibold"
                        >
                          {t(option.labelKey)}
                        </Text>
                        {option.recommended && (
                          <View
                            style={{
                              backgroundColor: colors.primarySoftStrong,
                              borderColor: colors.primary,
                              borderWidth: 1,
                            }}
                            className="ml-2 px-1.5 py-0.5 rounded"
                          >
                            <Text style={{ color: colors.primary }} className="text-[9px] font-bold">
                              {t('common.recommended')}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={{ color: colors.mutedForeground }} className="text-[11px] mt-0.5">
                        {t(option.subtitleKey)}
                      </Text>
                    </View>
                  </View>

                  {isSelected && <Check size={15} color={colors.primary} />}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 3. WireGuard VPN-Schalter Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-1 pr-3">
              <View style={{ gap: 8 }} className="flex-row items-center mb-1">
                <Shield size={16} color={vpnActive ? colors.success : colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                  {t('appSettings.wgTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4">
                {t('appSettings.wgDesc')}
              </Text>
            </View>
            <Switch
              value={Boolean(wireGuardEnabled)}
              onValueChange={(val) =>
                onChangeWireGuardEnabled && onChangeWireGuardEnabled(Boolean(val))
              }
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={wireGuardEnabled ? colors.foreground : colors.mutedForeground}
            />
          </View>

          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: vpnAvailable
                ? vpnActive
                  ? colors.successSoft
                  : colors.primarySoft
                : colors.warningSoft,
              borderColor: vpnAvailable
                ? vpnActive
                  ? colors.successBorder
                  : colors.primaryBorder
                : colors.warningBorder,
              borderWidth: 1,
              borderRadius: 999,
              marginBottom: 12,
              paddingHorizontal: 10,
              paddingVertical: 3,
            }}
          >
            <Text
              style={{
                fontSize: 11,
                fontWeight: '600',
                color: vpnAvailable
                  ? vpnActive
                    ? colors.success
                    : colors.tag
                  : colors.warning,
              }}
            >
              {vpnAvailable
                ? vpnActive
                  ? t('appSettings.wgStatusActive')
                  : t('appSettings.wgStatusReady')
                : t('appSettings.wgStatusUnavailable')}
            </Text>
          </View>

          <Text style={{ color: colors.foreground }} className="text-xs font-semibold mb-1.5">
            {t('appSettings.wgTunnelLabel')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <TextInput
              value={tunnelDraft}
              onChangeText={setTunnelDraft}
              onBlur={handleSaveTunnelName}
              placeholder={t('appSettings.wgTunnelPlaceholder')}
              placeholderTextColor={colors.subtleForeground}
              autoCapitalize="none"
              autoCorrect={false}
              style={{
                flex: 1,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
                color: colors.foreground,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 13,
              }}
            />
            <TouchableOpacity
              onPress={handleSaveTunnelName}
              activeOpacity={0.75}
              style={{
                backgroundColor: tunnelSaved ? colors.successSoft : colors.primary,
                borderColor: tunnelSaved ? colors.successBorder : colors.primary,
                borderWidth: 1,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {tunnelSaved ? (
                <>
                  <Check size={14} color={colors.success} />
                  <Text style={{ color: colors.success, fontSize: 12, fontWeight: '700' }}>
                    {t('common.saved')}
                  </Text>
                </>
              ) : (
                <Text
                  style={{
                    color: colors.primaryForeground,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {t('common.save')}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={{ color: colors.mutedForeground }} className="text-[11px] leading-4 mt-3">
            {t('appSettings.wgHint')}
          </Text>

          {vpnAvailable && onOpenWireGuardApp && (
            <TouchableOpacity
              onPress={onOpenWireGuardApp}
              activeOpacity={0.75}
              style={{
                marginTop: 10,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 9,
              }}
            >
              <ExternalLink size={14} color={colors.tag} />
              <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: '600' }}>
                {t('appSettings.wgOpenApp')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* 3b. Biometric App Lock */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          <View className="flex-row items-center justify-between mb-2">
            <View style={{ gap: 8 }} className="flex-row items-center flex-1 pr-2">
              <Lock size={16} color={colors.primary} />
              <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                {t('appLock.title')}
              </Text>
            </View>
            <Switch
              value={Boolean(appLockSettings?.enabled)}
              onValueChange={handleToggleAppLock}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={appLockSettings?.enabled ? colors.primaryForeground : colors.mutedForeground}
            />
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs leading-5">
            {t('appLock.desc')}
          </Text>

          {appLockSettings?.enabled && (
            <View style={{ marginTop: 12 }}>
              <Text
                style={{ color: colors.mutedForeground, letterSpacing: 0.5 }}
                className="text-[10px] font-bold uppercase mb-2"
              >
                {t('appLock.timeoutLabel')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {APP_LOCK_TIMEOUT_OPTIONS.map((opt) => {
                  const selected = Number(appLockSettings?.timeoutSeconds || 0) === opt.seconds;
                  return (
                    <TouchableOpacity
                      key={`lock-timeout-${opt.seconds}`}
                      onPress={() => onChangeAppLockSettings?.({ timeoutSeconds: opt.seconds })}
                      activeOpacity={0.75}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        borderRadius: 10,
                        alignItems: 'center',
                        backgroundColor: selected ? colors.primarySoftStrong : colors.background,
                        borderColor: selected ? colors.primary : colors.border,
                        borderWidth: 1,
                      }}
                    >
                      <Text
                        style={{
                          color: selected ? colors.primary : colors.mutedForeground,
                          fontSize: 12,
                          fontWeight: selected ? '700' : '500',
                        }}
                      >
                        {t(opt.labelKey)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* 4. Cache & Maintenance */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Trash2 size={16} color={colors.destructive} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold">
              {t('appSettings.cacheTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs mb-3 leading-5">
            {t('appSettings.cacheDesc')}
          </Text>

          <TouchableOpacity
            onPress={handleClearCache}
            activeOpacity={0.7}
            style={{
              gap: 8,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="flex-row items-center justify-center p-3 rounded-xl"
          >
            {cacheCleared ? (
              <>
                <Check size={16} color={colors.success} />
                <Text style={{ color: colors.success }} className="text-xs font-semibold">
                  {t('appSettings.cacheCleared')}
                </Text>
              </>
            ) : (
              <>
                <Trash2 size={15} color={colors.mutedForeground} />
                <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                  {t('appSettings.clearCacheBtn')}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* 5. Client Info Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-6 shadow-sm"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Smartphone size={16} color={colors.primary} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold">
              {t('appSettings.aboutTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs leading-5">
            {t('appSettings.aboutDesc')}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

import React from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { RefreshCw, CloudOff, Check, Shield, ShieldCheck, ChevronDown } from 'lucide-react-native';
import UserAvatar from './UserAvatar';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function Header({
  isConfigured,
  isLoading,
  isOffline = false,
  justSynced = false,
  pendingCount = 0,
  onRefresh,
  username = 'User',
  avatarUrl = '',
  accessToken = '',
  serverVersion = '',
  showVpnButton = false,
  vpnActive = false,
  vpnToggling = false,
  vpnTunnelName = '',
  onToggleVpn,
  onLongPressVpn,
  activeServerLabel = '',
  serverProfileCount = 0,
  onOpenServerSwitcher,
}) {
  const { colors, isTerminal, monoFont, terminal } = useTheme();
  const { t } = useI18n();
  const versionLabel = serverVersion
    ? `v${String(serverVersion).replace(/^v/i, '')}`
    : 'v0.24.0';
  const okStatus = terminal?.okStatus || 'OK';
  const statusCode = !isConfigured ? 'UNCFG' : isOffline ? 'OFFLINE' : okStatus;
  return (
    <View
      style={{
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSubtle,
      }}
      className="flex-row items-center justify-between px-4 py-3"
    >
      {/* Left: User Avatar */}
      <View className="flex-row items-center">
        <UserAvatar
          avatarUrl={avatarUrl}
          name={username}
          size={34}
          accessToken={accessToken}
        />
      </View>

      {/* Center: Horizontally Centered Username & Status (tappable to switch servers when >1 profile) */}
      <TouchableOpacity
        disabled={!(serverProfileCount > 1 && onOpenServerSwitcher)}
        onPress={onOpenServerSwitcher}
        activeOpacity={0.75}
        style={{ flex: 1, paddingHorizontal: 12 }}
        className="items-center justify-center"
      >
        <View
          style={{ gap: 6 }}
          className="flex-row items-center justify-center"
        >
          <Text
            numberOfLines={1}
            style={{ color: colors.foreground, fontFamily: monoFont }}
            className="text-sm font-bold text-center"
          >
            {isTerminal && terminal && (
              <Text style={{ color: colors.primary }}>{terminal.userPrefix}</Text>
            )}
            {username}
          </Text>
          <View
            style={{
              backgroundColor: !isConfigured
                ? colors.warning
                : isOffline
                ? colors.warning
                : colors.success,
            }}
            className="w-2 h-2 rounded-full"
          />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Text
            numberOfLines={1}
            style={{
              color: colors.mutedForeground,
              fontFamily: monoFont,
              fontSize: isTerminal ? 10 : 11,
            }}
            className="text-center"
          >
            {isTerminal && terminal
              ? `[${terminal.sysTag}] ${activeServerLabel || 'memos'} ${versionLabel} // ${statusCode}`
              : `${activeServerLabel ? `${activeServerLabel} · ` : 'Memos '}${versionLabel}`}
          </Text>
          {serverProfileCount > 1 && onOpenServerSwitcher && (
            <ChevronDown size={11} color={colors.mutedForeground} />
          )}
        </View>
      </TouchableOpacity>

      {/* Right: Discreet Offline / Synced Pill + Quick Refresh Button */}
      <View className="flex-row items-center justify-end">
        {isOffline && (
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(80)}
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 999,
              marginRight: 8,
            }}
            className="flex-row items-center px-2.5 py-1"
          >
            <View
              style={{ backgroundColor: colors.warning }}
              className="w-1.5 h-1.5 rounded-full mr-1.5"
            />
            <CloudOff size={12} color={colors.mutedForeground} />
            <Text style={{ color: colors.mutedForeground }} className="text-[11px] font-medium ml-1">
              {pendingCount > 0 ? `${t('common.offline')} (${pendingCount})` : t('common.offline')}
            </Text>
          </Animated.View>
        )}

        {!isOffline && justSynced && (
          <Animated.View
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(80)}
            style={{
              backgroundColor: colors.primarySoft,
              borderColor: colors.primaryBorder,
              borderWidth: 1,
              borderRadius: 999,
              marginRight: 8,
            }}
            className="flex-row items-center px-2.5 py-1"
          >
            <Check size={12} color={colors.tag} />
            <Text style={{ color: colors.foreground }} className="text-[11px] font-medium ml-1">
              {t('common.synced')}
            </Text>
          </Animated.View>
        )}

        {showVpnButton && (
          <TouchableOpacity
            onPress={onToggleVpn}
            onLongPress={onLongPressVpn}
            disabled={vpnToggling}
            activeOpacity={0.75}
            accessibilityLabel={
              vpnActive
                ? t('header.vpnActiveLabel', { tunnel: vpnTunnelName || t('header.tunnelFallback') })
                : t('header.vpnInactiveLabel', { tunnel: vpnTunnelName || t('header.tunnelFallback') })
            }
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: vpnActive ? colors.successSoft : colors.card,
              borderColor: vpnActive ? colors.successBorder : colors.border,
              borderWidth: 1,
              marginRight: 8,
            }}
            className="items-center justify-center"
          >
            {vpnToggling ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : vpnActive ? (
              <ShieldCheck size={15} color={colors.success} />
            ) : (
              <Shield size={15} color={colors.mutedForeground} />
            )}
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={onRefresh}
          disabled={isLoading || !isConfigured}
          activeOpacity={0.7}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="items-center justify-center"
        >
          {isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <RefreshCw size={14} color={isConfigured ? colors.foreground : colors.subtleForeground} />
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

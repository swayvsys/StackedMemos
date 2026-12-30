import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import {
  User,
  Settings as SettingsIcon,
  Users,
  Sliders,
  KeyRound,
  ChevronRight,
  Shield,
  SquarePen,
  Hash,
  Download,
  Key,
} from 'lucide-react-native';

import UserAvatar from '../components/UserAvatar';
import AnimatedScreenWrapper from '../components/AnimatedScreenWrapper';
import AccountSettingsSubScreen from './settings/AccountSettingsSubScreen';
import AppSettingsSubScreen from './settings/AppSettingsSubScreen';
import EditorSettingsSubScreen from './settings/EditorSettingsSubScreen';
import TagsSettingsSubScreen from './settings/TagsSettingsSubScreen';
import ExportSettingsSubScreen from './settings/ExportSettingsSubScreen';
import AccessTokensSubScreen from './settings/AccessTokensSubScreen';
import AdminMembersScreen from './admin/AdminMembersScreen';
import AdminSystemScreen from './admin/AdminSystemScreen';
import AdminSsoScreen from './admin/AdminSsoScreen';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { DEFAULT_EDITOR_SETTINGS } from '../services/storage';

export default function SettingsScreen({
  serverUrl,
  accessToken,
  serverVersion = '',
  username,
  userProfile,
  memos = [],
  onSave,
  onUpdateProfile,
  onLogout,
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
  editorSettings = DEFAULT_EDITOR_SETTINGS,
  onChangeEditorSettings,
  onSelectTagFilter,
  onRenameTag,
  onDeleteTag,
  initialSubScreen = null,
  onConsumeInitialSubScreen,
  appLockSettings,
  onChangeAppLockSettings,
  serverProfiles = [],
  activeProfileId = '',
  onSwitchProfile,
  onAddProfile,
  onDeleteProfile,
  pendingCount = 0,
  activeServerLabel = '',
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [currentSubScreen, setCurrentSubScreen] = useState(initialSubScreen || null);
  const [lastInitialSub, setLastInitialSub] = useState(initialSubScreen || null);

  if (initialSubScreen && initialSubScreen !== lastInitialSub) {
    setLastInitialSub(initialSubScreen);
    setCurrentSubScreen(initialSubScreen);
  }

  useEffect(() => {
    if (initialSubScreen && typeof onConsumeInitialSubScreen === 'function') {
      onConsumeInitialSubScreen();
    }
  }, [initialSubScreen, onConsumeInitialSubScreen]);

  // Check admin privileges: role must be 'HOST' or 'ADMIN'
  const userRole = (userProfile?.role || 'USER').toUpperCase();
  const isAdminOrHost = userRole === 'HOST' || userRole === 'ADMIN';

  const avatarUrl = userProfile?.avatarUrl || '';
  const displayName =
    userProfile?.displayName ||
    userProfile?.nickname ||
    username ||
    t('common.user');
  const usernameHandle = userProfile?.username ? `@${userProfile.username}` : '';

  // Sub-screen routing
  if (currentSubScreen === 'account') {
    return (
      <AnimatedScreenWrapper keyId="settings-account">
        <AccountSettingsSubScreen
          serverUrl={serverUrl}
          accessToken={accessToken}
          userProfile={userProfile}
          onSave={onSave}
          onUpdateProfile={onUpdateProfile}
          onLogout={onLogout}
          onBack={() => setCurrentSubScreen(null)}
          serverProfiles={serverProfiles}
          activeProfileId={activeProfileId}
          onSwitchProfile={onSwitchProfile}
          onAddProfile={onAddProfile}
          onDeleteProfile={onDeleteProfile}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'access_tokens') {
    return (
      <AnimatedScreenWrapper keyId="settings-access-tokens">
        <AccessTokensSubScreen
          serverUrl={serverUrl}
          accessToken={accessToken}
          userProfile={userProfile}
          onBack={() => setCurrentSubScreen(null)}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'app') {
    return (
      <AnimatedScreenWrapper keyId="settings-app">
        <AppSettingsSubScreen
          onBack={() => setCurrentSubScreen(null)}
          onClearCache={onClearCache}
          autoSyncEnabled={autoSyncEnabled}
          syncIntervalSeconds={syncIntervalSeconds}
          onChangeAutoSync={onChangeAutoSync}
          onChangeSyncInterval={onChangeSyncInterval}
          wireGuardEnabled={wireGuardEnabled}
          wireGuardTunnelName={wireGuardTunnelName}
          vpnAvailable={vpnAvailable}
          vpnActive={vpnActive}
          onChangeWireGuardEnabled={onChangeWireGuardEnabled}
          onChangeWireGuardTunnelName={onChangeWireGuardTunnelName}
          onOpenWireGuardApp={onOpenWireGuardApp}
          appLockSettings={appLockSettings}
          onChangeAppLockSettings={onChangeAppLockSettings}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'editor') {
    return (
      <AnimatedScreenWrapper keyId="settings-editor">
        <EditorSettingsSubScreen
          onBack={() => setCurrentSubScreen(null)}
          editorSettings={editorSettings}
          onChangeEditorSettings={onChangeEditorSettings}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'tags') {
    return (
      <AnimatedScreenWrapper keyId="settings-tags">
        <TagsSettingsSubScreen
          memos={memos}
          onBack={() => setCurrentSubScreen(null)}
          onSelectTagFilter={(tag) => {
            setCurrentSubScreen(null);
            if (onSelectTagFilter) onSelectTagFilter(tag);
          }}
          onRenameTag={onRenameTag}
          onDeleteTag={onDeleteTag}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'export') {
    return (
      <AnimatedScreenWrapper keyId="settings-export">
        <ExportSettingsSubScreen
          memos={memos}
          username={displayName}
          serverUrl={serverUrl}
          onBack={() => setCurrentSubScreen(null)}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'admin_members') {
    return (
      <AnimatedScreenWrapper keyId="settings-admin-members">
        <AdminMembersScreen
          serverUrl={serverUrl}
          accessToken={accessToken}
          onBack={() => setCurrentSubScreen(null)}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'admin_system') {
    return (
      <AnimatedScreenWrapper keyId="settings-admin-system">
        <AdminSystemScreen
          serverUrl={serverUrl}
          accessToken={accessToken}
          serverVersion={serverVersion}
          memos={memos}
          pendingCount={pendingCount}
          activeServerLabel={activeServerLabel}
          autoSyncEnabled={autoSyncEnabled}
          syncIntervalSeconds={syncIntervalSeconds}
          appLockSettings={appLockSettings}
          wireGuardEnabled={wireGuardEnabled}
          vpnActive={vpnActive}
          onBack={() => setCurrentSubScreen(null)}
        />
      </AnimatedScreenWrapper>
    );
  }

  if (currentSubScreen === 'admin_sso') {
    return (
      <AnimatedScreenWrapper keyId="settings-admin-sso">
        <AdminSsoScreen
          serverUrl={serverUrl}
          accessToken={accessToken}
          onBack={() => setCurrentSubScreen(null)}
        />
      </AnimatedScreenWrapper>
    );
  }

  const rowIconStyle = {
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
  };

  const generalItems = [
    { id: 'account', label: t('settings.account'), Icon: User },
    { id: 'access_tokens', label: t('settings.accessTokens'), Icon: Key },
    { id: 'app', label: t('settings.app'), Icon: SettingsIcon },
    { id: 'editor', label: t('settings.editor'), Icon: SquarePen },
    { id: 'tags', label: t('settings.tags'), Icon: Hash },
    { id: 'export', label: t('settings.export'), Icon: Download },
  ];

  const adminItems = [
    { id: 'admin_members', label: t('settings.members'), Icon: Users },
    { id: 'admin_system', label: t('settings.system'), Icon: Sliders },
    { id: 'admin_sso', label: t('settings.sso'), Icon: KeyRound },
  ];

  return (
    <AnimatedScreenWrapper keyId="settings-main" style={{ backgroundColor: colors.background }}>
      <ScrollView className="flex-1 px-4 pt-3 pb-8" keyboardShouldPersistTaps="handled">
        {/* Profile Summary Card */}
        <TouchableOpacity
          onPress={() => setCurrentSubScreen('account')}
          activeOpacity={0.8}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.borderSoft,
            borderWidth: 1,
            borderRadius: 20,
          }}
          className="p-4 mb-4 flex-row items-center justify-between"
        >
          <View
            style={{ gap: 12, flex: 1, paddingRight: 8 }}
            className="flex-row items-center"
          >
            <UserAvatar
              avatarUrl={avatarUrl}
              name={displayName}
              size={46}
              accessToken={accessToken}
            />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: colors.foreground }} className="text-base font-bold">
                {displayName}
              </Text>
              <View style={{ gap: 6 }} className="flex-row items-center mt-0.5">
                {usernameHandle ? (
                  <>
                    <Text style={{ color: colors.mutedForeground }} className="text-xs">{usernameHandle}</Text>
                    <Text style={{ color: colors.subtleForeground }} className="text-xs">•</Text>
                  </>
                ) : null}
                <View
                  style={{
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                    borderWidth: 1,
                    borderRadius: 999,
                  }}
                  className="px-2 py-0.5"
                >
                  <Text style={{ color: colors.tag }} className="text-[10px] font-bold">
                    {userRole}
                  </Text>
                </View>
              </View>
            </View>
          </View>
          <ChevronRight size={18} color={colors.subtleForeground} />
        </TouchableOpacity>

        {/* SEKTION 1: ALLGEMEINES */}
        <View className="mb-4">
          <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold uppercase tracking-wider mb-2 px-1">
            {t('settings.general')}
          </Text>

          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.borderSoft,
              borderWidth: 1,
              borderRadius: 20,
            }}
            className="overflow-hidden"
          >
            {generalItems.map(({ id, label, Icon }, idx) => (
              <TouchableOpacity
                key={id}
                onPress={() => setCurrentSubScreen(id)}
                activeOpacity={0.7}
                style={
                  idx < generalItems.length - 1
                    ? { borderBottomWidth: 1, borderBottomColor: colors.border }
                    : undefined
                }
                className="flex-row items-center justify-between p-3.5"
              >
                <View style={{ gap: 12 }} className="flex-row items-center">
                  <View style={rowIconStyle} className="w-8 h-8 rounded-lg items-center justify-center">
                    <Icon size={16} color={colors.foreground} />
                  </View>
                  <Text style={{ color: colors.foreground }} className="text-sm font-semibold">{label}</Text>
                </View>
                <ChevronRight size={17} color={colors.subtleForeground} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* SEKTION 2: ADMINISTRATION (only live API-backed screens) */}
        {isAdminOrHost && (
          <View className="mb-6">
            <View className="flex-row items-center justify-between mb-2 px-1">
              <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold uppercase tracking-wider">
                {t('settings.admin')}
              </Text>
              <View style={{ gap: 4 }} className="flex-row items-center">
                <Shield size={12} color={colors.primary} />
                <Text style={{ color: colors.primary }} className="text-[11px] font-bold">{userRole}</Text>
              </View>
            </View>

            <View
              style={{
                backgroundColor: colors.card,
                borderColor: colors.borderSoft,
                borderWidth: 1,
                borderRadius: 20,
              }}
              className="overflow-hidden"
            >
              {adminItems.map(({ id, label, Icon }, idx) => (
                <TouchableOpacity
                  key={id}
                  onPress={() => setCurrentSubScreen(id)}
                  activeOpacity={0.7}
                  style={
                    idx < adminItems.length - 1
                      ? { borderBottomWidth: 1, borderBottomColor: colors.border }
                      : undefined
                  }
                  className="flex-row items-center justify-between p-3.5"
                >
                  <View style={{ gap: 12 }} className="flex-row items-center">
                    <View style={rowIconStyle} className="w-8 h-8 rounded-lg items-center justify-center">
                      <Icon size={16} color={colors.foreground} />
                    </View>
                    <Text style={{ color: colors.foreground }} className="text-sm font-semibold">{label}</Text>
                  </View>
                  <ChevronRight size={17} color={colors.subtleForeground} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {/* Footer: Version Info */}
        <View style={{ borderTopWidth: 1, borderTopColor: colors.card }} className="items-center justify-center py-6">
          <Text style={{ color: colors.subtleForeground }} className="text-xs font-medium">
            {t('settings.versionLabel', { version: serverVersion ? `v${String(serverVersion).replace(/^v/i, '')}` : 'v0.24.0' })}
          </Text>
        </View>
      </ScrollView>
    </AnimatedScreenWrapper>
  );
}

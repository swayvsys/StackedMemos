import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import {
  ChevronLeft,
  Key,
  Globe,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Server,
  User,
  Plus,
  Trash2,
  Check,
} from 'lucide-react-native';
import UserAvatar from '../../components/UserAvatar';
import { validateAuthentication } from '../../services/api';
import { deriveProfileLabel } from '../../services/storage';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function AccountSettingsSubScreen({
  serverUrl: initialServerUrl,
  accessToken: initialAccessToken,
  userProfile,
  onSave,
  onUpdateProfile,
  onLogout,
  onBack,
  serverProfiles = [],
  activeProfileId = '',
  onSwitchProfile,
  onAddProfile,
  onDeleteProfile,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [serverUrl, setServerUrl] = useState(initialServerUrl || '');
  const [accessToken, setAccessToken] = useState(initialAccessToken || '');
  const [showToken, setShowToken] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Editable profile fields
  const [profileDisplayName, setProfileDisplayName] = useState(
    userProfile?.displayName || userProfile?.nickname || userProfile?.username || ''
  );
  const [profileDescription, setProfileDescription] = useState(
    userProfile?.description || ''
  );
  const [profileEmail, setProfileEmail] = useState(userProfile?.email || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  // Add Server Profile form state
  const [showAddServer, setShowAddServer] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newToken, setNewToken] = useState('');
  const [newWgTunnel, setNewWgTunnel] = useState('');
  const [isAddingServer, setIsAddingServer] = useState(false);
  const [addServerError, setAddServerError] = useState('');

  const handleAddServer = async () => {
    if (!onAddProfile || isAddingServer) return;
    const cleanUrl = newUrl.trim();
    const cleanToken = newToken.trim();
    if (!cleanUrl || !cleanToken) {
      setAddServerError(t('account.missingFields'));
      return;
    }
    setIsAddingServer(true);
    setAddServerError('');
    try {
      const res = await validateAuthentication({
        serverUrl: cleanUrl,
        accessToken: cleanToken,
      });
      if (!res.ok) {
        setAddServerError(res.error || t('onboarding.connectFailed'));
        return;
      }
      await onAddProfile({
        label: newLabel.trim() || deriveProfileLabel(cleanUrl),
        serverUrl: cleanUrl,
        accessToken: cleanToken,
        wireGuardTunnelName: newWgTunnel.trim(),
        username: res.user?.displayName || 'User',
        userProfile: res.user || null,
      });
      setNewLabel('');
      setNewUrl('');
      setNewToken('');
      setNewWgTunnel('');
      setShowAddServer(false);
    } catch (e) {
      setAddServerError(e?.message || t('onboarding.connectFailed'));
    } finally {
      setIsAddingServer(false);
    }
  };

  const handleConfirmDeleteProfile = (profile) => {
    if (!onDeleteProfile || !profile) return;
    Alert.alert(
      t('servers.deleteTitle'),
      t('servers.deleteBody', { label: profile.label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.remove'),
          style: 'destructive',
          onPress: () => onDeleteProfile(profile.id),
        },
      ]
    );
  };

  useEffect(() => {
    setServerUrl(initialServerUrl || '');
    setAccessToken(initialAccessToken || '');
  }, [initialServerUrl, initialAccessToken]);

  const handleSaveProfile = async () => {
    if (!onUpdateProfile || isSavingProfile) return;
    if (!profileDisplayName.trim()) {
      Alert.alert(t('common.notice'), t('account.emptyDisplayName'));
      return;
    }
    setIsSavingProfile(true);
    try {
      const ok = await onUpdateProfile({
        displayName: profileDisplayName.trim(),
        description: profileDescription.trim(),
        email: profileEmail.trim(),
      });
      if (ok) {
        setProfileSaved(true);
        setTimeout(() => setProfileSaved(false), 2500);
      }
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleTest = async () => {
    if (!serverUrl.trim() || !accessToken.trim()) {
      setTestResult({ ok: false, message: t('account.missingFields') });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await validateAuthentication({
        serverUrl: serverUrl.trim(),
        accessToken: accessToken.trim(),
      });
      if (res.ok) {
        setTestResult({ ok: true, message: res.message, user: res.user });
      } else {
        setTestResult({ ok: false, message: res.error });
      }
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    const updatedUser = testResult?.ok && testResult?.user ? testResult.user : userProfile;
    await onSave({
      serverUrl: serverUrl.trim(),
      accessToken: accessToken.trim(),
      userProfile: updatedUser,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleConfirmLogout = () => {
    Alert.alert(
      t('account.logoutTitle'),
      t('account.logoutBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('account.logoutConfirm'), style: 'destructive', onPress: onLogout },
      ]
    );
  };

  const avatarUrl = userProfile?.avatarUrl || '';
  const displayName =
    userProfile?.displayName ||
    userProfile?.nickname ||
    userProfile?.username ||
    t('common.user');
  const usernameHandle = userProfile?.username ? `@${userProfile.username}` : '';

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1"
      style={{ flex: 1, backgroundColor: colors.background }}
    >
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
          <Text style={{ color: colors.foreground }} className="text-base font-bold">{t('account.title')}</Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('account.subtitle')}</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-4" keyboardShouldPersistTaps="handled">
        {/* Profile Card */}
        <View
          style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
          className="rounded-2xl p-5 mb-4 shadow-sm items-center"
        >
          <UserAvatar
            avatarUrl={avatarUrl}
            name={displayName}
            size={58}
            accessToken={accessToken}
          />
          <Text style={{ color: colors.foreground }} className="text-base font-bold text-center mt-3">
            {displayName}
          </Text>
          <View style={{ gap: 6 }} className="flex-row items-center mt-0.5">
            {usernameHandle ? (
              <>
                <Text style={{ color: colors.mutedForeground }} className="text-xs">{usernameHandle}</Text>
                <Text style={{ color: colors.subtleForeground }} className="text-xs">•</Text>
              </>
            ) : null}
            <Text style={{ color: colors.primary }} className="text-xs font-semibold">
              {userProfile?.role || 'HOST'}
            </Text>
          </View>
          {userProfile?.email ? (
            <Text style={{ color: colors.mutedForeground }} className="text-xs mt-1">{userProfile.email}</Text>
          ) : null}
        </View>

        {/* Editable Profile Card */}
        {onUpdateProfile && (
          <View
            style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
            className="rounded-2xl p-4 mb-4 shadow-sm"
          >
            <View style={{ gap: 8 }} className="flex-row items-center mb-3">
              <User size={15} color={colors.primary} />
              <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider">
                {t('account.editProfileTitle')}
              </Text>
            </View>

            <View className="mb-3">
              <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold mb-1.5">
                {t('account.displayName')}
              </Text>
              <TextInput
                value={profileDisplayName}
                onChangeText={setProfileDisplayName}
                placeholder={t('account.displayNamePlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                style={{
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
            </View>

            <View className="mb-3">
              <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold mb-1.5">
                {t('account.bio')}
              </Text>
              <TextInput
                value={profileDescription}
                onChangeText={setProfileDescription}
                placeholder={t('account.bioPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                multiline
                style={{
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  color: colors.foreground,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 13,
                  minHeight: 60,
                  textAlignVertical: 'top',
                }}
              />
            </View>

            <View className="mb-4">
              <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold mb-1.5">
                {t('account.email')}
              </Text>
              <TextInput
                value={profileEmail}
                onChangeText={setProfileEmail}
                placeholder={t('account.emailPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={{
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
            </View>

            <TouchableOpacity
              onPress={handleSaveProfile}
              disabled={isSavingProfile}
              activeOpacity={0.8}
              style={{
                backgroundColor: profileSaved ? colors.successSoft : colors.primary,
                borderColor: profileSaved ? colors.successBorder : colors.primary,
                borderWidth: 1,
                borderRadius: 14,
                gap: 8,
              }}
              className="py-3 px-4 items-center justify-center flex-row"
            >
              {isSavingProfile ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : profileSaved ? (
                <>
                  <CheckCircle2 size={16} color={colors.success} />
                  <Text style={{ color: colors.success }} className="text-xs font-bold">
                    {t('account.profileSaved')}
                  </Text>
                </>
              ) : (
                <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
                  {t('account.saveProfile')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Server & Token Form */}
        <View
          style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
          className="rounded-2xl p-4 mb-4 shadow-sm"
        >
          <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider mb-3">
            {t('account.serverFormTitle')}
          </Text>

          {/* Server-URL Input */}
          <View className="mb-4">
            <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold mb-1.5">{t('account.serverUrl')}</Text>
            <View
              style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }}
              className="flex-row items-center px-3 py-2.5 rounded-xl"
            >
              <Globe size={16} color={colors.subtleForeground} />
              <TextInput
                value={serverUrl}
                onChangeText={setServerUrl}
                placeholder="https://memos.example.com"
                placeholderTextColor={colors.subtleForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ color: colors.foreground }}
                className="flex-1 ml-2.5 text-sm p-0"
              />
            </View>
          </View>

          {/* Access Token Input */}
          <View className="mb-4">
            <Text style={{ color: colors.mutedForeground }} className="text-xs font-semibold mb-1.5">{t('account.accessToken')}</Text>
            <View
              style={{ backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }}
              className="flex-row items-center px-3 py-2.5 rounded-xl"
            >
              <Key size={16} color={colors.subtleForeground} />
              <TextInput
                value={accessToken}
                onChangeText={setAccessToken}
                placeholder="memos_pat_..."
                placeholderTextColor={colors.subtleForeground}
                secureTextEntry={!showToken}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ color: colors.foreground }}
                className="flex-1 ml-2.5 text-sm p-0 font-mono"
              />
              <TouchableOpacity
                onPress={() => setShowToken(!showToken)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {showToken ? (
                  <EyeOff size={18} color={colors.mutedForeground} />
                ) : (
                  <Eye size={18} color={colors.mutedForeground} />
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Test Connection */}
          <TouchableOpacity
            onPress={handleTest}
            disabled={isTesting}
            activeOpacity={0.7}
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="flex-row items-center justify-center rounded-xl py-2.5 px-4 mb-2"
          >
            {isTesting ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <View style={{ gap: 8 }} className="flex-row items-center">
                <Server size={15} color={colors.primary} />
                <Text style={{ color: colors.primary }} className="text-xs font-semibold">
                  {t('account.testBtn')}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {testResult && (
            <View
              style={{ gap: 8 }}
              className={`p-3 rounded-xl border flex-row items-start mt-1 mb-2 ${
                testResult.ok ? 'bg-emerald-950/40 border-emerald-800/60' : 'bg-red-950/40 border-red-800/60'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 size={16} color={colors.success} />
              ) : (
                <AlertCircle size={16} color={colors.destructive} />
              )}
              <Text className={`flex-1 text-xs ${testResult.ok ? 'text-emerald-300' : 'text-red-300'}`}>
                {testResult.message}
              </Text>
            </View>
          )}

          {/* Save Button */}
          <TouchableOpacity
            onPress={handleSave}
            activeOpacity={0.8}
            style={{ backgroundColor: colors.primary, borderRadius: 14, gap: 8 }}
            className="py-3.5 px-4 items-center justify-center mt-2 flex-row"
          >
            {savedSuccess ? (
              <>
                <CheckCircle2 size={17} color={colors.primaryForeground} />
                <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
                  {t('account.saved')}
                </Text>
              </>
            ) : (
              <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
                {t('account.saveBtn')}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Server Profiles Card (Multi-Server Switching) */}
        {onAddProfile && (
          <View
            style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
            className="rounded-2xl p-4 mb-4 shadow-sm"
          >
            <View className="flex-row items-center justify-between mb-1.5">
              <View style={{ gap: 8 }} className="flex-row items-center">
                <Server size={15} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider">
                  {t('servers.title')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setShowAddServer((prev) => !prev);
                  setAddServerError('');
                }}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: colors.primarySoft,
                  borderColor: colors.primaryBorder,
                  borderWidth: 1,
                }}
              >
                <Plus size={12} color={colors.primary} />
                <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                  {t('servers.addBtn')}
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={{ color: colors.mutedForeground }} className="text-xs mb-3 leading-5">
              {t('servers.desc')}
            </Text>

            {serverProfiles.map((profile) => {
              const isActive = profile.id === activeProfileId;
              return (
                <View
                  key={profile.id}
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
                  <TouchableOpacity
                    onPress={() => !isActive && onSwitchProfile?.(profile.id)}
                    disabled={isActive}
                    activeOpacity={0.75}
                    style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: isActive ? colors.success : colors.subtleForeground,
                      }}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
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
                  </TouchableOpacity>

                  {isActive ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 8 }}>
                      <Check size={14} color={colors.success} />
                      <Text style={{ color: colors.success, fontSize: 10, fontWeight: '700' }}>
                        {t('servers.active')}
                      </Text>
                    </View>
                  ) : (
                    onDeleteProfile && (
                      <TouchableOpacity
                        onPress={() => handleConfirmDeleteProfile(profile)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        style={{ marginLeft: 8, padding: 4 }}
                      >
                        <Trash2 size={15} color={colors.destructive} />
                      </TouchableOpacity>
                    )
                  )}
                </View>
              );
            })}

            {showAddServer && (
              <View
                style={{
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  padding: 12,
                  marginTop: 4,
                  gap: 8,
                }}
              >
                <TextInput
                  value={newLabel}
                  onChangeText={setNewLabel}
                  placeholder={`${t('servers.labelField')} (${t('servers.labelPlaceholder')})`}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    color: colors.foreground,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                  }}
                />
                <TextInput
                  value={newUrl}
                  onChangeText={setNewUrl}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  placeholder={t('onboarding.serverUrlPlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    color: colors.foreground,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                  }}
                />
                <TextInput
                  value={newToken}
                  onChangeText={setNewToken}
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  placeholder={t('onboarding.tokenPlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    color: colors.foreground,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                  }}
                />
                <TextInput
                  value={newWgTunnel}
                  onChangeText={setNewWgTunnel}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('servers.wgField')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 10,
                    color: colors.foreground,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    fontSize: 12,
                  }}
                />
                {addServerError ? (
                  <Text style={{ color: colors.destructive, fontSize: 11 }}>{addServerError}</Text>
                ) : null}
                <TouchableOpacity
                  onPress={handleAddServer}
                  disabled={isAddingServer}
                  activeOpacity={0.8}
                  style={{
                    backgroundColor: colors.primary,
                    borderRadius: 10,
                    paddingVertical: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isAddingServer ? (
                    <ActivityIndicator size="small" color={colors.primaryForeground} />
                  ) : (
                    <Text style={{ color: colors.primaryForeground, fontSize: 12, fontWeight: '700' }}>
                      {t('servers.testAndAdd')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Logout Button */}
        <TouchableOpacity
          onPress={handleConfirmLogout}
          activeOpacity={0.7}
          style={{ gap: 8 }}
          className="flex-row items-center justify-center p-3 rounded-xl bg-red-950/30 border border-red-800/50 mb-8"
        >
          <LogOut size={16} color={colors.destructive} />
          <Text className="text-xs font-semibold text-red-300">
            {t('account.logoutBtn')}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {
  Key,
  Globe,
  Eye,
  EyeOff,
  AlertCircle,
  Shield,
  ArrowRight,
} from 'lucide-react-native';
import { validateAuthentication } from '../services/api';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function OnboardingScreen({ initialServerUrl, initialToken, onConnectSuccess }) {
  const { colors } = useTheme();
  const { t, language, setLanguage, languages } = useI18n();
  const [serverUrl, setServerUrl] = useState(initialServerUrl || '');
  const [accessToken, setAccessToken] = useState(initialToken || '');
  const [showToken, setShowToken] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const handleConnect = async () => {
    setErrorMessage(null);

    if (!serverUrl.trim()) {
      setErrorMessage(t('onboarding.missingUrl'));
      return;
    }
    if (!accessToken.trim()) {
      setErrorMessage(t('onboarding.missingToken'));
      return;
    }

    setIsLoading(true);

    try {
      const res = await validateAuthentication({
        serverUrl: serverUrl.trim(),
        accessToken: accessToken.trim(),
      });

      if (!res.ok) {
        setErrorMessage(res.error || t('onboarding.authFailed'));
        setIsLoading(false);
        return;
      }

      await onConnectSuccess({
        serverUrl: serverUrl.trim(),
        accessToken: accessToken.trim(),
        user: res.user,
        serverVersion: res.serverVersion || '',
      });
    } catch (err) {
      setErrorMessage(err.message || t('onboarding.connectFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1"
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        className="px-6 py-8"
        keyboardShouldPersistTaps="handled"
      >
        {/* Top-right compact EN / DE switcher */}
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 8, gap: 6 }}>
          {languages.map((lang) => {
            const active = language === lang.id;
            return (
              <TouchableOpacity
                key={lang.id}
                onPress={() => setLanguage(lang.id)}
                activeOpacity={0.75}
                style={{
                  backgroundColor: active ? colors.primarySoft : colors.card,
                  borderColor: active ? colors.primary : colors.border,
                  borderWidth: 1,
                  borderRadius: 999,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                }}
              >
                <Text
                  style={{
                    color: active ? colors.primary : colors.mutedForeground,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  {lang.id.toUpperCase()}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Header Hero */}
        <View className="items-center mb-8">
          <View
            style={{
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="w-20 h-20 rounded-3xl items-center justify-center mb-4 shadow-lg"
          >
            <Globe size={34} color={colors.primary} />
          </View>
          <Text style={{ color: colors.foreground }} className="text-2xl font-extrabold tracking-tight text-center">
            {t('onboarding.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs mt-1.5 text-center max-w-[280px]">
            {t('onboarding.subtitle')}
          </Text>
        </View>

        {/* Card Container */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-5 mb-5 shadow-xl"
        >
          {/* Server URL field */}
          <View className="mb-4">
            <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider mb-2">
              {t('onboarding.serverUrl')}
            </Text>
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="flex-row items-center px-3.5 py-3 rounded-xl"
            >
              <Globe size={18} color={colors.subtleForeground} />
              <TextInput
                value={serverUrl}
                onChangeText={(text) => {
                  setServerUrl(text);
                  setErrorMessage(null);
                }}
                placeholder={t('onboarding.serverUrlPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={{ color: colors.foreground }}
                className="flex-1 ml-2.5 text-sm p-0"
              />
            </View>
            <Text style={{ color: colors.mutedForeground }} className="text-[11px] mt-1.5 ml-1">
              {t('onboarding.serverUrlHint')}
            </Text>
          </View>

          {/* Access Token field */}
          <View className="mb-5">
            <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider mb-2">
              {t('onboarding.token')}
            </Text>
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="flex-row items-center px-3.5 py-3 rounded-xl"
            >
              <Key size={18} color={colors.subtleForeground} />
              <TextInput
                value={accessToken}
                onChangeText={(text) => {
                  setAccessToken(text);
                  setErrorMessage(null);
                }}
                placeholder={t('onboarding.tokenPlaceholder')}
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
            <Text style={{ color: colors.mutedForeground }} className="text-[11px] mt-1.5 ml-1">
              {t('onboarding.tokenHint')}
            </Text>
          </View>

          {/* Error Banner */}
          {errorMessage && (
            <View className="mb-4 p-3.5 rounded-xl bg-red-950/50 border border-red-800/80 flex-row items-start space-x-2.5">
              <AlertCircle size={18} color={colors.destructive} className="mt-0.5" />
              <Text className="flex-1 text-xs text-red-300 leading-4">
                {errorMessage}
              </Text>
            </View>
          )}

          {/* Submit Button */}
          <TouchableOpacity
            onPress={handleConnect}
            disabled={isLoading}
            activeOpacity={0.85}
            style={{ backgroundColor: colors.primary, borderRadius: 14, gap: 8 }}
            className="py-3.5 px-4 items-center justify-center flex-row"
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={colors.primaryForeground} />
            ) : (
              <>
                <Text style={{ color: colors.primaryForeground }} className="text-sm font-bold">
                  {t('onboarding.connect')}
                </Text>
                <ArrowRight size={16} color={colors.primaryForeground} />
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* How-To Info Box */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.borderSoft,
            borderWidth: 1,
            borderRadius: 20,
          }}
          className="p-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-2">
            <Shield size={16} color={colors.primary} />
            <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
              {t('onboarding.howToTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs leading-5">
            {t('onboarding.howToStep1')}{'\n'}
            {t('onboarding.howToStep2Prefix')}<Text style={{ color: colors.foreground }} className="font-semibold">{t('onboarding.howToStep2Path')}</Text>{'\n'}
            {t('onboarding.howToStep3Prefix')}<Text style={{ color: colors.tag }} className="font-semibold">{t('onboarding.howToStep3Action')}</Text>{t('onboarding.howToStep3Suffix')}<Text style={{ color: colors.foreground }} className="font-mono">memos_pat_</Text>){'\n'}
            {t('onboarding.howToStep4')}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

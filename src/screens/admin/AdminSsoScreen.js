import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { ChevronLeft, KeyRound, Shield, RefreshCw, CheckCircle2 } from 'lucide-react-native';
import { fetchAdminIdentityProviders } from '../../services/api';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function AdminSsoScreen({ serverUrl, accessToken, onBack }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [providers, setProviders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadProviders = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAdminIdentityProviders({ serverUrl, accessToken });
      setProviders(list);
    } catch (err) {
      setError(err.message || t('admin.ssoError'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [serverUrl, accessToken]);

  useEffect(() => {
    loadProviders(true);
  }, [loadProviders]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadProviders(false);
  };

  return (
    <View style={{ backgroundColor: colors.background }} className="flex-1">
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
          <Text style={{ color: colors.foreground }} className="text-base font-bold">{t('admin.ssoTitle')}</Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.ssoSubtitle')}</Text>
        </View>
        <TouchableOpacity
          onPress={() => loadProviders(true)}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="w-8 h-8 rounded-lg items-center justify-center"
        >
          <RefreshCw size={14} color={colors.foreground} />
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center p-6">
          <View className="p-4 rounded-2xl bg-red-950/40 border border-red-800/60 max-w-sm w-full items-center">
            <Shield size={28} color={colors.destructive} />
            <Text className="text-sm font-bold text-red-300 mt-2 text-center">
              {t('admin.ssoFetchFailed')}
            </Text>
            <Text className="text-xs text-red-400 mt-1 text-center leading-4">
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => loadProviders(true)}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="mt-4 px-4 py-2 rounded-lg"
            >
              <Text style={{ color: colors.foreground }} className="text-xs font-semibold">{t('common.retry')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={providers}
          keyExtractor={(item) => String(item.id || item.name)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, paddingTop: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <View
              style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
              className="rounded-2xl p-4 mb-4"
            >
              <View className="flex-row items-center space-x-2 mb-1.5">
                <KeyRound size={17} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                  {t('admin.ssoCardTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-5">
                {t('admin.ssoCardDesc')}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View
              style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
              className="rounded-2xl p-4 mb-3 shadow-sm"
            >
              <View className="flex-row items-center justify-between mb-2">
                <View className="flex-row items-center space-x-2">
                  <View
                    style={{
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                    }}
                    className="w-8 h-8 rounded-lg items-center justify-center"
                  >
                    <KeyRound size={16} color={colors.primary} />
                  </View>
                  <View>
                    <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                      {item.name}
                    </Text>
                    <Text style={{ color: colors.mutedForeground }} className="text-xs">{item.type}</Text>
                  </View>
                </View>

                <View className="bg-emerald-950/60 border border-emerald-700/60 px-2 py-0.5 rounded-md flex-row items-center space-x-1">
                  <CheckCircle2 size={11} color={colors.success} />
                  <Text className="text-[10px] font-bold text-emerald-400">{t('common.active')}</Text>
                </View>
              </View>

              {item.clientId ? (
                <View
                  style={{ borderTopWidth: 1, borderTopColor: colors.border }}
                  className="mt-2 pt-2"
                >
                  <Text style={{ color: colors.subtleForeground }} className="text-[11px]">Client ID:</Text>
                  <Text numberOfLines={1} style={{ color: colors.mutedForeground }} className="text-xs font-mono">
                    {item.clientId}
                  </Text>
                </View>
              ) : null}
            </View>
          )}
          ListEmptyComponent={
            <View
              style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
              className="rounded-2xl p-6 items-center"
            >
              <KeyRound size={28} color={colors.subtleForeground} className="mb-2" />
              <Text style={{ color: colors.foreground }} className="text-sm font-semibold text-center">
                {t('admin.ssoEmptyTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs text-center mt-1 max-w-[260px] leading-4">
                {t('admin.ssoEmptyBody')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

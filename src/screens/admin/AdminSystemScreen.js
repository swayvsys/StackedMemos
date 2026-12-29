import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { ChevronLeft, Server, Cpu, Clock, CheckCircle2, RefreshCw, AlertCircle } from 'lucide-react-native';
import { fetchAdminSystemInfo } from '../../services/api';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function AdminSystemScreen({ serverUrl, accessToken, onBack }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [systemInfo, setSystemInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadInfo = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAdminSystemInfo({ serverUrl, accessToken });
      setSystemInfo(data);
    } catch (err) {
      setError(err.message || t('admin.systemError'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [serverUrl, accessToken]);

  useEffect(() => {
    loadInfo(true);
  }, [loadInfo]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadInfo(false);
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
          <Text style={{ color: colors.foreground }} className="text-base font-bold">{t('admin.systemTitle')}</Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemSubtitle')}</Text>
        </View>
        <TouchableOpacity
          onPress={() => loadInfo(true)}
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
            <AlertCircle size={28} color={colors.destructive} />
            <Text className="text-sm font-bold text-red-300 mt-2 text-center">
              {t('admin.systemFetchFailed')}
            </Text>
            <Text className="text-xs text-red-400 mt-1 text-center leading-4">
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => loadInfo(true)}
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
        <ScrollView
          className="flex-1 px-4 py-4"
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
        >
          {/* Status Hero Card */}
          <View
            style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
            className="rounded-2xl p-4 mb-4 shadow-sm"
          >
            <View className="flex-row items-center justify-between mb-3">
              <View className="flex-row items-center space-x-2">
                <CheckCircle2 size={18} color={colors.success} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">{t('admin.systemOnline')}</Text>
              </View>
              <View className="bg-emerald-950/60 border border-emerald-700/60 px-2 py-0.5 rounded-md">
                <Text className="text-[10px] font-bold text-emerald-400">{t('common.active')}</Text>
              </View>
            </View>

            <View
              style={{ borderTopWidth: 1, borderTopColor: colors.border }}
              className="pt-2 space-y-2"
            >
              <View className="flex-row justify-between">
                <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemVersion')}</Text>
                <Text style={{ color: colors.primary }} className="text-xs font-mono font-semibold">
                  {systemInfo?.version || 'v0.24.0'}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemMode')}</Text>
                <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                  {systemInfo?.mode || 'Production'}
                </Text>
              </View>
              <View className="flex-row justify-between">
                <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemHost')}</Text>
                <Text numberOfLines={1} style={{ color: colors.mutedForeground }} className="text-xs font-mono max-w-[200px]">
                  {serverUrl}
                </Text>
              </View>
            </View>
          </View>

          {/* Details Card */}
          <View
            style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
            className="rounded-2xl p-4 mb-4 shadow-sm"
          >
            <Text style={{ color: colors.foreground }} className="text-xs font-bold uppercase tracking-wider mb-3">
              {t('admin.systemEnvTitle')}
            </Text>

            <View className="space-y-3">
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Clock size={15} color={colors.subtleForeground} />
                  <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemTime')}</Text>
                </View>
                <Text style={{ color: colors.foreground }} className="text-xs font-mono">
                  {new Date().toLocaleTimeString()}
                </Text>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Cpu size={15} color={colors.subtleForeground} />
                  <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemApi')}</Text>
                </View>
                <Text style={{ color: colors.foreground }} className="text-xs font-mono">
                  REST v1 / gRPC
                </Text>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center space-x-2">
                  <Server size={15} color={colors.subtleForeground} />
                  <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.systemBuild')}</Text>
                </View>
                <Text style={{ color: colors.foreground }} className="text-xs font-mono">
                  Expo SDK 58 (Mobile)
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

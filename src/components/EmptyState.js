import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { AlertCircle, RefreshCw, Settings, FileEdit, Server } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function EmptyState({
  isConfigured,
  error,
  onOpenSettings,
  onRetry,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();

  if (error) {
    return (
      <View className="flex-1 items-center justify-center p-8">
        <View
          style={{
            backgroundColor: 'rgba(229, 84, 84, 0.14)',
            borderColor: 'rgba(229, 84, 84, 0.4)',
            borderWidth: 1,
          }}
          className="w-16 h-16 rounded-2xl items-center justify-center mb-4"
        >
          <AlertCircle size={28} color={colors.destructive} />
        </View>
        <Text style={{ color: colors.foreground }} className="text-base font-bold mb-2 text-center">
          {t('empty.errorTitle')}
        </Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs text-center mb-6 leading-5">
          {error}
        </Text>
        <View style={{ gap: 10 }} className="flex-row items-center">
          {onRetry && (
            <TouchableOpacity
              onPress={onRetry}
              activeOpacity={0.7}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                gap: 6,
              }}
              className="px-4 py-2.5 rounded-xl flex-row items-center"
            >
              <RefreshCw size={15} color={colors.foreground} />
              <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                {t('common.retry')}
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onOpenSettings}
            activeOpacity={0.8}
            style={{ backgroundColor: colors.primary, borderRadius: 999, gap: 6 }}
            className="px-4 py-2.5 flex-row items-center"
          >
            <Settings size={15} color={colors.primaryForeground} />
            <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
              {t('common.settings')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!isConfigured) {
    return (
      <View className="flex-1 items-center justify-center p-8">
        <View
          style={{
            backgroundColor: colors.primarySoftStrong,
            borderColor: colors.primary,
            borderWidth: 1,
          }}
          className="w-16 h-16 rounded-2xl items-center justify-center mb-4"
        >
          <Server size={28} color={colors.primary} />
        </View>
        <Text style={{ color: colors.foreground }} className="text-base font-bold mb-2 text-center">
          {t('empty.configTitle')}
        </Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs text-center mb-6 leading-5">
          {t('empty.configBody')}
        </Text>
        <TouchableOpacity
          onPress={onOpenSettings}
          activeOpacity={0.85}
          style={{ backgroundColor: colors.primary, borderRadius: 999, gap: 8 }}
          className="px-5 py-3 flex-row items-center"
        >
          <Settings size={16} color={colors.primaryForeground} />
          <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
            {t('empty.configAction')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View className="flex-1 items-center justify-center p-8">
      <View
        style={{
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
        }}
        className="w-14 h-14 rounded-2xl items-center justify-center mb-3"
      >
        <FileEdit size={24} color={colors.subtleForeground} />
      </View>
      <Text style={{ color: colors.foreground }} className="text-sm font-semibold mb-1 text-center">
        {t('empty.noMemosTitle')}
      </Text>
      <Text style={{ color: colors.mutedForeground }} className="text-xs text-center leading-5 max-w-[240px]">
        {t('empty.noMemosBody')}
      </Text>
    </View>
  );
}

import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  ChevronLeft,
  Download,
  FileText,
  FileJson,
  Check,
} from 'lucide-react-native';
import { exportMemosToShareSheet } from '../../utils/exportHelper';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function ExportSettingsSubScreen({
  memos = [],
  username = '',
  serverUrl = '',
  onBack,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [lastExportLabel, setLastExportLabel] = useState('');

  const exportCount = useMemo(
    () =>
      memos.filter(
        (m) => m && (includeArchived || m.rowStatus !== 'ARCHIVED')
      ).length,
    [memos, includeArchived]
  );

  const archivedCount = useMemo(
    () => memos.filter((m) => m && m.rowStatus === 'ARCHIVED').length,
    [memos]
  );

  const handleExport = async (format) => {
    if (exportCount === 0) {
      Alert.alert(t('export.noneTitle'), t('export.noneBody'));
      return;
    }
    setExportingFormat(format);
    setLastExportLabel('');
    try {
      const res = await exportMemosToShareSheet({
        memos,
        format,
        includeArchived,
        username,
        serverUrl,
      });
      setLastExportLabel(t('export.created', { filename: res.filename, count: exportCount }));
    } catch (err) {
      Alert.alert(
        t('export.errorTitle'),
        err?.message || t('export.errorBody')
      );
    } finally {
      setExportingFormat(null);
    }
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
            {t('export.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">
            {t('export.subtitle')}
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-4">
        {/* Options Card */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4"
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text style={{ color: colors.foreground }} className="text-sm font-bold mb-1">
                {t('export.includeArchivedTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4">
                {t('export.includeArchivedDesc', {
                  count: exportCount,
                  label: exportCount === 1 ? t('common.memoSingular') : t('common.memoPlural'),
                  archivedSuffix: archivedCount > 0 ? t('export.archivedSuffix', { count: archivedCount }) : '',
                })}
              </Text>
            </View>
            <Switch
              value={includeArchived}
              onValueChange={setIncludeArchived}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={includeArchived ? colors.foreground : colors.mutedForeground}
            />
          </View>
        </View>

        {/* Markdown Export */}
        <TouchableOpacity
          onPress={() => handleExport('markdown')}
          disabled={Boolean(exportingFormat)}
          activeOpacity={0.75}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-3 flex-row items-center justify-between"
        >
          <View className="flex-row items-center flex-1 pr-3">
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="w-10 h-10 rounded-xl items-center justify-center mr-3"
            >
              <FileText size={19} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                {t('export.mdTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs mt-0.5 leading-4">
                {t('export.mdDesc')}
              </Text>
            </View>
          </View>
          {exportingFormat === 'markdown' ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Download size={18} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>

        {/* JSON Export */}
        <TouchableOpacity
          onPress={() => handleExport('json')}
          disabled={Boolean(exportingFormat)}
          activeOpacity={0.75}
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4 flex-row items-center justify-between"
        >
          <View className="flex-row items-center flex-1 pr-3">
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="w-10 h-10 rounded-xl items-center justify-center mr-3"
            >
              <FileJson size={19} color={colors.primary} />
            </View>
            <View className="flex-1">
              <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                {t('export.jsonTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs mt-0.5 leading-4">
                {t('export.jsonDesc')}
              </Text>
            </View>
          </View>
          {exportingFormat === 'json' ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <Download size={18} color={colors.mutedForeground} />
          )}
        </TouchableOpacity>

        {lastExportLabel ? (
          <View
            style={{
              backgroundColor: colors.successSoft,
              borderColor: colors.successBorder,
              borderWidth: 1,
              gap: 8,
            }}
            className="rounded-xl p-3 flex-row items-center"
          >
            <Check size={15} color={colors.success} />
            <Text style={{ color: colors.success }} className="text-xs font-semibold flex-1">
              {lastExportLabel}
            </Text>
          </View>
        ) : null}

        <Text style={{ color: colors.subtleForeground }} className="text-[11px] leading-4 mt-4 px-1">
          {t('export.note')}
        </Text>
      </ScrollView>
    </View>
  );
}

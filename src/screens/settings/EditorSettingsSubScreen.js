import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
} from 'react-native';
import {
  ChevronLeft,
  Lock,
  Users,
  Globe,
  Check,
  ExternalLink,
  ListTodo,
  Eye,
} from 'lucide-react-native';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';
import { DEFAULT_EDITOR_SETTINGS } from '../../services/storage';

const VISIBILITY_OPTIONS = [
  {
    id: 'PRIVATE',
    labelKey: 'editor.visPrivate',
    subtitleKey: 'editorSettings.visPrivateSub',
    Icon: Lock,
  },
  {
    id: 'PROTECTED',
    labelKey: 'editor.visProtected',
    subtitleKey: 'editorSettings.visProtectedSub',
    Icon: Users,
  },
  {
    id: 'PUBLIC',
    labelKey: 'editor.visPublic',
    subtitleKey: 'editorSettings.visPublicSub',
    Icon: Globe,
  },
];

const LINK_TAP_OPTIONS = [
  {
    id: 'open',
    labelKey: 'editorSettings.linkOpen',
    subtitleKey: 'editorSettings.linkOpenSub',
  },
  {
    id: 'ask',
    labelKey: 'editorSettings.linkAsk',
    subtitleKey: 'editorSettings.linkAskSub',
  },
];

export default function EditorSettingsSubScreen({
  onBack,
  editorSettings = DEFAULT_EDITOR_SETTINGS,
  onChangeEditorSettings,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const settings = { ...DEFAULT_EDITOR_SETTINGS, ...(editorSettings || {}) };

  const update = (partial) => {
    if (typeof onChangeEditorSettings === 'function') {
      onChangeEditorSettings(partial);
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
            {t('editorSettings.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">
            {t('editorSettings.subtitle')}
          </Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-4">
        {/* 1. Standard-Sichtbarkeit */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-1.5">
            <Lock size={16} color={colors.primary} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold">
              {t('editorSettings.visibilityTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4 mb-3">
            {t('editorSettings.visibilityDesc')}
          </Text>

          {VISIBILITY_OPTIONS.map((option, idx) => {
            const isSelected = settings.defaultVisibility === option.id;
            const ItemIcon = option.Icon;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => update({ defaultVisibility: option.id })}
                activeOpacity={0.75}
                style={{
                  backgroundColor: isSelected ? colors.background : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                  borderWidth: 1,
                  marginBottom: idx < VISIBILITY_OPTIONS.length - 1 ? 8 : 0,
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
                  <ItemIcon
                    size={15}
                    color={isSelected ? colors.primary : colors.mutedForeground}
                  />
                  <View className="flex-1 ml-2.5">
                    <Text
                      style={{
                        color: isSelected ? colors.foreground : colors.foregroundSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {t(option.labelKey)}
                    </Text>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] mt-0.5"
                    >
                      {t(option.subtitleKey)}
                    </Text>
                  </View>
                </View>
                {isSelected && <Check size={15} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 2. Link-Vorschaukarten */}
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
              <View style={{ gap: 8 }} className="flex-row items-center mb-1">
                <Eye size={16} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                  {t('editorSettings.previewsTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4">
                {t('editorSettings.previewsDesc')}
              </Text>
            </View>
            <Switch
              value={Boolean(settings.linkPreviewsEnabled)}
              onValueChange={(val) => update({ linkPreviewsEnabled: Boolean(val) })}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={settings.linkPreviewsEnabled ? colors.foreground : colors.mutedForeground}
            />
          </View>
        </View>

        {/* 3. Verhalten beim Antippen von Links */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-4"
        >
          <View style={{ gap: 8 }} className="flex-row items-center mb-1.5">
            <ExternalLink size={16} color={colors.primary} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold">
              {t('editorSettings.linkTapTitle')}
            </Text>
          </View>
          <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4 mb-3">
            {t('editorSettings.linkTapDesc')}
          </Text>

          {LINK_TAP_OPTIONS.map((option, idx) => {
            const isSelected = settings.linkTapBehavior === option.id;
            return (
              <TouchableOpacity
                key={option.id}
                onPress={() => update({ linkTapBehavior: option.id })}
                activeOpacity={0.75}
                style={{
                  backgroundColor: isSelected ? colors.background : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                  borderWidth: 1,
                  marginBottom: idx < LINK_TAP_OPTIONS.length - 1 ? 8 : 0,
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
                    <Text
                      style={{
                        color: isSelected ? colors.foreground : colors.foregroundSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {t(option.labelKey)}
                    </Text>
                    <Text
                      style={{ color: colors.mutedForeground }}
                      className="text-[11px] mt-0.5"
                    >
                      {t(option.subtitleKey)}
                    </Text>
                  </View>
                </View>
                {isSelected && <Check size={15} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 4. Automatische Listen-Fortsetzung */}
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="rounded-2xl p-4 mb-6"
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <View style={{ gap: 8 }} className="flex-row items-center mb-1">
                <ListTodo size={16} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-bold">
                  {t('editorSettings.listsTitle')}
                </Text>
              </View>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4">
                {t('editorSettings.listsDesc')}
              </Text>
            </View>
            <Switch
              value={Boolean(settings.autoListContinuation)}
              onValueChange={(val) => update({ autoListContinuation: Boolean(val) })}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={settings.autoListContinuation ? colors.foreground : colors.mutedForeground}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

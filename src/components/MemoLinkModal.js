import React, { useState, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import {
  Search,
  X,
  Link2,
  Layers,
  FileText,
  Lock,
  Users,
  Globe,
  Check,
} from 'lucide-react-native';
import { formatRelativeTime } from '../utils/formatDate';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function MemoLinkModal({
  visible,
  onClose,
  memos = [],
  onSelectMemo,
}) {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [isEmbed, setIsEmbed] = useState(true);

  // Reset search when modal opens or closes
  const handleClose = () => {
    setSearchQuery('');
    onClose && onClose();
  };

  const filteredMemos = useMemo(() => {
    if (!searchQuery.trim()) {
      return memos || [];
    }
    const q = searchQuery.toLowerCase().trim();
    return (memos || []).filter((m) => {
      const content = (m?.content || '').toLowerCase();
      const name = (m?.name || '').toLowerCase();
      const id = String(m?.id || '').toLowerCase();
      return content.includes(q) || name.includes(q) || id.includes(q);
    });
  }, [memos, searchQuery]);

  const handleSelect = (memo) => {
    const memoRef = memo.name || (memo.id ? `memos/${memo.id}` : 'memos/unknown');
    const rawSnippet = (memo.content || '').replace(/\s+/g, ' ').trim();
    const preview = rawSnippet
      ? rawSnippet.length > 30
        ? rawSnippet.slice(0, 30) + '…'
        : rawSnippet
      : t('common.memo');

    let snippet = '';
    if (isEmbed) {
      // Memos Obsidian-Style Embed Format: ![[memos/<id>]]
      snippet = `![[${memoRef}]]`;
    } else {
      // Standard Markdown Link: [Memo: <preview>](memos/<id>)
      snippet = `[${t('common.memo')}: ${preview}](${memoRef})`;
    }

    onSelectMemo && onSelectMemo(snippet);
    handleClose();
  };

  const renderVisibilityIcon = (visibility) => {
    const vis = (visibility || 'PRIVATE').toUpperCase();
    if (vis === 'PUBLIC') return <Globe size={11} color={colors.mutedForeground} />;
    if (vis === 'PROTECTED') return <Users size={11} color={colors.mutedForeground} />;
    return <Lock size={11} color={colors.mutedForeground} />;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={handleClose}
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.65)' }}
          className="flex-1 justify-end"
        >
          {/* Bottom Sheet Card */}
          <TouchableOpacity
            activeOpacity={1}
            style={{
              backgroundColor: colors.popover,
              borderColor: colors.inputBorder,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              maxHeight: '85%',
            }}
            className="pt-2.5 pb-6 px-4"
          >
            {/* Top Handle Pill */}
            <View
              style={{ backgroundColor: colors.inputBorder }}
              className="w-10 h-1 rounded-full self-center mb-3"
            />

            {/* Header: Title + Close Button */}
            <View className="flex-row items-center justify-between mb-3 px-1">
              <View className="flex-row items-center space-x-2">
                <View
                  style={{ backgroundColor: colors.primary }}
                  className="w-7 h-7 rounded-lg items-center justify-center mr-2"
                >
                  <Link2 size={15} color={colors.primaryForeground} />
                </View>
                <Text style={{ color: colors.foreground }} className="text-base font-bold">
                  {t('linkModal.title')}
                </Text>
              </View>

              <TouchableOpacity
                onPress={handleClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{ backgroundColor: colors.background, borderColor: colors.border }}
                className="w-7 h-7 rounded-lg items-center justify-center border"
              >
                <X size={15} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>

            {/* Search Input Field */}
            <View
              style={{
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="flex-row items-center px-3 py-2 rounded-xl mb-3"
            >
              <Search size={16} color={colors.subtleForeground} className="mr-2.5" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={t('linkModal.searchPlaceholder')}
                placeholderTextColor={colors.subtleForeground}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                style={{ color: colors.foreground, padding: 0 }}
                className="flex-1 text-sm ml-2"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ backgroundColor: colors.card }}
                  className="w-5 h-5 rounded-full items-center justify-center ml-1.5"
                >
                  <X size={12} color={colors.mutedForeground} />
                </TouchableOpacity>
              )}
            </View>

            {/* Embed Option Switch Pill */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setIsEmbed(!isEmbed)}
              style={{
                backgroundColor: colors.background,
                borderColor: isEmbed ? colors.primary : colors.border,
                borderWidth: 1,
              }}
              className="flex-row items-center justify-between p-2.5 rounded-xl mb-3"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <View
                  style={{
                    backgroundColor: isEmbed ? colors.primarySoftStrong : colors.card,
                    borderColor: isEmbed ? colors.primary : colors.border,
                  }}
                  className="w-7 h-7 rounded-lg border items-center justify-center mr-2.5"
                >
                  <Layers size={14} color={isEmbed ? colors.link : colors.mutedForeground} />
                </View>
                <View className="flex-1">
                  <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                    {t('linkModal.embedTitle')}
                  </Text>
                  <Text style={{ color: colors.mutedForeground }} className="text-[11px]">
                    {isEmbed
                      ? t('linkModal.embedHintOn')
                      : t('linkModal.embedHintOff')}
                  </Text>
                </View>
              </View>

              {/* Checkbox indicator */}
              <View
                style={{
                  backgroundColor: isEmbed ? colors.primary : 'transparent',
                  borderColor: isEmbed ? colors.primary : colors.inputBorder,
                  borderWidth: 1.5,
                }}
                className="w-5 h-5 rounded-md items-center justify-center"
              >
                {isEmbed && <Check size={12} color={colors.primaryForeground} strokeWidth={3} />}
              </View>
            </TouchableOpacity>

            {/* Memos List */}
            <FlatList
              data={filteredMemos}
              keyExtractor={(item, index) =>
                String(item?.name || item?.id || `memo-link-${item?.timestamp || index}`)
              }
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 16 }}
              renderItem={({ item }) => {
                const relativeTime = formatRelativeTime(
                  item.createTime || item.timestamp,
                  language
                );
                const rawSnippet = (item.content || '').trim();
                const snippet = rawSnippet || t('linkModal.emptySnippet');

                return (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleSelect(item)}
                    style={{
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                    }}
                    className="p-3 rounded-xl mb-2"
                  >
                    {/* Top Meta Line: Icon, Time, Visibility */}
                    <View className="flex-row items-center justify-between mb-1.5">
                      <View className="flex-row items-center space-x-1.5">
                        <FileText size={12} color={colors.primary} className="mr-1.5" />
                        <Text style={{ color: colors.foreground }} className="text-xs font-medium mr-1.5">
                          {item.name || `memos/${item.id}`}
                        </Text>
                        <Text style={{ color: colors.subtleForeground }} className="text-[11px] mr-1.5">•</Text>
                        <Text style={{ color: colors.mutedForeground }} className="text-[11px]">
                          {relativeTime}
                        </Text>
                      </View>
                      <View className="flex-row items-center">
                        {renderVisibilityIcon(item.visibility)}
                      </View>
                    </View>

                    {/* Content Preview */}
                    <Text
                      numberOfLines={2}
                      style={{ color: colors.foregroundSecondary }}
                      className="text-xs leading-4"
                    >
                      {snippet}
                    </Text>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <View className="py-8 items-center justify-center">
                  <FileText size={28} color={colors.inputBorder} className="mb-2" />
                  <Text style={{ color: colors.foreground }} className="text-sm font-semibold mb-1">
                    {t('linkModal.emptyTitle')}
                  </Text>
                  <Text style={{ color: colors.mutedForeground }} className="text-xs text-center max-w-[240px]">
                    {searchQuery.trim()
                      ? t('linkModal.emptySearch', { query: searchQuery })
                      : t('linkModal.emptyDefault')}
                  </Text>
                </View>
              }
              style={{ maxHeight: 380 }}
            />
          </TouchableOpacity>
        </TouchableOpacity>
      </KeyboardAvoidingView>
    </Modal>
  );
}

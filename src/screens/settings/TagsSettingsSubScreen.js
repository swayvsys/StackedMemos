import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  ChevronLeft,
  Hash,
  Search,
  Pencil,
  Trash2,
  X,
  Check,
} from 'lucide-react-native';
import { computeMemoFilterStats } from '../../utils/memoFilters';
import { sanitizeTagName } from '../../utils/tagHelper';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function TagsSettingsSubScreen({
  memos = [],
  onBack,
  onSelectTagFilter,
  onRenameTag,
  onDeleteTag,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [renamingTag, setRenamingTag] = useState(null);
  const [newTagDraft, setNewTagDraft] = useState('');
  const [busyTag, setBusyTag] = useState(null);

  const allTags = useMemo(() => computeMemoFilterStats(memos).tags || [], [memos]);

  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (!q) return allTags;
    return allTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [allTags, search]);

  const openRenameModal = (tagObj) => {
    setRenamingTag(tagObj);
    setNewTagDraft(tagObj.name);
  };

  const handleConfirmRename = async () => {
    if (!renamingTag || !onRenameTag) return;
    const cleaned = sanitizeTagName(newTagDraft);
    if (!cleaned) {
      Alert.alert(t('tags.invalidTitle'), t('tags.invalidBody'));
      return;
    }
    if (cleaned.toLowerCase() === renamingTag.name.toLowerCase()) {
      setRenamingTag(null);
      return;
    }

    const oldName = renamingTag.name;
    setBusyTag(oldName);
    setRenamingTag(null);
    try {
      const updatedCount = await onRenameTag(oldName, cleaned);
      if (updatedCount >= 0) {
        Alert.alert(
          t('tags.updatedTitle'),
          t('tags.updatedBody', {
            old: oldName,
            next: cleaned,
            count: updatedCount,
            label: updatedCount === 1 ? t('common.memoSingular') : t('common.memoPlural'),
          })
        );
      }
    } finally {
      setBusyTag(null);
    }
  };

  const handleConfirmDelete = (tagObj) => {
    if (!onDeleteTag) return;
    Alert.alert(
      t('tags.removeTitle', { tag: tagObj.name }),
      t('tags.removeBody', {
        count: tagObj.count,
        label: tagObj.count === 1 ? t('common.memoSingular') : t('common.memoPlural'),
      }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.remove'),
          style: 'destructive',
          onPress: async () => {
            setBusyTag(tagObj.name);
            try {
              await onDeleteTag(tagObj.name);
            } finally {
              setBusyTag(null);
            }
          },
        },
      ]
    );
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
            {t('tags.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">
            {t('tags.subtitle', {
              count: allTags.length,
              label: allTags.length === 1 ? t('tags.tagSingular') : t('tags.tagPlural'),
            })}
          </Text>
        </View>
      </View>

      {/* Search */}
      <View className="px-4 pt-3 pb-2">
        <View
          style={{
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderWidth: 1,
          }}
          className="flex-row items-center px-3 py-2 rounded-xl"
        >
          <Search size={16} color={colors.subtleForeground} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('tags.searchPlaceholder')}
            placeholderTextColor={colors.subtleForeground}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ color: colors.foreground }}
            className="flex-1 ml-2 text-sm p-0"
          />
          {search ? (
            <TouchableOpacity
              onPress={() => setSearch('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={15} color={colors.mutedForeground} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <FlatList
        data={filteredTags}
        keyExtractor={(item) => item.name}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, paddingTop: 6 }}
        renderItem={({ item }) => {
          const isBusy = busyTag === item.name;
          return (
            <View
              style={{
                backgroundColor: colors.card,
                borderColor: colors.borderSoft,
                borderWidth: 1,
                borderRadius: 16,
              }}
              className="flex-row items-center justify-between p-3.5 mb-2.5"
            >
              <TouchableOpacity
                onPress={() => onSelectTagFilter && onSelectTagFilter(item.name)}
                activeOpacity={0.75}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: 10 }}
              >
                <View
                  style={{
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 1,
                  }}
                  className="w-8 h-8 rounded-lg items-center justify-center mr-3"
                >
                  <Hash size={15} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={{ color: colors.foreground }}
                    className="text-sm font-semibold"
                  >
                    #{item.name}
                  </Text>
                  <Text style={{ color: colors.mutedForeground }} className="text-xs">
                    {item.count} {item.count === 1 ? t('common.memoSingular') : t('common.memoPlural')}
                  </Text>
                </View>
              </TouchableOpacity>

              {isBusy ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <TouchableOpacity
                    onPress={() => openRenameModal(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={t('tags.renameLabel', { tag: item.name })}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Pencil size={15} color={colors.mutedForeground} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleConfirmDelete(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel={t('tags.removeLabel', { tag: item.name })}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Trash2 size={15} color={colors.destructive} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        }}
        ListEmptyComponent={
          <View className="items-center justify-center p-10">
            <Hash size={28} color={colors.subtleForeground} />
            <Text style={{ color: colors.foreground }} className="text-sm font-semibold mt-3">
              {t('tags.emptyTitle')}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs text-center mt-1 max-w-[240px]">
              {t('tags.emptyBody')}
            </Text>
          </View>
        }
      />

      {/* Rename / Merge Modal */}
      {Boolean(renamingTag) && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setRenamingTag(null)}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setRenamingTag(null)}
            style={{
              flex: 1,
              backgroundColor: 'rgba(0, 0, 0, 0.65)',
              justifyContent: 'center',
              paddingHorizontal: 24,
            }}
          >
            <TouchableOpacity
              activeOpacity={1}
              style={{
                backgroundColor: colors.popover,
                borderColor: colors.inputBorder,
                borderWidth: 1,
                borderRadius: 20,
                padding: 18,
              }}
            >
              <Text style={{ color: colors.foreground }} className="text-base font-bold mb-1">
                {t('tags.renameTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4 mb-3">
                {t('tags.renameBody', { tag: renamingTag?.name, count: renamingTag?.count })}
              </Text>
              <View
                style={{
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  marginBottom: 14,
                }}
              >
                <Hash size={15} color={colors.subtleForeground} />
                <TextInput
                  value={newTagDraft}
                  onChangeText={setNewTagDraft}
                  autoFocus
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('tags.renamePlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{ flex: 1, color: colors.foreground, fontSize: 14, marginLeft: 6, padding: 0 }}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 10, justifyContent: 'flex-end' }}>
                <TouchableOpacity
                  onPress={() => setRenamingTag(null)}
                  style={{
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                  }}
                >
                  <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                    {t('common.cancel')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleConfirmRename}
                  style={{
                    backgroundColor: colors.primary,
                    borderRadius: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Check size={14} color={colors.primaryForeground} />
                  <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold">
                    {t('common.save')}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      )}
    </View>
  );
}

import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Platform,
} from 'react-native';
import { Globe, Sparkles, Lock, Users } from 'lucide-react-native';
import MemoCard from '../components/MemoCard';
import FilterBar from '../components/FilterBar';
import { computeMemoFilterStats, filterMemos } from '../utils/memoFilters';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function ExploreScreen({
  memos,
  username,
  avatarUrl = '',
  serverUrl = '',
  accessToken = '',
  onRefresh,
  isRefreshing,
  onDeleteMemo,
  onArchiveMemo,
  onUpdateMemo,
  editorSettings = {},
  currentUserKeys = [],
  onTogglePin,
  onToggleReaction,
  onOpenComments,
  onOpenAdvancedEditor,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [visibilityFilter, setVisibilityFilter] = useState('ALL'); // 'ALL' | 'PUBLIC' | 'PROTECTED' | 'PRIVATE'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedType, setSelectedType] = useState(null);
  const [selectedTag, setSelectedTag] = useState(null);

  const visibilityMemos = useMemo(() => {
    if (visibilityFilter === 'ALL') return memos;
    return memos.filter((m) => m.visibility === visibilityFilter);
  }, [memos, visibilityFilter]);

  const filterStats = useMemo(
    () => computeMemoFilterStats(visibilityMemos),
    [visibilityMemos]
  );

  const filteredMemos = useMemo(
    () =>
      filterMemos(visibilityMemos, {
        searchQuery,
        selectedDate,
        selectedType,
        selectedTag,
      }),
    [visibilityMemos, searchQuery, selectedDate, selectedType, selectedTag]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedDate(null);
    setSelectedType(null);
    setSelectedTag(null);
  }, []);

  const handleTagPress = useCallback((tag) => {
    setSelectedTag((prev) =>
      prev && prev.toLowerCase() === tag.toLowerCase() ? null : tag
    );
  }, []);

  const keyExtractor = useCallback(
    (item, index) =>
      String(item.name || item.id || `memo-${item.timestamp || index}`),
    []
  );

  const renderItem = useCallback(
    ({ item }) => (
      <MemoCard
        memo={item}
        username={username}
        avatarUrl={avatarUrl}
        serverUrl={serverUrl}
        accessToken={accessToken}
        onDelete={onDeleteMemo}
        onArchive={onArchiveMemo}
        onUpdate={onUpdateMemo}
        onTagPress={handleTagPress}
        linkPreviewsEnabled={editorSettings?.linkPreviewsEnabled !== false}
        linkTapBehavior={editorSettings?.linkTapBehavior || 'open'}
        currentUserKeys={currentUserKeys}
        onTogglePin={onTogglePin}
        onToggleReaction={onToggleReaction}
        onOpenComments={onOpenComments}
        onOpenAdvancedEditor={onOpenAdvancedEditor}
      />
    ),
    [
      username,
      avatarUrl,
      serverUrl,
      accessToken,
      onDeleteMemo,
      onArchiveMemo,
      onUpdateMemo,
      handleTagPress,
      editorSettings?.linkPreviewsEnabled,
      editorSettings?.linkTapBehavior,
      currentUserKeys,
      onTogglePin,
      onToggleReaction,
      onOpenComments,
      onOpenAdvancedEditor,
    ]
  );

  const listHeader = useMemo(
    () => (
      <View>
        {/* Visibility Tabs */}
        <View className="flex-row items-center mb-3">
          {[
            { key: 'ALL', label: t('explore.all', { count: memos.length }), Icon: Sparkles },
            { key: 'PUBLIC', label: t('explore.public'), Icon: Globe },
            { key: 'PROTECTED', label: t('explore.workspace'), Icon: Users },
            { key: 'PRIVATE', label: t('explore.private'), Icon: Lock },
          ].map(({ key, label, Icon }) => {
            const isActive = visibilityFilter === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => setVisibilityFilter(key)}
                style={{
                  backgroundColor: isActive ? colors.primary : colors.card,
                  borderColor: isActive ? colors.primary : colors.borderSoft,
                  borderWidth: 1,
                  borderRadius: 999,
                  marginRight: 8,
                }}
                className="px-3.5 py-1.5 flex-row items-center"
              >
                <Icon
                  size={13}
                  color={isActive ? colors.primaryForeground : colors.mutedForeground}
                />
                <Text
                  style={{ color: isActive ? colors.primaryForeground : colors.mutedForeground }}
                  className="text-xs font-semibold ml-1.5"
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Full Calendar & Filter Bar */}
        <FilterBar
          searchQuery={searchQuery}
          onChangeSearch={setSearchQuery}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          selectedType={selectedType}
          onSelectType={setSelectedType}
          selectedTag={selectedTag}
          onSelectTag={setSelectedTag}
          onResetFilters={handleResetFilters}
          stats={filterStats}
          totalCount={visibilityMemos.length}
          filteredCount={filteredMemos.length}
        />
      </View>
    ),
    [
      memos.length,
      visibilityFilter,
      colors.primary,
      colors.card,
      colors.borderSoft,
      colors.primaryForeground,
      colors.mutedForeground,
      t,
      searchQuery,
      selectedDate,
      selectedType,
      selectedTag,
      handleResetFilters,
      filterStats,
      visibilityMemos.length,
      filteredMemos.length,
    ]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} className="flex-1 px-4 pt-3">
      <FlatList
        style={{ flex: 1 }}
        data={filteredMemos}
        keyExtractor={keyExtractor}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={7}
        maxToRenderPerBatch={5}
        windowSize={5}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        ListHeaderComponent={listHeader}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: 24, flexGrow: 1 }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View className="flex-1 items-center justify-center p-8">
            <Text style={{ color: colors.mutedForeground }} className="text-sm text-center">
              {t('explore.empty')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
} from 'react-native';
import { X, Search } from 'lucide-react-native';
import MemoEditor from '../components/MemoEditor';
import MemoCard from '../components/MemoCard';
import FilterBar from '../components/FilterBar';
import EmptyState from '../components/EmptyState';
import { computeMemoFilterStats, filterMemos } from '../utils/memoFilters';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function HomeScreen({
  memos,
  setMemos,
  serverUrl = '',
  accessToken = '',
  isLoading,
  isRefreshing,
  isConfigured,
  error,
  username,
  avatarUrl = '',
  onRefresh,
  onCreateMemo,
  onQueueOfflineMemo,
  incomingDraft = null,
  onConsumeIncomingDraft,
  onDeleteMemo,
  onArchiveMemo,
  onUpdateMemo,
  onOpenSettings,
  editorSettings = {},
  selectedTag: externalSelectedTag,
  onChangeSelectedTag,
  currentUserKeys = [],
  onTogglePin,
  onToggleReaction,
  onOpenComments,
  onOpenAdvancedEditor,
  quickCaptureSignal = null,
  onConsumeQuickCapture,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState(null);
  const [selectedType, setSelectedType] = useState(null); // 'links' | 'todo' | 'code' | null
  const [internalSelectedTag, setInternalSelectedTag] = useState(null);
  const selectedTag =
    externalSelectedTag !== undefined ? externalSelectedTag : internalSelectedTag;
  const setSelectedTag = onChangeSelectedTag || setInternalSelectedTag;

  // Compute activity map, content-type counts (Links, To-do, Code), and extracted #tags
  const filterStats = useMemo(() => computeMemoFilterStats(memos), [memos]);

  // Apply reactive client-side filtering
  const filteredMemos = useMemo(
    () =>
      filterMemos(memos, {
        searchQuery,
        selectedDate,
        selectedType,
        selectedTag,
      }),
    [memos, searchQuery, selectedDate, selectedType, selectedTag]
  );

  const hasActiveFilter = Boolean(
    searchQuery.trim().length > 0 || selectedDate || selectedType || selectedTag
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
  }, [setSelectedTag]);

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
      <View className="pt-3">
        {/* Search, Calendar Strip, Quick Filters (Links/To-do/Code) & Tag Bar */}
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
          totalCount={memos.length}
          filteredCount={filteredMemos.length}
        />

        {/* Top Editor Card matching Memos Web */}
        <MemoEditor
          baseUrl={serverUrl}
          token={accessToken}
          memos={memos}
          setMemos={setMemos}
          onSave={onCreateMemo}
          onQueueOfflineMemo={onQueueOfflineMemo}
          incomingDraft={incomingDraft}
          onConsumeIncomingDraft={onConsumeIncomingDraft}
          isSaving={isLoading && !isRefreshing}
          disabled={!isConfigured}
          defaultVisibility={editorSettings?.defaultVisibility || 'PRIVATE'}
          autoListContinuation={editorSettings?.autoListContinuation !== false}
          quickCaptureSignal={quickCaptureSignal}
          onConsumeQuickCapture={onConsumeQuickCapture}
        />
      </View>
    ),
    [
      searchQuery,
      selectedDate,
      selectedType,
      selectedTag,
      setSelectedTag,
      handleResetFilters,
      filterStats,
      memos,
      filteredMemos.length,
      serverUrl,
      accessToken,
      setMemos,
      onCreateMemo,
      onQueueOfflineMemo,
      incomingDraft,
      onConsumeIncomingDraft,
      isLoading,
      isRefreshing,
      isConfigured,
      editorSettings?.defaultVisibility,
      editorSettings?.autoListContinuation,
      quickCaptureSignal,
      onConsumeQuickCapture,
    ]
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1"
      style={{ flex: 1, backgroundColor: colors.background }}
    >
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
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: 24,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
        ListEmptyComponent={
          hasActiveFilter && memos.length > 0 ? (
            <View className="flex-1 items-center justify-center p-8">
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
                className="w-14 h-14 rounded-2xl items-center justify-center mb-3"
              >
                <Search size={24} color={colors.subtleForeground} />
              </View>
              <Text style={{ color: colors.foreground }} className="text-sm font-semibold mb-1 text-center">
                {t('home.noMatchTitle')}
              </Text>
              <Text style={{ color: colors.mutedForeground }} className="text-xs text-center leading-5 max-w-[260px] mb-4">
                {t('home.noMatchBody')}
              </Text>
              <TouchableOpacity
                onPress={handleResetFilters}
                style={{ backgroundColor: colors.primary, borderRadius: 999 }}
                className="flex-row items-center px-4 py-2.5"
              >
                <X size={14} color={colors.primaryForeground} />
                <Text style={{ color: colors.primaryForeground }} className="text-xs font-bold ml-1.5">
                  {t('filter.resetFilters')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <EmptyState
              isConfigured={isConfigured}
              error={error}
              onOpenSettings={onOpenSettings}
              onRetry={onRefresh}
            />
          )
        }
      />
    </KeyboardAvoidingView>
  );
}

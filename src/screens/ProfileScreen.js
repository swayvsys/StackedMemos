import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  Platform,
} from 'react-native';
import { Pencil, MoreHorizontal, FileText, Archive } from 'lucide-react-native';
import MemoCard from '../components/MemoCard';
import UserAvatar from '../components/UserAvatar';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function ProfileScreen({
  memos,
  username = 'User',
  userProfile,
  serverUrl = '',
  accessToken = '',
  serverVersion = '',
  onRefresh,
  isRefreshing,
  onDeleteMemo,
  onArchiveMemo,
  onUpdateMemo,
  onEditProfile,
  editorSettings = {},
  currentUserKeys = [],
  onTogglePin,
  onToggleReaction,
  onOpenComments,
  onOpenAdvancedEditor,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState('ALL'); // 'ALL' | 'ARCHIVED'

  const userMemos = useMemo(() => {
    return memos.filter((m) => {
      if (activeTab === 'ARCHIVED') {
        return m.rowStatus === 'ARCHIVED';
      }
      return m.rowStatus !== 'ARCHIVED';
    });
  }, [memos, activeTab]);

  const uniqueTagsCount = useMemo(() => {
    const set = new Set();
    memos.forEach((m) => {
      const found = m.content.match(/#[a-zA-Z0-9_\u00C0-\u017F\/\-]+/g);
      if (found) found.forEach((t) => set.add(t));
    });
    return set.size;
  }, [memos]);

  const avatarUrl = userProfile?.avatarUrl || '';
  const nicknameOrHandle = userProfile?.username ? `@${userProfile.username}` : '';

  const keyExtractor = useCallback(
    (item, index) => String(item.name || item.id || `memo-${item.timestamp || index}`),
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
      editorSettings?.linkPreviewsEnabled,
      editorSettings?.linkTapBehavior,
      currentUserKeys,
      onTogglePin,
      onToggleReaction,
      onOpenComments,
      onOpenAdvancedEditor,
    ]
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} className="flex-1 px-4 pt-3">
      {/* Profile Header Box matching Web Screenshot */}
      <View
        style={{
          backgroundColor: colors.card,
          borderColor: colors.borderSoft,
          borderWidth: 1,
          borderRadius: 22,
        }}
        className="p-5 mb-4 items-center"
      >
        {/* Centered Avatar */}
        <UserAvatar
          avatarUrl={avatarUrl}
          name={username}
          size={64}
          accessToken={accessToken}
        />

        {/* Centered User Info */}
        <Text style={{ color: colors.foreground }} className="text-lg font-bold text-center mt-3">
          {username}
        </Text>
        {nicknameOrHandle ? (
          <Text style={{ color: colors.mutedForeground }} className="text-xs text-center mt-0.5">
            {nicknameOrHandle}
          </Text>
        ) : null}

        {/* Centered Action buttons */}
        <View style={{ gap: 8 }} className="flex-row items-center justify-center mt-3.5">
          <TouchableOpacity
            onPress={onEditProfile}
            activeOpacity={0.7}
            style={{
              gap: 6,
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="flex-row items-center px-3 py-1.5 rounded-lg"
          >
            <Pencil size={13} color={colors.foreground} />
            <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
              {t('profile.editProfile')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.7}
            style={{
              backgroundColor: colors.background,
              borderColor: colors.border,
              borderWidth: 1,
            }}
            className="w-8 h-8 rounded-lg items-center justify-center"
          >
            <MoreHorizontal size={15} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>

        {/* Stats Grid */}
        <View
          style={{ borderTopColor: colors.border, borderTopWidth: 1 }}
          className="flex-row items-center justify-around w-full mt-5 pt-4"
        >
          <View className="items-center">
            <Text style={{ color: colors.foreground }} className="text-lg font-bold">
              {memos.length}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('profile.notes')}</Text>
          </View>
          <View style={{ backgroundColor: colors.border }} className="h-6 w-[1px]" />
          <View className="items-center">
            <Text style={{ color: colors.primary }} className="text-lg font-bold">
              {uniqueTagsCount}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('profile.tags')}</Text>
          </View>
          <View style={{ backgroundColor: colors.border }} className="h-6 w-[1px]" />
          <View className="items-center">
            <Text style={{ color: colors.foreground }} className="text-lg font-bold">
              {serverVersion ? `v${String(serverVersion).replace(/^v/i, '')}` : 'v0.24.0'}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs">Memos</Text>
          </View>
        </View>
      </View>

      {/* Tabs: Eigene Memos / Archiviert */}
      <View style={{ gap: 8 }} className="flex-row mb-3">
        <TouchableOpacity
          onPress={() => setActiveTab('ALL')}
          style={{
            gap: 6,
            backgroundColor: activeTab === 'ALL' ? colors.card : colors.background,
            borderColor: activeTab === 'ALL' ? colors.border : 'transparent',
            borderWidth: activeTab === 'ALL' ? 1 : 0,
          }}
          className="flex-1 py-2 rounded-xl items-center flex-row justify-center"
        >
          <FileText
            size={14}
            color={activeTab === 'ALL' ? colors.foreground : colors.subtleForeground}
          />
          <Text
            style={{
              color: activeTab === 'ALL' ? colors.foreground : colors.subtleForeground,
            }}
            className="text-xs font-semibold"
          >
            {t('profile.activeTab')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('ARCHIVED')}
          style={{
            gap: 6,
            backgroundColor: activeTab === 'ARCHIVED' ? colors.card : colors.background,
            borderColor: activeTab === 'ARCHIVED' ? colors.border : 'transparent',
            borderWidth: activeTab === 'ARCHIVED' ? 1 : 0,
          }}
          className="flex-1 py-2 rounded-xl items-center flex-row justify-center"
        >
          <Archive
            size={14}
            color={activeTab === 'ARCHIVED' ? colors.foreground : colors.subtleForeground}
          />
          <Text
            style={{
              color: activeTab === 'ARCHIVED' ? colors.foreground : colors.subtleForeground,
            }}
            className="text-xs font-semibold"
          >
            {t('profile.archivedTab')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Memo List */}
      <FlatList
        style={{ flex: 1 }}
        data={userMemos}
        keyExtractor={keyExtractor}
        initialNumToRender={7}
        maxToRenderPerBatch={5}
        windowSize={5}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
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
              {activeTab === 'ARCHIVED'
                ? t('profile.emptyArchived')
                : t('profile.emptyActive')}
            </Text>
          </View>
        }
      />
    </View>
  );
}

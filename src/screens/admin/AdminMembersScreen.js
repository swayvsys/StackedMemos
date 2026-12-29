import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from 'react-native';
import { ChevronLeft, Search, Shield, RefreshCw } from 'lucide-react-native';
import { fetchAdminUsers } from '../../services/api';
import UserAvatar from '../../components/UserAvatar';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

export default function AdminMembersScreen({ serverUrl, accessToken, onBack }) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [users, setUsers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');

  const loadUsers = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    setError(null);
    try {
      const list = await fetchAdminUsers({ serverUrl, accessToken });
      setUsers(list);
    } catch (err) {
      setError(err.message || t('admin.membersError'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [serverUrl, accessToken]);

  useEffect(() => {
    loadUsers(true);
  }, [loadUsers]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadUsers(false);
  };

  const filtered = users.filter((u) => {
    const query = search.toLowerCase();
    return (
      u.username.toLowerCase().includes(query) ||
      u.displayName.toLowerCase().includes(query) ||
      u.email.toLowerCase().includes(query)
    );
  });

  const getRoleBadgeStyle = (role) => {
    switch (role) {
      case 'HOST':
        return { bg: 'bg-emerald-950/60', border: 'border-emerald-700/60', text: 'text-emerald-400' };
      case 'ADMIN':
        return { bg: 'bg-sky-950/60', border: 'border-sky-700/60', text: 'text-sky-400' };
      default:
        return { bg: 'bg-zinc-800/80', border: 'border-zinc-700/80', text: 'text-zinc-300' };
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} className="flex-1">
      {/* Subscreen Header with Back Button */}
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
          <Text style={{ color: colors.foreground }} className="text-base font-bold">{t('admin.membersTitle')}</Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.membersCount', { count: users.length })}</Text>
        </View>
        <TouchableOpacity
          onPress={() => loadUsers(true)}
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

      {/* Search Input */}
      <View className="px-4 pt-3 pb-2">
        <View
          style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
          className="flex-row items-center px-3 py-2 rounded-xl"
        >
          <Search size={16} color={colors.subtleForeground} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('admin.membersSearch')}
            placeholderTextColor={colors.subtleForeground}
            style={{ color: colors.foreground }}
            className="flex-1 ml-2 text-sm p-0"
          />
        </View>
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
              {t('admin.accessDenied')}
            </Text>
            <Text className="text-xs text-red-400 mt-1 text-center leading-4">
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => loadUsers(true)}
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
          style={{ flex: 1 }}
          data={filtered}
          keyExtractor={(item) => String(item.id || item.username)}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, paddingTop: 6 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
          renderItem={({ item }) => {
            const badge = getRoleBadgeStyle(item.role);
            return (
              <View
                style={{ backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }}
                className="flex-row items-center justify-between p-3.5 rounded-2xl mb-2.5 shadow-sm"
              >
                <View
                  style={{ gap: 12, flex: 1, paddingRight: 8 }}
                  className="flex-row items-center"
                >
                  <UserAvatar
                    avatarUrl={item.avatarUrl}
                    name={item.displayName}
                    size={38}
                    accessToken={accessToken}
                  />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: colors.foreground }} className="text-sm font-semibold">
                      {item.displayName}
                    </Text>
                    <Text numberOfLines={1} style={{ color: colors.mutedForeground }} className="text-xs">
                      @{item.username} {item.email ? `• ${item.email}` : ''}
                    </Text>
                  </View>
                </View>

                {/* Role & Status Badge */}
                <View className="items-end space-y-1">
                  <View className={`px-2 py-0.5 rounded-md border ${badge.bg} ${badge.border}`}>
                    <Text className={`text-[10px] font-bold ${badge.text}`}>
                      {item.role}
                    </Text>
                  </View>
                  <Text style={{ color: colors.subtleForeground }} className="text-[10px]">
                    {item.rowStatus === 'ACTIVE' ? t('admin.statusActive') : item.rowStatus}
                  </Text>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View className="items-center justify-center p-8">
              <Text style={{ color: colors.mutedForeground }} className="text-xs">{t('admin.membersEmpty')}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

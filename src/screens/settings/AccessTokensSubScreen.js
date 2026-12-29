import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import {
  ChevronLeft,
  KeyRound,
  RefreshCw,
  Trash2,
  AlertCircle,
} from 'lucide-react-native';
import {
  fetchPersonalAccessTokens,
  deletePersonalAccessToken,
} from '../../services/api';
import { useTheme } from '../../theme/ThemeContext';
import { useI18n } from '../../i18n/I18nContext';

function formatShortDate(iso, language, unlimitedLabel) {
  if (!iso) return unlimitedLabel;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(language === 'de' ? 'de-DE' : 'en-US', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function AccessTokensSubScreen({
  serverUrl,
  accessToken,
  userProfile,
  onBack,
}) {
  const { colors } = useTheme();
  const { t, language } = useI18n();
  const [tokens, setTokens] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  const userId = userProfile?.id || userProfile?.name || '';

  const loadTokens = useCallback(async (showSpinner = true) => {
    if (showSpinner) setIsLoading(true);
    setError(null);
    try {
      const list = await fetchPersonalAccessTokens({
        serverUrl,
        accessToken,
        userId,
      });
      setTokens(list);
    } catch (err) {
      setError(err?.message || t('tokens.loadError'));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [serverUrl, accessToken, userId]);

  useEffect(() => {
    loadTokens(true);
  }, [loadTokens]);

  const handleRevoke = (tokenItem) => {
    Alert.alert(
      t('tokens.revokeTitle'),
      t('tokens.revokeBody', { name: tokenItem.description }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('tokens.revokeConfirm'),
          style: 'destructive',
          onPress: async () => {
            setDeletingId(tokenItem.id);
            try {
              await deletePersonalAccessToken({
                serverUrl,
                accessToken,
                userId,
                tokenName: tokenItem.name || tokenItem.id,
              });
              setTokens((prev) => prev.filter((t) => t.id !== tokenItem.id));
            } catch (err) {
              Alert.alert(
                t('common.error'),
                err?.message || t('tokens.revokeError')
              );
            } finally {
              setDeletingId(null);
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
            {t('tokens.title')}
          </Text>
          <Text style={{ color: colors.mutedForeground }} className="text-xs">
            {t('tokens.subtitle')}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => loadTokens(true)}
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
          <View
            style={{
              backgroundColor: 'rgba(229, 84, 84, 0.14)',
              borderColor: 'rgba(229, 84, 84, 0.4)',
              borderWidth: 1,
            }}
            className="p-4 rounded-2xl max-w-sm w-full items-center"
          >
            <AlertCircle size={26} color={colors.destructive} />
            <Text style={{ color: colors.foreground }} className="text-sm font-bold mt-2 text-center">
              {t('tokens.loadErrorTitle')}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs mt-1 text-center leading-4">
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => loadTokens(true)}
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="mt-4 px-4 py-2 rounded-lg"
            >
              <Text style={{ color: colors.foreground }} className="text-xs font-semibold">
                {t('common.retry')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={tokens}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, paddingTop: 14 }}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadTokens(false);
              }}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <Text style={{ color: colors.mutedForeground }} className="text-xs leading-4 mb-3 px-1">
              {t('tokens.hint')}
            </Text>
          }
          renderItem={({ item }) => {
            const isDeleting = deletingId === item.id;
            return (
              <View
                style={{
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
                className="rounded-2xl p-4 mb-2.5 flex-row items-center justify-between"
              >
                <View className="flex-row items-center flex-1 pr-3">
                  <View
                    style={{
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      borderWidth: 1,
                    }}
                    className="w-9 h-9 rounded-xl items-center justify-center mr-3"
                  >
                    <KeyRound size={16} color={colors.primary} />
                  </View>
                  <View className="flex-1">
                    <Text
                      numberOfLines={1}
                      style={{ color: colors.foreground }}
                      className="text-sm font-semibold"
                    >
                      {item.description}
                    </Text>
                    <Text style={{ color: colors.mutedForeground }} className="text-[11px] mt-0.5">
                      {t('tokens.expires', { date: formatShortDate(item.expiresAt, language, t('tokens.unlimited')) })}
                    </Text>
                    {item.createdAt ? (
                      <Text style={{ color: colors.subtleForeground }} className="text-[10px] mt-0.5">
                        {t('tokens.created', { date: formatShortDate(item.createdAt, language, t('tokens.unlimited')) })}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => handleRevoke(item)}
                  disabled={isDeleting}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isDeleting ? (
                    <ActivityIndicator size="small" color={colors.destructive} />
                  ) : (
                    <Trash2 size={16} color={colors.destructive} />
                  )}
                </TouchableOpacity>
              </View>
            );
          }}
          ListEmptyComponent={
            <View className="items-center justify-center p-10">
              <KeyRound size={28} color={colors.subtleForeground} />
              <Text style={{ color: colors.foreground }} className="text-sm font-semibold mt-3">
                {t('tokens.emptyTitle')}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

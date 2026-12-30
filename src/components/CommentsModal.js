import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { X, Send, MessageCircle, RefreshCw } from 'lucide-react-native';
import UserAvatar from './UserAvatar';
import { fetchMemoComments, createMemoComment } from '../services/api';
import { formatRelativeTime } from '../utils/formatDate';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export default function CommentsModal({
  visible,
  memo,
  serverUrl = '',
  accessToken = '',
  username = 'User',
  avatarUrl = '',
  onClose,
  onCommentCreated,
}) {
  const { colors, isTerminal, monoFont } = useTheme();
  const { t, language } = useI18n();
  const [comments, setComments] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);

  const loadComments = useCallback(async () => {
    if (!memo) return;
    setIsLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchMemoComments({
        serverUrl,
        accessToken,
        memoName: memo.name || memo.id,
      });
      setComments(Array.isArray(list) ? list : []);
    } catch (err) {
      setErrorMsg(err?.message || t('comments.loadError'));
    } finally {
      setIsLoading(false);
    }
  }, [memo, serverUrl, accessToken, t]);

  useEffect(() => {
    if (visible && memo) {
      loadComments();
    } else if (!visible) {
      setComments([]);
      setDraft('');
      setErrorMsg('');
    }
  }, [visible, memo, loadComments]);

  const handleSend = async () => {
    const text = draft.trim();
    if (!text || !memo || isSending) return;
    setIsSending(true);
    try {
      const created = await createMemoComment({
        serverUrl,
        accessToken,
        memoName: memo.name || memo.id,
        content: text,
        visibility: memo.visibility || 'PRIVATE',
      });
      const enriched = {
        ...created,
        creatorName: created.creatorName || username,
        creatorAvatarUrl: created.creatorAvatarUrl || avatarUrl,
      };
      setComments((prev) => [...prev, enriched]);
      setDraft('');
      if (typeof onCommentCreated === 'function') {
        onCommentCreated(memo, enriched);
      }
    } catch (err) {
      Alert.alert(t('common.error'), err?.message || t('comments.sendError'));
    } finally {
      setIsSending(false);
    }
  };

  if (!visible || !memo) return null;

  return (
    <Modal
      visible={true}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.62)',
          justifyContent: 'flex-end',
        }}
      >
        <View
          style={{
            backgroundColor: colors.card,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            borderColor: colors.border,
            maxHeight: '82%',
            minHeight: '42%',
            paddingBottom: Platform.OS === 'ios' ? 24 : 12,
          }}
        >
          {/* Sheet Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 18,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: colors.borderSubtle,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MessageCircle size={17} color={colors.primary} />
              <Text
                style={{
                  color: colors.foreground,
                  fontSize: 15,
                  fontWeight: '700',
                }}
              >
                {t('comments.title')} ({comments.length})
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: colors.background,
                borderColor: colors.border,
                borderWidth: 1,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={16} color={colors.foreground} />
            </TouchableOpacity>
          </View>

          {/* Comments List */}
          {isLoading ? (
            <View style={{ padding: 36, alignItems: 'center' }}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : errorMsg ? (
            <View style={{ padding: 28, alignItems: 'center', gap: 10 }}>
              <Text style={{ color: colors.warning, fontSize: 12, textAlign: 'center' }}>
                {errorMsg}
              </Text>
              <TouchableOpacity
                onPress={loadComments}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 10,
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
              >
                <RefreshCw size={13} color={colors.foreground} />
                <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: '600' }}>
                  {t('common.retry')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(item, idx) => String(item.name || item.id || `cmt-${idx}`)}
              contentContainerStyle={{ padding: 16, gap: 10, flexGrow: 1 }}
              ListEmptyComponent={
                <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                  <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
                    {t('comments.empty')}
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <View
                  style={{
                    backgroundColor: colors.background,
                    borderColor: colors.borderSoft,
                    borderWidth: 1,
                    borderRadius: isTerminal ? 8 : 14,
                    padding: 12,
                  }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <UserAvatar
                      avatarUrl={item.creatorAvatarUrl || avatarUrl}
                      name={item.creatorName || username}
                      size={24}
                      accessToken={accessToken}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: colors.foreground,
                        fontSize: 12,
                        fontWeight: '600',
                        flex: 1,
                      }}
                    >
                      {item.creatorName || username}
                    </Text>
                    <Text style={{ color: colors.subtleForeground, fontSize: 11 }}>
                      {formatRelativeTime(item.createTime || item.timestamp, language)}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: colors.foreground,
                      fontFamily: monoFont,
                      fontSize: 14,
                      lineHeight: 20,
                    }}
                  >
                    {item.content}
                  </Text>
                </View>
              )}
            />
          )}

          {/* Input Bar */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: 8,
              paddingHorizontal: 14,
              paddingTop: 10,
              borderTopWidth: 1,
              borderTopColor: colors.borderSubtle,
            }}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={t('comments.placeholder')}
              placeholderTextColor={colors.subtleForeground}
              multiline
              style={{
                flex: 1,
                backgroundColor: colors.background,
                borderColor: colors.inputBorder,
                borderWidth: 1,
                borderRadius: 14,
                color: colors.foreground,
                fontFamily: monoFont,
                fontSize: 14,
                paddingHorizontal: 12,
                paddingVertical: 9,
                maxHeight: 110,
                minHeight: 40,
              }}
            />
            <TouchableOpacity
              onPress={handleSend}
              disabled={!draft.trim() || isSending}
              activeOpacity={0.8}
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                backgroundColor:
                  draft.trim() && !isSending ? colors.primary : colors.background,
                borderWidth: draft.trim() && !isSending ? 0 : 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isSending ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : (
                <Send
                  size={16}
                  color={
                    draft.trim() ? colors.primaryForeground : colors.subtleForeground
                  }
                />
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

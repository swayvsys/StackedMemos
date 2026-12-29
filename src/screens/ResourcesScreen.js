import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Pressable,
  Modal,
  RefreshControl,
  ActivityIndicator,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Paperclip,
  FileText,
  Play,
  Download,
  X,
  RefreshCw,
} from 'lucide-react-native';
import {
  extractMemoResources,
  classifyResourceType,
  getMediaSource,
  downloadAndShareFile,
  downloadImageToCache,
  formatFileSize,
} from '../utils/attachmentHelper';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import InlineVideoPlayer from '../components/InlineVideoPlayer';

export default function ResourcesScreen({
  memos = [],
  serverUrl = '',
  accessToken = '',
  onRefresh,
  isRefreshing,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const { width: windowWidth } = useWindowDimensions();
  const [storedToken, setStoredToken] = useState('');
  const [storedServer, setStoredServer] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [cachedUris, setCachedUris] = useState({});
  const [failedImages, setFailedImages] = useState({});

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const [primaryToken, legacyToken, primaryUrl, legacyUrl] = await Promise.all([
          AsyncStorage.getItem('@memos_access_token'),
          AsyncStorage.getItem('memos_access_token'),
          AsyncStorage.getItem('@memos_server_url'),
          AsyncStorage.getItem('memos_server_url'),
        ]);
        if (isMounted) {
          const t = primaryToken || legacyToken;
          const s = primaryUrl || legacyUrl;
          if (t) setStoredToken(t);
          if (s) setStoredServer(s);
        }
      } catch (_e) {
        // ignore
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const cleanServer = (serverUrl || storedServer || '').trim().replace(/\/+$/, '');
  const rawToken = accessToken || storedToken || '';
  let cleanToken = String(rawToken || '').trim().replace(/^["']|["']$/g, '');
  if (cleanToken.toLowerCase().startsWith('bearer ')) {
    cleanToken = cleanToken.slice(7).trim();
  }
  cleanToken = cleanToken.replace(/^["']|["']$/g, '').trim();

  const extractedResources = useMemo(() => {
    const list = [];
    const seenUrls = new Set();

    memos.forEach((memo) => {
      if (!memo) return;
      const snippet = String(memo.content || '').replace(/\s+/g, ' ').trim().slice(0, 48);
      const resources = extractMemoResources(memo);

      resources.forEach((res, idx) => {
        const media = getMediaSource(res, cleanServer, cleanToken);
        if (media.uri) seenUrls.add(media.uri);
        if (res.url) seenUrls.add(res.url);
        if (res.uri) seenUrls.add(res.uri);

        list.push({
          id: `${memo.id || memo.name || 'memo'}-${res.id || res.name || idx}`,
          resource: res,
          filename: res.filename || res.name || t('resources.defaultName', { index: idx + 1 }),
          kind: classifyResourceType(res),
          size: Number(res.size || 0),
          memoId: memo.id,
          memoSnippet: snippet,
        });
      });

      // Deduplicated Markdown image/media syntax: ![Alt](url)
      const content = String(memo.content || '');
      const matches = content.matchAll(/!\[(.*?)\]\((.*?)\)/g);
      for (const match of matches) {
        const alt = (match[1] || '').trim();
        const url = (match[2] || '').trim();
        if (!url || seenUrls.has(url)) continue;
        seenUrls.add(url);

        const synthResource = {
          id: `${memo.id || 'memo'}-md-${url}`,
          filename: alt || t('resources.fallbackTitle'),
          url,
          type: 'image/*',
        };
        list.push({
          id: `${memo.id || 'memo'}-md-${url}`,
          resource: synthResource,
          filename: alt || t('resources.fallbackTitle'),
          kind: classifyResourceType(synthResource),
          size: 0,
          memoId: memo.id,
          memoSnippet: snippet,
        });
      }
    });

    return list;
  }, [memos, cleanServer, cleanToken]);

  const buildImageSource = (item) => {
    const cachedUri = cachedUris[item.id];
    const mediaSource = getMediaSource(item.resource, cleanServer, cleanToken);
    const fullUrl = cachedUri || mediaSource.uri || '';
    const hasQueryParams = fullUrl.includes('openapiId=') || fullUrl.includes('token=');
    const secureUrl =
      cleanToken &&
      !cachedUri &&
      !hasQueryParams &&
      (fullUrl.startsWith('http://') || fullUrl.startsWith('https://'))
        ? `${fullUrl}${fullUrl.includes('?') ? '&' : '?'}openapiId=${cleanToken}&token=${cleanToken}`
        : fullUrl;

    return {
      uri: secureUrl,
      headers: cleanToken && !cachedUri ? { Authorization: `Bearer ${cleanToken}` } : {},
    };
  };

  const handleImageError = async (item) => {
    if (!cleanToken) {
      setFailedImages((prev) => ({ ...prev, [item.id]: true }));
      return;
    }
    try {
      const localUri = await downloadImageToCache({
        resource: item.resource,
        baseUrl: cleanServer,
        token: cleanToken,
      });
      if (localUri && localUri.startsWith('file://')) {
        setCachedUris((prev) => ({ ...prev, [item.id]: localUri }));
        setFailedImages((prev) => ({ ...prev, [item.id]: false }));
      } else {
        setFailedImages((prev) => ({ ...prev, [item.id]: true }));
      }
    } catch (err) {
      console.warn('[ResourcesScreen] Bild-Fallback fehlgeschlagen:', err?.message || err);
      setFailedImages((prev) => ({ ...prev, [item.id]: true }));
    }
  };

  const handleDownloadAndShare = async (item) => {
    try {
      setDownloadingId(item.id);
      await downloadAndShareFile({
        resource: item.resource,
        baseUrl: cleanServer,
        token: cleanToken,
      });
    } catch (err) {
      console.error('[ResourcesScreen] Download-Fehler:', err);
      Alert.alert(
        t('resources.downloadErrorTitle'),
        err?.message || t('resources.downloadErrorBody')
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const renderThumbnail = (item) => {
    if (item.kind === 'image') {
      const imageSource = buildImageSource(item);
      const isFailed = failedImages[item.id];

      if (isFailed || !imageSource.uri) {
        return (
          <Pressable
            onPress={() => handleImageError(item)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 10,
              backgroundColor: colors.background,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RefreshCw size={18} color={colors.warning} />
          </Pressable>
        );
      }

      return (
        <Pressable
          onPress={() => setSelectedItem(item)}
          style={{
            width: 48,
            height: 48,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Image
            source={imageSource}
            style={{ width: 48, height: 48 }}
            contentFit="cover"
            transition={150}
            onError={() => handleImageError(item)}
          />
        </Pressable>
      );
    }

    if (item.kind === 'video') {
      return (
        <Pressable
          onPress={() => setSelectedItem(item)}
          style={{
            width: 48,
            height: 48,
            borderRadius: 10,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Play size={18} color={colors.primary} />
        </Pressable>
      );
    }

    return (
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 10,
          backgroundColor: colors.background,
          borderWidth: 1,
          borderColor: colors.border,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <FileText size={18} color={colors.link} />
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }} className="flex-1 px-4 pt-3">
      {/* Title Header */}
      <View className="mb-3">
        <Text style={{ color: colors.foreground }} className="text-lg font-bold">{t('resources.title')}</Text>
        <Text style={{ color: colors.mutedForeground }} className="text-xs">
          {t('resources.subtitle', { count: extractedResources.length })}
        </Text>
      </View>

      <FlatList
        style={{ flex: 1 }}
        data={extractedResources}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => {
          const isDownloading = downloadingId === item.id;
          const sizeText = formatFileSize(item.size);
          return (
            <View
              style={{
                backgroundColor: colors.card,
                borderColor: colors.borderSoft,
                borderWidth: 1,
                borderRadius: 18,
              }}
              className="flex-row items-center justify-between p-3.5 mb-2.5"
            >
              <TouchableOpacity
                onPress={() => {
                  if (item.kind === 'video' || item.kind === 'image') {
                    setSelectedItem(item);
                  }
                }}
                disabled={item.kind !== 'video' && item.kind !== 'image'}
                activeOpacity={0.75}
                style={{ gap: 12, flex: 1, minWidth: 0, marginRight: 10 }}
                className="flex-row items-center"
              >
                {renderThumbnail(item)}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={{ color: colors.foreground }}
                    className="text-sm font-semibold"
                  >
                    {item.filename}
                  </Text>
                  <Text numberOfLines={1} style={{ color: colors.mutedForeground }} className="text-xs mt-0.5">
                    {sizeText ? `${sizeText} • ` : ''}
                    {item.memoSnippet ? item.memoSnippet : t('resources.noSnippet')}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handleDownloadAndShare(item)}
                disabled={isDownloading}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={t('resources.downloadLabel', { name: item.filename })}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  backgroundColor: colors.background,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isDownloading ? (
                  <ActivityIndicator size="small" color={colors.link} />
                ) : (
                  <Download size={16} color={colors.mutedForeground} />
                )}
              </TouchableOpacity>
            </View>
          );
        }}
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
            <View
              style={{
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              }}
              className="w-14 h-14 rounded-2xl items-center justify-center mb-3"
            >
              <Paperclip size={24} color={colors.subtleForeground} />
            </View>
            <Text style={{ color: colors.foreground }} className="text-base font-semibold mb-1">
              {t('resources.emptyTitle')}
            </Text>
            <Text style={{ color: colors.mutedForeground }} className="text-xs text-center max-w-[240px]">
              {t('resources.emptyBody')}
            </Text>
          </View>
        }
      />

      {/* Fullscreen Image Preview Modal */}
      {Boolean(selectedItem) && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setSelectedItem(null)}
        >
          <Pressable
            onPress={() => setSelectedItem(null)}
            style={{
              flex: 1,
              backgroundColor: '#000000',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {/* Modal Top Controls */}
            <View
              style={{
                position: 'absolute',
                top: 48,
                left: 20,
                right: 20,
                zIndex: 20,
                flexDirection: 'row',
                justifyContent: 'flex-end',
                gap: 10,
              }}
            >
              <TouchableOpacity
                onPress={() => selectedItem && handleDownloadAndShare(selectedItem)}
                disabled={downloadingId === selectedItem?.id}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: colors.popover,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: colors.inputBorder,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                {downloadingId === selectedItem?.id ? (
                  <ActivityIndicator size="small" color={colors.link} />
                ) : (
                  <Download size={18} color={colors.foreground} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSelectedItem(null)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                style={{
                  width: 40,
                  height: 40,
                  backgroundColor: colors.popover,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderColor: colors.inputBorder,
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <X size={20} color={colors.foreground} />
              </TouchableOpacity>
            </View>

            {selectedItem && selectedItem.kind === 'video' ? (
              <Pressable onPress={(e) => e.stopPropagation?.()}>
                <InlineVideoPlayer
                  resource={selectedItem.resource}
                  serverUrl={cleanServer}
                  accessToken={cleanToken}
                  width={Math.min(Math.floor((windowWidth || 360) - 32), 460)}
                  autoPlay={true}
                  isDownloading={downloadingId === selectedItem.id}
                  onDownload={() => handleDownloadAndShare(selectedItem)}
                  onClose={() => setSelectedItem(null)}
                />
              </Pressable>
            ) : selectedItem ? (
              <Image
                source={buildImageSource(selectedItem)}
                style={{ width: '96%', height: '82%' }}
                contentFit="contain"
                transition={200}
              />
            ) : null}
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

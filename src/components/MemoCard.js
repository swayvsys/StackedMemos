import React, { useState, useEffect, useRef, useMemo, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  Modal,
  Alert,
  ActivityIndicator,
  Linking,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import {
  MoreHorizontal,
  Pencil,
  Copy,
  Archive,
  Trash2,
  Lock,
  Users,
  Globe,
  Check,
  Clock,
  FileText,
  Download,
  X,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Pin,
  SmilePlus,
  MessageCircle,
  SquarePen,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatRelativeTime } from '../utils/formatDate';
import UserAvatar from './UserAvatar';
import {
  extractMemoResources,
  getMediaSource,
  classifyResourceType,
  downloadAndShareFile,
  downloadImageToCache,
  formatFileSize,
} from '../utils/attachmentHelper';
import {
  normalizeClickableUrl,
  parseMemoLineTokens,
  extractStandaloneWebLink,
  extractInlinePreviewUrls,
} from '../utils/linkParser';
import LinkPreviewCard from './LinkPreviewCard';
import InlineVideoPlayer from './InlineVideoPlayer';
import {
  getCodeFenceMask,
  parseCheckboxLine,
  toggleCheckboxAtLine,
} from '../utils/checklistHelper';
import {
  QUICK_REACTION_EMOJIS,
  groupMemoReactions,
} from '../utils/reactionHelper';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

function MemoCard({
  memo,
  username = 'User',
  avatarUrl = '',
  serverUrl = '',
  accessToken = '',
  onDelete,
  onArchive,
  onUpdate,
  onTagPress,
  linkPreviewsEnabled = true,
  linkTapBehavior = 'open',
  currentUserKeys = [],
  onTogglePin,
  onToggleReaction,
  onOpenComments,
  onOpenAdvancedEditor,
}) {
  const { colors, isTerminal, monoFont, cardRadius, terminal } = useTheme();
  const { t, language } = useI18n();
  const [showMenu, setShowMenu] = useState(false);
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [storedToken, setStoredToken] = useState('');
  const [storedServer, setStoredServer] = useState('');
  const [downloadingResId, setDownloadingResId] = useState(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(null);
  const [cachedUris, setCachedUris] = useState({});
  const [loadingImages, setLoadingImages] = useState({});
  const [failedImages, setFailedImages] = useState({});
  const { width: windowWidth } = useWindowDimensions();
  const [measuredGalleryWidth, setMeasuredGalleryWidth] = useState(0);
  const [optimisticContent, setOptimisticContent] = useState(null);
  const latestDesiredContentRef = useRef(null);
  const isFlushingCheckboxRef = useRef(false);
  const fallbackAttemptedRef = useRef({});
  const galleryWidth =
    measuredGalleryWidth > 60
      ? measuredGalleryWidth
      : Math.max(200, Math.floor((windowWidth || 360) - 66));
  const tileGap = 6;
  const halfTileWidth = Math.max(80, Math.floor((galleryWidth - tileGap) / 2));

  // Sync / Fallback: Token und Server-URL nur aus AsyncStorage laden, falls Props fehlen
  useEffect(() => {
    if (serverUrl && accessToken) return undefined;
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
      } catch (e) {
        // ignore
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [serverUrl, accessToken]);

  // Effektive Server-URL und Access-Token ermitteln (Props -> Memo -> AsyncStorage)
  const cleanServer = (serverUrl || memo.serverUrl || storedServer || '')
    .trim()
    .replace(/\/+$/, '');

  const rawToken = accessToken || storedToken || '';
  let cleanToken = String(rawToken || '').trim().replace(/^["']|["']$/g, '');
  if (cleanToken.toLowerCase().startsWith('bearer ')) {
    cleanToken = cleanToken.slice(7).trim();
  }
  cleanToken = cleanToken.replace(/^["']|["']$/g, '').trim();

  const relativeTime = formatRelativeTime(memo.createTime || memo.timestamp, language);
  const rawMemoContent =
    typeof memo.content === 'string' ? memo.content : String(memo.content || '');
  const effectiveContent =
    optimisticContent !== null ? optimisticContent : rawMemoContent;

  const handleCopy = async () => {
    setShowMenu(false);
    try {
      await Clipboard.setStringAsync(effectiveContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn('[MemoCard] Copy failed:', err);
      Alert.alert(
        t('card.copyErrorTitle'),
        t('card.copyErrorBody')
      );
    }
  };

  const handleArchive = () => {
    setShowMenu(false);
    if (onArchive) onArchive(memo);
  };

  const handleToggleEdit = () => {
    if (isEditing) {
      setIsEditing(false);
      setEditContent('');
      return;
    }
    setShowMenu(false);
    setEditContent(effectiveContent);
    setIsEditing(true);
  };

  const handleToggleCheckbox = async (lineIdx) => {
    if (memo.isPendingSync || !onUpdate) return;
    const baseContent =
      latestDesiredContentRef.current !== null
        ? latestDesiredContentRef.current
        : effectiveContent;
    const nextContent = toggleCheckboxAtLine(baseContent, lineIdx);
    if (nextContent === baseContent) return;

    setOptimisticContent(nextContent);
    latestDesiredContentRef.current = nextContent;

    if (isFlushingCheckboxRef.current) return;

    isFlushingCheckboxRef.current = true;
    try {
      while (latestDesiredContentRef.current !== null) {
        const targetContent = latestDesiredContentRef.current;
        latestDesiredContentRef.current = null;
        const ok = await onUpdate(memo, targetContent);
        if (!ok) {
          setOptimisticContent(null);
          latestDesiredContentRef.current = null;
          break;
        }
      }
    } finally {
      isFlushingCheckboxRef.current = false;
      if (latestDesiredContentRef.current === null) {
        setOptimisticContent(null);
      }
    }
  };

  const handleSaveEdit = async () => {
    if (isSavingEdit || !onUpdate) return;
    if (!editContent.trim() && resources.length === 0) {
      Alert.alert(t('common.notice'), t('card.emptyMemo'));
      return;
    }
    setIsSavingEdit(true);
    try {
      const ok = await onUpdate(memo, editContent);
      if (ok) {
        setIsEditing(false);
      }
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDelete = () => {
    setShowMenu(false);
    Alert.alert(
      t('card.deleteTitle'),
      t('card.deleteBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => onDelete && onDelete(memo),
        },
      ]
    );
  };

  const handleDownloadAndShare = async (res) => {
    const resKey = res.id || res.name || res.filename;
    try {
      setDownloadingResId(resKey);
      await downloadAndShareFile({
        resource: res,
        baseUrl: cleanServer,
        token: cleanToken,
      });
    } catch (err) {
      console.error('[MemoCard] Fehler beim Downloaden/Teilen:', err);
      Alert.alert(
        t('card.downloadErrorTitle'),
        err.message || t('card.downloadErrorBody')
      );
    } finally {
      setDownloadingResId(null);
    }
  };

  // Automatischer Fallback: Falls nativ 401 auftritt, lade Bild per FileSystem in den Cache
  const handleImageError = async (res, mediaSource, resKey, forceRetry = false) => {
    if (!forceRetry && fallbackAttemptedRef.current[resKey]) {
      setFailedImages((prev) => ({ ...prev, [resKey]: true }));
      return;
    }
    fallbackAttemptedRef.current[resKey] = true;

    console.warn(
      '[MemoCard] Native image load failed, activating download fallback for:',
      res?.filename || res?.name || resKey
    );
    if (!cleanToken) {
      setFailedImages((prev) => ({ ...prev, [resKey]: true }));
      return;
    }

    try {
      setLoadingImages((prev) => ({ ...prev, [resKey]: true }));
      const localUri = await downloadImageToCache({
        resource: res,
        baseUrl: cleanServer,
        token: cleanToken,
      });

      if (localUri && localUri.startsWith('file://')) {
        setCachedUris((prev) => ({ ...prev, [resKey]: localUri }));
        setFailedImages((prev) => ({ ...prev, [resKey]: false }));
      } else {
        setFailedImages((prev) => ({ ...prev, [resKey]: true }));
      }
    } catch (err) {
      console.error('[MemoCard] Download-Fallback fehlgeschlagen:', err.message);
      setFailedImages((prev) => ({ ...prev, [resKey]: true }));
    } finally {
      setLoadingImages((prev) => ({ ...prev, [resKey]: false }));
    }
  };

  const renderVisibilityIcon = () => {
    if (memo.visibility === 'PUBLIC') {
      return <Globe size={12} color={colors.subtleForeground} />;
    }
    if (memo.visibility === 'PROTECTED') {
      return <Users size={12} color={colors.subtleForeground} />;
    }
    return <Lock size={12} color={colors.subtleForeground} />;
  };

  const openUrlNow = async (safeUrl) => {
    try {
      await Linking.openURL(safeUrl);
    } catch (err) {
      console.warn('[MemoCard] Link konnte nicht geöffnet werden:', safeUrl, err);
      Alert.alert(
        t('card.openLinkTitle'),
        safeUrl
      );
    }
  };

  const handleOpenLink = async (rawUrl) => {
    const safeUrl = normalizeClickableUrl(rawUrl);
    if (!safeUrl) return;

    if (linkTapBehavior === 'ask') {
      Alert.alert(t('card.openLinkTitle'), safeUrl, [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.copy'),
          onPress: async () => {
            try {
              await Clipboard.setStringAsync(safeUrl);
            } catch (_e) {
              // ignore
            }
          },
        },
        { text: t('card.openInBrowser'), onPress: () => openUrlNow(safeUrl) },
      ]);
      return;
    }

    await openUrlNow(safeUrl);
  };

  // Content formatting: interactive synced checkboxes, clickable links, #tags, and preview cards
  const renderContent = (text) => {
    if (!text) return null;
    const safeText = typeof text === 'string' ? text : String(text || '');
    const lines = safeText.split('\n');
    const codeFenceMask = getCodeFenceMask(lines);
    const standaloneUrls = new Set();

    const renderLineTokens = (tokens) =>
      tokens.map((token, tIdx) => {
        if (token.type === 'tag') {
          return (
            <Text
              key={`t-${tIdx}`}
              onPress={onTagPress ? () => onTagPress(token.tag) : undefined}
              style={{ color: colors.tag, fontWeight: '500' }}
            >
              {token.displayText}
            </Text>
          );
        }
        if (token.type === 'link') {
          return (
            <Text
              key={`t-${tIdx}`}
              onPress={() => handleOpenLink(token.url)}
              accessibilityRole="link"
              style={{ color: colors.link, textDecorationLine: 'underline' }}
            >
              {token.displayText}
            </Text>
          );
        }
        return token.value;
      });

    const renderedLines = lines.map((line, lIdx) => {
      const checkbox = !codeFenceMask[lIdx] ? parseCheckboxLine(line) : null;
      if (checkbox) {
        const labelTokens = parseMemoLineTokens(checkbox.label);
        const hasInteractiveToken = labelTokens.some(
          (tok) => tok.type === 'link' || tok.type === 'tag'
        );
        const canToggle = Boolean(onUpdate && !memo.isPendingSync);
        return (
          <View
            key={`l-${lIdx}`}
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              paddingLeft: checkbox.indentLevel * 18,
              marginBottom: 4,
            }}
          >
            <TouchableOpacity
              onPress={() => handleToggleCheckbox(lIdx)}
              disabled={!canToggle}
              activeOpacity={0.7}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: checkbox.checked,
                disabled: !canToggle,
              }}
              accessibilityLabel={checkbox.label || 'Checkbox'}
              style={{
                width: 20,
                height: 20,
                borderRadius: isTerminal ? 4 : 6,
                marginTop: 2,
                marginRight: 10,
                borderWidth: checkbox.checked ? 0 : 1.5,
                borderColor: checkbox.checked
                  ? colors.primary
                  : colors.subtleForeground,
                backgroundColor: checkbox.checked ? colors.primary : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: canToggle ? 1 : 0.6,
              }}
            >
              {checkbox.checked && (
                <Check size={13} color={colors.primaryForeground} strokeWidth={3} />
              )}
            </TouchableOpacity>
            <Text
              onPress={
                canToggle && !hasInteractiveToken
                  ? () => handleToggleCheckbox(lIdx)
                  : undefined
              }
              style={{
                flex: 1,
                color: checkbox.checked
                  ? colors.mutedForeground
                  : colors.foreground,
                textDecorationLine: checkbox.checked ? 'line-through' : 'none',
                fontFamily: monoFont,
                fontSize: isTerminal ? 14.5 : 16,
                lineHeight: isTerminal ? 22 : 24,
              }}
            >
              {checkbox.label ? renderLineTokens(labelTokens) : ' '}
            </Text>
          </View>
        );
      }

      const tokens = parseMemoLineTokens(line);
      const renderedLine = (
        <Text
          key={`l-${lIdx}`}
          className="text-base leading-relaxed mb-0.5"
          style={{
            color: colors.foreground,
            fontFamily: monoFont,
            fontSize: isTerminal ? 14.5 : 16,
            lineHeight: isTerminal ? 22 : 24,
            marginBottom: 2,
          }}
        >
          {renderLineTokens(tokens)}
        </Text>
      );

      const standalone = extractStandaloneWebLink(line);
      if (standalone && linkPreviewsEnabled) {
        standaloneUrls.add(standalone.url);
        return (
          <LinkPreviewCard
            key={`l-card-${lIdx}-${standalone.url}`}
            url={standalone.url}
            serverUrl={cleanServer}
            accessToken={cleanToken}
            onPress={handleOpenLink}
            fallback={renderedLine}
          />
        );
      }

      return renderedLine;
    });

    if (!linkPreviewsEnabled) {
      return renderedLines;
    }

    const inlinePreviewUrls = extractInlinePreviewUrls(
      safeText,
      standaloneUrls,
      2
    );

    if (inlinePreviewUrls.length === 0) {
      return renderedLines;
    }

    return (
      <>
        {renderedLines}
        <View style={{ marginTop: 4, gap: 4 }}>
          {inlinePreviewUrls.map((previewUrl) => (
            <LinkPreviewCard
              key={`inline-card-${previewUrl}`}
              url={previewUrl}
              serverUrl={cleanServer}
              accessToken={cleanToken}
              onPress={handleOpenLink}
              fallback={null}
            />
          ))}
        </View>
      </>
    );
  };

  // Anhänge rendern (Bilder, Videos, Dokumente)
  const resources = useMemo(() => extractMemoResources(memo), [memo]);
  const groupedReactions = useMemo(
    () => groupMemoReactions(memo.reactions, currentUserKeys),
    [memo.reactions, currentUserKeys]
  );
  const imageResources = useMemo(() => {
    const imgs = [];
    resources.forEach((res, index) => {
      if (classifyResourceType(res) === 'image') {
        imgs.push({ res, index });
      }
    });
    return imgs;
  }, [resources]);

  const renderAttachments = () => {
    if (!resources || resources.length === 0) return null;

    const images = [];
    const videos = [];
    const files = [];

    resources.forEach((res, index) => {
      const type = classifyResourceType(res);
      if (type === 'image') images.push({ res, index });
      else if (type === 'video') videos.push({ res, index });
      else files.push({ res, index });
    });

    return (
      <View
        style={{ marginTop: 10, gap: 10 }}
        onLayout={(e) => {
          const w = Math.floor(e?.nativeEvent?.layout?.width || 0);
          if (w > 60 && Math.abs(w - measuredGalleryWidth) > 2) {
            setMeasuredGalleryWidth(w);
          }
        }}
      >
        {/* 1. Bilder (Thumbnail / Grid mit expliziten Pixelmassen & Vollbild-Modal) */}
        {images.length > 0 && renderImageGallery(images)}

        {/* 2. Videos (nativer Video-Player Fallback) */}
        {videos.map(({ res, index }) => renderVideoPlayer(res, index))}

        {/* 3. Sonstige Dateien (kompakte Dateikarte mit Download/Share) */}
        {files.map(({ res, index }) => renderFileCard(res, index))}
      </View>
    );
  };

  // Helper to resolve an authenticated image source object for a resource
  const buildImageSource = (res, index, { thumbnail = false } = {}) => {
    const resKey = res.id || res.name || `img-${index}`;
    const mediaSource = getMediaSource(res, cleanServer, cleanToken);
    const cachedUri = cachedUris[resKey];
    const fullImageUrl = cachedUri || mediaSource.uri || '';
    const hasQueryParams = fullImageUrl.includes('openapiId=') || fullImageUrl.includes('token=');
    let secureImageUrl =
      cleanToken &&
      !cachedUri &&
      !hasQueryParams &&
      (fullImageUrl.startsWith('http://') || fullImageUrl.startsWith('https://'))
        ? `${fullImageUrl}${fullImageUrl.includes('?') ? '&' : '?'}openapiId=${cleanToken}&token=${cleanToken}`
        : fullImageUrl;

    const isAnimatedOrVector =
      /image\/(gif|svg)/i.test(res?.type || res?.mimeType || '') ||
      /\.(gif|svg)$/i.test(res?.filename || res?.name || '');
    const isMemosFileRoute =
      secureImageUrl.includes('/file/attachments/') ||
      secureImageUrl.includes('/file/resources/');
    if (
      thumbnail &&
      !cachedUri &&
      !isAnimatedOrVector &&
      isMemosFileRoute &&
      (secureImageUrl.startsWith('http://') || secureImageUrl.startsWith('https://')) &&
      !secureImageUrl.includes('thumbnail=')
    ) {
      secureImageUrl = `${secureImageUrl}${secureImageUrl.includes('?') ? '&' : '?'}thumbnail=true`;
    }

    const baseHeaders =
      mediaSource.headers && Object.keys(mediaSource.headers).length > 0
        ? mediaSource.headers
        : cleanToken
        ? { Authorization: `Bearer ${cleanToken}` }
        : {};

    return {
      resKey,
      mediaSource,
      cachedUri,
      effectiveSource: {
        uri: secureImageUrl,
        headers: !cachedUri ? baseHeaders : {},
      },
    };
  };

  // Full-resolution sources for the gallery lightbox
  const gallerySources = imageResources.map(({ res, index }) =>
    buildImageSource(res, index, { thumbnail: false }).effectiveSource
  );
  const activeLightboxSource =
    selectedImageIndex !== null ? gallerySources[selectedImageIndex] || null : null;

  const renderSingleImageItem = (
    res,
    index,
    galleryIdx,
    { width, height, marginRight = 0, overlayCount = 0 }
  ) => {
    const { resKey, mediaSource, cachedUri, effectiveSource } = buildImageSource(
      res,
      index,
      { thumbnail: true }
    );
    const isLoading = loadingImages[resKey];
    const isFailed = failedImages[resKey];

    const safeW = Math.max(60, Math.floor(width));
    const safeH = Math.max(60, Math.floor(height));

    const containerStyle = {
      width: safeW,
      height: safeH,
      marginRight,
      overflow: 'hidden',
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      position: 'relative',
    };

    const imageStyle = {
      width: safeW,
      height: safeH,
    };

    // Wait for token to avoid unauthenticated 401 image requests
    if (!cleanToken && !cachedUri) {
      return (
        <View
          key={resKey}
          style={[
            containerStyle,
            {
              justifyContent: 'center',
              alignItems: 'center',
            },
          ]}
        >
          <ActivityIndicator size="small" color={colors.link} />
        </View>
      );
    }

    if (isFailed) {
      return (
        <TouchableOpacity
          key={resKey}
          activeOpacity={0.85}
          onPress={() => handleImageError(res, mediaSource, resKey, true)}
          style={[
            containerStyle,
            {
              justifyContent: 'center',
              alignItems: 'center',
              padding: 12,
            },
          ]}
        >
          <RefreshCw size={20} color={colors.warning} />
          <Text
            style={{
              color: colors.mutedForeground,
              fontSize: 11,
              marginTop: 6,
              textAlign: 'center',
            }}
          >
            {t('card.tapToReload')}
          </Text>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        key={resKey}
        activeOpacity={0.88}
        onPress={() => setSelectedImageIndex(galleryIdx)}
        style={containerStyle}
      >
        <Image
          key={`${effectiveSource.uri}-${cleanToken ? cleanToken.slice(-8) : 'none'}`}
          source={effectiveSource}
          style={imageStyle}
          contentFit="cover"
          transition={200}
          onError={(e) => {
            console.warn(
              '[MemoCard] Image load failed:',
              res?.filename || res?.name || resKey,
              e?.error || e?.nativeEvent?.error
            );
            handleImageError(res, mediaSource, resKey);
          }}
        />
        {overlayCount > 0 && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.56)',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '800' }}>
              +{overlayCount}
            </Text>
          </View>
        )}
        {isLoading && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(24,24,27,0.6)',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <ActivityIndicator size="small" color={colors.link} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  const renderImageGallery = (images) => {
    if (images.length === 1) {
      return (
        <View style={{ width: galleryWidth, height: 240 }}>
          {renderSingleImageItem(images[0].res, images[0].index, 0, {
            width: galleryWidth,
            height: 240,
          })}
        </View>
      );
    }

    if (images.length === 2) {
      return (
        <View style={{ flexDirection: 'row', width: galleryWidth, height: 175 }}>
          {images.map(({ res, index }, gIdx) =>
            renderSingleImageItem(res, index, gIdx, {
              width: halfTileWidth,
              height: 175,
              marginRight: gIdx === 0 ? tileGap : 0,
            })
          )}
        </View>
      );
    }

    if (images.length === 3) {
      return (
        <View style={{ width: galleryWidth, height: 185 + tileGap + 135 }}>
          {renderSingleImageItem(images[0].res, images[0].index, 0, {
            width: galleryWidth,
            height: 185,
          })}
          <View
            style={{
              flexDirection: 'row',
              width: galleryWidth,
              height: 135,
              marginTop: tileGap,
            }}
          >
            {[1, 2].map((gIdx) =>
              renderSingleImageItem(images[gIdx].res, images[gIdx].index, gIdx, {
                width: halfTileWidth,
                height: 135,
                marginRight: gIdx === 1 ? tileGap : 0,
              })
            )}
          </View>
        </View>
      );
    }

    const overflowCount = images.length > 4 ? images.length - 4 : 0;
    return (
      <View style={{ width: galleryWidth, height: 140 + tileGap + 140 }}>
        <View style={{ flexDirection: 'row', width: galleryWidth, height: 140 }}>
          {[0, 1].map((gIdx) =>
            renderSingleImageItem(images[gIdx].res, images[gIdx].index, gIdx, {
              width: halfTileWidth,
              height: 140,
              marginRight: gIdx === 0 ? tileGap : 0,
            })
          )}
        </View>
        <View
          style={{
            flexDirection: 'row',
            width: galleryWidth,
            height: 140,
            marginTop: tileGap,
          }}
        >
          {[2, 3].map((gIdx) =>
            renderSingleImageItem(images[gIdx].res, images[gIdx].index, gIdx, {
              width: halfTileWidth,
              height: 140,
              marginRight: gIdx === 2 ? tileGap : 0,
              overlayCount: gIdx === 3 ? overflowCount : 0,
            })
          )}
        </View>
      </View>
    );
  };

  // Inline video player (lazy-mounts expo-video when tapped to avoid FlatList codec pressure)
  const renderVideoPlayer = (res, index) => {
    const resKey = res.id || res.name || `vid-${index}`;
    const isDownloading = downloadingResId === resKey;

    return (
      <InlineVideoPlayer
        key={resKey}
        resource={res}
        serverUrl={cleanServer}
        accessToken={cleanToken}
        width={galleryWidth}
        isDownloading={isDownloading}
        onDownload={() => handleDownloadAndShare(res)}
      />
    );
  };

  const renderFileCard = (res, index) => {
    const resKey = res.id || res.name || `file-${index}`;
    const isDownloading = downloadingResId === resKey;
    const fileName = res.filename || res.name || 'Dokument';
    const sizeText = formatFileSize(Number(res.size));

    return (
      <TouchableOpacity
        key={resKey}
        onPress={() => handleDownloadAndShare(res)}
        disabled={isDownloading}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={fileName}
        style={{
          backgroundColor: colors.background,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 12,
          paddingVertical: 10,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
            minWidth: 0,
            marginRight: 10,
          }}
        >
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 10,
            }}
          >
            <FileText size={18} color={colors.link} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              ellipsizeMode="middle"
              style={{ color: colors.foreground, fontSize: 13, fontWeight: '500' }}
            >
              {fileName}
            </Text>
            {sizeText ? (
              <Text style={{ color: colors.mutedForeground, fontSize: 11, marginTop: 2 }}>
                {sizeText}
              </Text>
            ) : null}
          </View>
        </View>

        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: colors.card,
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
        </View>
      </TouchableOpacity>
    );
  };

  const displayName = memo.creatorName || username;

  return (
    <View
      style={{
        backgroundColor: isEditing ? colors.cardEditing : colors.card,
        borderColor: isEditing
          ? colors.primaryBorderStrong
          : isTerminal
          ? colors.border
          : colors.borderSoft,
        borderWidth: isEditing ? 1.5 : 1,
        borderRadius: cardRadius,
        padding: 16,
        marginBottom: 14,
      }}
    >
      {/* Card Header: Avatar + User + Relative Time + ... Menu */}
      <View className="flex-row items-center justify-between mb-3">
        <View
          style={{ gap: 12, flex: 1, marginRight: 8 }}
          className="flex-row items-center"
        >
          <UserAvatar
            avatarUrl={memo.creatorAvatarUrl || avatarUrl}
            name={displayName}
            size={32}
            accessToken={cleanToken}
          />
          <View style={{ flex: 1 }}>
            <Text
              numberOfLines={1}
              style={{ color: colors.foreground, fontFamily: monoFont }}
              className="text-sm font-semibold"
            >
              {isTerminal && terminal && (
                <Text style={{ color: colors.primary }}>{terminal.cardPrefix}</Text>
              )}
              {displayName}
            </Text>
            <View style={{ gap: 6 }} className="flex-row items-center">
              <Text
                style={{ color: colors.mutedForeground, fontFamily: monoFont }}
                className="text-xs"
              >
                {isTerminal ? `[${relativeTime}]` : relativeTime}
              </Text>
              <Text style={{ color: colors.subtleForeground }} className="text-xs">•</Text>
              {renderVisibilityIcon()}
              {memo.pinned && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primaryBorder,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 6,
                    paddingVertical: 1,
                    marginLeft: 2,
                  }}
                >
                  <Pin size={9} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 9, fontWeight: '700' }}>
                    {t('card.pinnedBadge')}
                  </Text>
                </View>
              )}
              {memo.isPendingSync && (
                <View
                  style={{
                    backgroundColor: colors.warningSoft,
                    borderColor: colors.warningBorder,
                    borderWidth: 1,
                    borderRadius: 999,
                  }}
                  className="flex-row items-center ml-1.5 px-2 py-0.5"
                >
                  <Clock size={10} color={colors.warning} />
                  <Text style={{ color: colors.warning }} className="text-[10px] font-medium ml-1">
                    {t('card.pendingSync')}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Top-right actions: Save (when editing) + Pencil + 3-Dots Menu */}
        <View style={{ gap: 6 }} className="flex-row items-center">
          {isEditing && (
            <TouchableOpacity
              onPress={handleSaveEdit}
              disabled={isSavingEdit}
              activeOpacity={0.8}
              style={{
                backgroundColor: colors.primary,
                borderRadius: 999,
                paddingHorizontal: 12,
                paddingVertical: 5,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {isSavingEdit ? (
                <ActivityIndicator size="small" color={colors.primaryForeground} />
              ) : (
                <>
                  <Check size={13} color={colors.primaryForeground} />
                  <Text
                    style={{
                      color: colors.primaryForeground,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {t('common.save')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
          {!isEditing && copied && (
            <View style={{ gap: 4 }} className="flex-row items-center mr-1">
              <Check size={14} color={colors.primary} />
              <Text style={{ color: colors.primary }} className="text-[11px]">{t('common.copied')}</Text>
            </View>
          )}
          {onUpdate && !memo.isPendingSync && (
            <TouchableOpacity
              onPress={handleToggleEdit}
              disabled={isSavingEdit}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityLabel={
                isEditing ? t('card.editCancelLabel') : t('card.editLabel')
              }
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: isEditing
                  ? colors.primarySoftStrong
                  : 'transparent',
                borderColor: isEditing
                  ? colors.primaryBorderStrong
                  : 'transparent',
                borderWidth: isEditing ? 1 : 0,
              }}
            >
              <Pencil size={15} color={isEditing ? colors.tag : colors.mutedForeground} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setShowMenu(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            className="w-7 h-7 rounded-lg items-center justify-center"
          >
            <MoreHorizontal size={18} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Card Body: Inline Edit Mode or Formatted Content */}
      <View className="pt-0.5">
        {isEditing ? (
          <TextInput
            value={editContent}
            onChangeText={setEditContent}
            multiline
            autoFocus
            editable={!isSavingEdit}
            placeholder={t('card.editPlaceholder')}
            placeholderTextColor={colors.subtleForeground}
            textAlignVertical="top"
            style={{
              backgroundColor: colors.background,
              borderColor: colors.inputBorder,
              borderWidth: 1,
              borderRadius: isTerminal ? 8 : 14,
              padding: 12,
              minHeight: 92,
              color: colors.foreground,
              fontFamily: monoFont,
              fontSize: isTerminal ? 14 : 15,
              lineHeight: 22,
            }}
          />
        ) : (
          renderContent(effectiveContent)
        )}
      </View>

      {/* Card Attachments: Bilder, Videos, Dateien */}
      {renderAttachments()}

      {/* Footer: Reactions + Quick Emoji Picker + Comments */}
      {!memo.isPendingSync && (onToggleReaction || onOpenComments) && (() => {
        const commentCount = Number(memo.commentCount || 0);
        return (
          <View style={{ marginTop: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1 }}>
                {groupedReactions.map((entry) => (
                  <TouchableOpacity
                    key={`${memo.id || memo.name}-rx-${entry.emoji}`}
                    onPress={() => onToggleReaction?.(memo, entry.emoji, entry.myReaction)}
                    activeOpacity={0.75}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor: entry.reactedByMe ? colors.primarySoftStrong : colors.background,
                      borderColor: entry.reactedByMe ? colors.primary : colors.border,
                      borderWidth: 1,
                    }}
                  >
                    <Text style={{ fontSize: 12 }}>{entry.emoji}</Text>
                    <Text
                      style={{
                        color: entry.reactedByMe ? colors.primary : colors.mutedForeground,
                        fontSize: 11,
                        fontWeight: '600',
                      }}
                    >
                      {entry.count}
                    </Text>
                  </TouchableOpacity>
                ))}

                {onToggleReaction && (
                  <TouchableOpacity
                    onPress={() => setShowReactionPicker((prev) => !prev)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityLabel={t('card.addReaction')}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: 13,
                      backgroundColor: showReactionPicker ? colors.primarySoft : colors.background,
                      borderColor: showReactionPicker ? colors.primaryBorder : colors.border,
                      borderWidth: 1,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <SmilePlus size={13} color={showReactionPicker ? colors.primary : colors.mutedForeground} />
                  </TouchableOpacity>
                )}
              </View>

              {onOpenComments && (
                <TouchableOpacity
                  onPress={() => onOpenComments(memo)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityLabel={t('card.commentsLabel')}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 1,
                  }}
                >
                  <MessageCircle size={12} color={colors.mutedForeground} />
                  {commentCount > 0 && (
                    <Text style={{ color: colors.mutedForeground, fontSize: 11, fontWeight: '600' }}>
                      {commentCount}
                    </Text>
                  )}
                </TouchableOpacity>
              )}
            </View>

            {showReactionPicker && onToggleReaction && (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 6,
                  marginTop: 8,
                  padding: 6,
                  borderRadius: 12,
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderWidth: 1,
                }}
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => {
                  const existing = groupedReactions.find((g) => g.emoji === emoji);
                  return (
                    <TouchableOpacity
                      key={`pick-${emoji}`}
                      onPress={() => {
                        setShowReactionPicker(false);
                        onToggleReaction(memo, emoji, existing?.myReaction || null);
                      }}
                      activeOpacity={0.7}
                      style={{
                        width: 34,
                        height: 32,
                        borderRadius: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: existing?.reactedByMe ? colors.primarySoftStrong : 'transparent',
                      }}
                    >
                      <Text style={{ fontSize: 17 }}>{emoji}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        );
      })()}

      {/* Fullscreen Image Lightbox Modal with Prev/Next Navigation */}
      {Boolean(activeLightboxSource && activeLightboxSource.uri) && (
        <Modal
          visible={true}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setSelectedImageIndex(null)}
        >
          <Pressable
            onPress={() => setSelectedImageIndex(null)}
            style={{
              flex: 1,
              backgroundColor: '#000000',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {/* Counter Pill (when multiple images) */}
            {gallerySources.length > 1 && (
              <View
                style={{
                  position: 'absolute',
                  top: 54,
                  alignSelf: 'center',
                  zIndex: 20,
                  backgroundColor: colors.card,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.border,
                  paddingHorizontal: 14,
                  paddingVertical: 5,
                }}
              >
                <Text style={{ color: colors.foreground, fontSize: 12, fontWeight: '700' }}>
                  {selectedImageIndex + 1} / {gallerySources.length}
                </Text>
              </View>
            )}

            {/* Close Button */}
            <TouchableOpacity
              onPress={() => setSelectedImageIndex(null)}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              style={{
                position: 'absolute',
                top: 50,
                right: 20,
                zIndex: 20,
                width: 40,
                height: 40,
                backgroundColor: colors.card,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: colors.border,
                justifyContent: 'center',
                alignItems: 'center',
              }}
            >
              <X size={20} color={colors.foreground} />
            </TouchableOpacity>

            <Image
              source={activeLightboxSource}
              style={{ width: '96%', height: '80%' }}
              contentFit="contain"
              transition={200}
            />

            {/* Previous / Next Navigation Buttons */}
            {gallerySources.length > 1 && (
              <View
                style={{
                  position: 'absolute',
                  bottom: 48,
                  flexDirection: 'row',
                  gap: 24,
                  zIndex: 20,
                }}
              >
                <TouchableOpacity
                  onPress={() =>
                    setSelectedImageIndex(
                      (prev) => (prev - 1 + gallerySources.length) % gallerySources.length
                    )
                  }
                  activeOpacity={0.75}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ChevronLeft size={22} color={colors.foreground} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    setSelectedImageIndex((prev) => (prev + 1) % gallerySources.length)
                  }
                  activeOpacity={0.75}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: colors.card,
                    borderWidth: 1,
                    borderColor: colors.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ChevronRight size={22} color={colors.foreground} />
                </TouchableOpacity>
              </View>
            )}
          </Pressable>
        </Modal>
      )}

      {/* Actions Modal: wird nur gerendert wenn Menü geöffnet ist */}
      {showMenu && (
        <Modal
          visible={true}
          transparent
          animationType="fade"
          onRequestClose={() => setShowMenu(false)}
        >
        <TouchableOpacity
          className="flex-1 bg-black/60 items-center justify-center px-6"
          activeOpacity={1}
          onPress={() => setShowMenu(false)}
        >
          <View
            style={{
              backgroundColor: colors.popover,
              borderColor: colors.inputBorder,
              borderWidth: 1,
              borderRadius: 22,
            }}
            className="w-full max-w-xs p-2.5 shadow-2xl"
          >
            {/* Advanced Editor */}
            {onOpenAdvancedEditor && !memo.isPendingSync && (
              <TouchableOpacity
                onPress={() => {
                  setShowMenu(false);
                  onOpenAdvancedEditor(memo);
                }}
                style={{ gap: 12 }}
                className="flex-row items-center p-3 rounded-xl"
              >
                <SquarePen size={17} color={colors.primary} />
                <Text style={{ color: colors.foreground }} className="text-sm font-medium">
                  {t('card.advancedEditor')}
                </Text>
              </TouchableOpacity>
            )}

            {/* Pin / Unpin */}
            {onTogglePin && !memo.isPendingSync && (
              <TouchableOpacity
                onPress={() => {
                  setShowMenu(false);
                  onTogglePin(memo);
                }}
                style={{ gap: 12 }}
                className="flex-row items-center p-3 rounded-xl"
              >
                <Pin size={17} color={memo.pinned ? colors.primary : colors.foreground} />
                <Text style={{ color: colors.foreground }} className="text-sm font-medium">
                  {memo.pinned ? t('card.unpin') : t('card.pin')}
                </Text>
              </TouchableOpacity>
            )}

            {/* Copy */}
            <TouchableOpacity
              onPress={handleCopy}
              style={{ gap: 12 }}
              className="flex-row items-center p-3 rounded-xl"
            >
              <Copy size={17} color={colors.foreground} />
              <Text style={{ color: colors.foreground }} className="text-sm font-medium">
                {t('card.copyMenu')}
              </Text>
            </TouchableOpacity>

            {/* Archive */}
            <TouchableOpacity
              onPress={handleArchive}
              style={{ gap: 12 }}
              className="flex-row items-center p-3 rounded-xl"
            >
              <Archive size={17} color={colors.mutedForeground} />
              <Text style={{ color: colors.mutedForeground }} className="text-sm font-medium">
                {t('card.archiveMenu')}
              </Text>
            </TouchableOpacity>

            {/* Delete */}
            <TouchableOpacity
              onPress={handleDelete}
              style={{ gap: 12 }}
              className="flex-row items-center p-3 rounded-xl active:bg-red-950/40"
            >
              <Trash2 size={17} color={colors.destructive} />
              <Text style={{ color: colors.destructive }} className="text-sm font-medium">
                {t('card.deleteMenu')}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
      )}
    </View>
  );
}

export default memo(MemoCard);

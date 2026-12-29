import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Play, Download, X, RefreshCw, ExternalLink } from 'lucide-react-native';
import {
  getMediaSource,
  downloadMediaToCache,
  formatFileSize,
} from '../utils/attachmentHelper';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

let ExpoVideo = null;
try {
  ExpoVideo = require('expo-video');
} catch (_e) {
  ExpoVideo = null;
}

const hasNativeExpoVideo = Boolean(
  ExpoVideo && ExpoVideo.useVideoPlayer && ExpoVideo.VideoView
);

function ActiveVideoView({
  resource,
  serverUrl,
  accessToken,
  safeWidth,
  viewportWidth,
  viewportHeight,
  fileName,
  sizeText,
  isDownloading,
  onDownload,
  onClose,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [playerStatus, setPlayerStatus] = useState('loading');
  const [isFetchingFallback, setIsFetchingFallback] = useState(false);
  const [hasError, setHasError] = useState(false);
  const fallbackAttemptedRef = useRef(false);
  const isMountedRef = useRef(true);

  const mediaSource = useMemo(
    () => getMediaSource(resource, serverUrl, accessToken),
    [resource, serverUrl, accessToken]
  );

  const initialSource = useMemo(() => {
    const uri = mediaSource?.uri || '';
    if (!uri) return null;
    if (uri.startsWith('file://') || uri.startsWith('content://')) {
      return { uri };
    }
    return {
      uri,
      headers: mediaSource.headers || {},
    };
  }, [mediaSource]);

  const player = ExpoVideo.useVideoPlayer(initialSource, (p) => {
    p.loop = false;
    p.play();
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!player || typeof player.addListener !== 'function') return undefined;

    const triggerCacheFallback = async () => {
      const uri = mediaSource?.uri || '';
      if (
        fallbackAttemptedRef.current ||
        (!uri.startsWith('http://') && !uri.startsWith('https://'))
      ) {
        if (isMountedRef.current) setHasError(true);
        return;
      }

      fallbackAttemptedRef.current = true;
      if (isMountedRef.current) {
        setIsFetchingFallback(true);
        setHasError(false);
      }

      try {
        const localUri = await downloadMediaToCache({
          resource,
          baseUrl: serverUrl,
          token: accessToken,
        });
        if (!isMountedRef.current) return;
        if (localUri) {
          await player.replaceAsync({ uri: localUri });
          if (!isMountedRef.current) return;
          player.play();
        } else {
          setHasError(true);
        }
      } catch (err) {
        console.warn(
          '[InlineVideoPlayer] Cache fallback failed:',
          err?.message || err
        );
        if (isMountedRef.current) setHasError(true);
      } finally {
        if (isMountedRef.current) setIsFetchingFallback(false);
      }
    };

    const subscription = player.addListener('statusChange', ({ status, error }) => {
      if (!isMountedRef.current) return;
      setPlayerStatus(status);
      if (status === 'readyToPlay') {
        setHasError(false);
        setIsFetchingFallback(false);
      } else if (status === 'error') {
        console.warn(
          '[InlineVideoPlayer] Playback error:',
          error?.message || error || fileName
        );
        triggerCacheFallback();
      }
    });

    return () => {
      if (subscription && typeof subscription.remove === 'function') {
        subscription.remove();
      }
    };
  }, [player, mediaSource, resource, serverUrl, accessToken, fileName]);

  const handleRetry = async () => {
    if (!player || !initialSource) return;
    fallbackAttemptedRef.current = false;
    setHasError(false);
    setIsFetchingFallback(false);
    setPlayerStatus('loading');
    try {
      await player.replaceAsync(initialSource);
      if (isMountedRef.current) {
        player.play();
      }
    } catch (_err) {
      if (isMountedRef.current) setHasError(true);
    }
  };

  const showLoading =
    (playerStatus === 'loading' || isFetchingFallback) && !hasError;

  return (
    <View
      style={{
        width: safeWidth,
        backgroundColor: colors.background,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 12,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: viewportWidth,
          height: viewportHeight,
          backgroundColor: '#000000',
          position: 'relative',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ExpoVideo.VideoView
          player={player}
          style={{ width: viewportWidth, height: viewportHeight }}
          contentFit="contain"
          nativeControls={true}
          fullscreenOptions={{ enable: true }}
        />

        {showLoading && (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.55)',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={{ color: '#ffffff', fontSize: 12, fontWeight: '500' }}>
              {t('card.videoLoading')}
            </Text>
          </View>
        )}

        {hasError && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(0, 0, 0, 0.84)',
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: 16,
              gap: 10,
            }}
          >
            <Text
              style={{
                color: '#ffffff',
                fontSize: 13,
                fontWeight: '600',
                textAlign: 'center',
              }}
            >
              {t('card.videoError')}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={handleRetry}
                activeOpacity={0.75}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 7,
                }}
              >
                <RefreshCw size={14} color={colors.foreground} />
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 12,
                    fontWeight: '500',
                  }}
                >
                  {t('common.retry')}
                </Text>
              </TouchableOpacity>
              {typeof onDownload === 'function' && (
                <TouchableOpacity
                  onPress={onDownload}
                  disabled={isDownloading}
                  activeOpacity={0.75}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: colors.primary,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                  }}
                >
                  <ExternalLink size={14} color="#000000" />
                  <Text
                    style={{
                      color: '#000000',
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {t('card.videoOpenExternal')}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        }}
      >
        <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{ color: colors.foreground, fontSize: 12, fontWeight: '500' }}
          >
            {fileName}
          </Text>
          {sizeText ? (
            <Text style={{ color: colors.mutedForeground, fontSize: 10, marginTop: 1 }}>
              {sizeText}
            </Text>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {typeof onDownload === 'function' && (
            <TouchableOpacity
              onPress={onDownload}
              disabled={isDownloading}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={t('card.videoOpenExternal')}
              style={{
                width: 32,
                height: 32,
                borderRadius: 8,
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
                <Download size={15} color={colors.mutedForeground} />
              )}
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel={t('card.videoClose')}
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={15} color={colors.foreground} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

export default function InlineVideoPlayer({
  resource,
  serverUrl = '',
  accessToken = '',
  width = 300,
  isDownloading = false,
  onDownload,
  autoPlay = false,
  onClose,
}) {
  const { colors } = useTheme();
  const { t } = useI18n();
  const [isExpanded, setIsExpanded] = useState(
    Boolean(autoPlay && hasNativeExpoVideo)
  );

  const safeWidth = Math.max(200, Math.floor(width || 300));
  const viewportWidth = Math.max(198, safeWidth - 2);
  const viewportHeight = Math.max(
    180,
    Math.min(260, Math.round((viewportWidth * 9) / 16))
  );

  const fileName =
    resource?.filename || resource?.name || t('card.videoDefaultName');
  const sizeText = formatFileSize(Number(resource?.size));

  const handleClose = () => {
    if (typeof onClose === 'function') {
      onClose();
      return;
    }
    setIsExpanded(false);
  };

  if (isExpanded && hasNativeExpoVideo) {
    return (
      <ActiveVideoView
        resource={resource}
        serverUrl={serverUrl}
        accessToken={accessToken}
        safeWidth={safeWidth}
        viewportWidth={viewportWidth}
        viewportHeight={viewportHeight}
        fileName={fileName}
        sizeText={sizeText}
        isDownloading={isDownloading}
        onDownload={onDownload}
        onClose={handleClose}
      />
    );
  }

  return (
    <View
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
      <TouchableOpacity
        onPress={() => {
          if (hasNativeExpoVideo) {
            setIsExpanded(true);
          } else if (typeof onDownload === 'function') {
            onDownload();
          }
        }}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={fileName}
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
          <Play size={18} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            ellipsizeMode="middle"
            style={{ color: colors.foreground, fontSize: 13, fontWeight: '500' }}
          >
            {fileName}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="tail"
            style={{
              color: colors.mutedForeground,
              fontSize: 11,
              marginTop: 2,
            }}
          >
            {sizeText
              ? `${t('card.videoFallback')} • ${sizeText}`
              : t('card.videoFallback')}
          </Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onDownload}
        disabled={isDownloading}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityRole="button"
        accessibilityLabel={t('card.videoOpenExternal')}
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
      </TouchableOpacity>
    </View>
  );
}

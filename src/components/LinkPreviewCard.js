import React, { useEffect, useState, memo } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Image } from 'expo-image';
import {
  fetchLinkMetadata,
  getCachedLinkMetadata,
} from '../services/linkMetadata';
import { extractDisplayHostname } from '../utils/linkParser';
import { useTheme } from '../theme/ThemeContext';

function LinkPreviewCard({
  url,
  serverUrl = '',
  accessToken = '',
  fallback = null,
  onPress,
}) {
  const { colors } = useTheme();
  const [loadedState, setLoadedState] = useState({ url: null, data: null });
  const [failedImageUrl, setFailedImageUrl] = useState(null);

  const cached = getCachedLinkMetadata(url);
  const metadata = cached || (loadedState.url === url ? loadedState.data : null);

  useEffect(() => {
    if (!url || !serverUrl || cached) return undefined;

    let isActive = true;
    fetchLinkMetadata(url, { serverUrl, accessToken }).then((data) => {
      if (isActive) {
        setLoadedState({ url, data });
      }
    });

    return () => {
      isActive = false;
    };
  }, [url, serverUrl, accessToken, cached]);

  if (!metadata) {
    return fallback;
  }

  const hostname = extractDisplayHostname(metadata.url || url);
  const showImage = Boolean(metadata.image && failedImageUrl !== metadata.image);

  return (
    <TouchableOpacity
      onPress={() => onPress && onPress(url)}
      activeOpacity={0.82}
      accessibilityRole="link"
      style={{ width: '100%', marginVertical: 4 }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'stretch',
          width: '100%',
          overflow: 'hidden',
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.previewBorder,
          backgroundColor: colors.previewCard,
        }}
      >
        <View
          style={{
            flex: 1,
            minWidth: 0,
            paddingHorizontal: 12,
            paddingVertical: 10,
            justifyContent: 'center',
            gap: 3,
          }}
        >
          {hostname ? (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                lineHeight: 16,
                color: colors.mutedForeground,
              }}
            >
              {hostname}
            </Text>
          ) : null}
          {metadata.title ? (
            <Text
              numberOfLines={2}
              style={{
                fontSize: 14,
                lineHeight: 19,
                fontWeight: '600',
                color: colors.foreground,
              }}
            >
              {metadata.title}
            </Text>
          ) : null}
          {metadata.description ? (
            <Text
              numberOfLines={2}
              style={{
                fontSize: 12,
                lineHeight: 17,
                color: colors.mutedForeground,
              }}
            >
              {metadata.description}
            </Text>
          ) : null}
        </View>

        {showImage ? (
          <View
            style={{
              width: 114,
              borderLeftWidth: 1,
              borderLeftColor: colors.border,
              backgroundColor: colors.sidebar,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Image
              source={{ uri: metadata.image }}
              style={{ width: 114, height: 60 }}
              contentFit="cover"
              transition={200}
              onError={() => setFailedImageUrl(metadata.image)}
            />
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export default memo(LinkPreviewCard);

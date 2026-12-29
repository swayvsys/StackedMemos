import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../theme/ThemeContext';

function sanitizeBearerToken(token) {
  if (!token) return '';
  let clean = String(token).trim().replace(/^["']|["']$/g, '');
  if (clean.toLowerCase().startsWith('bearer ')) {
    clean = clean.slice(7).trim();
  }
  return clean.replace(/^["']|["']$/g, '').trim();
}

export default function UserAvatar({
  avatarUrl,
  name = '',
  size = 36,
  accessToken = '',
}) {
  const { colors } = useTheme();
  const [failedUrl, setFailedUrl] = useState(null);

  const getInitials = (str) => {
    if (!str) return 'U';
    const parts = str.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return str.slice(0, 2).toUpperCase();
  };

  const cleanAvatarUrl = typeof avatarUrl === 'string' ? avatarUrl.trim() : '';
  const hasError = Boolean(cleanAvatarUrl && failedUrl === cleanAvatarUrl);
  const cleanToken = sanitizeBearerToken(accessToken);
  const isHttp = /^https?:\/\//i.test(cleanAvatarUrl);
  const imageSource = cleanAvatarUrl
    ? isHttp && cleanToken
      ? {
          uri: cleanAvatarUrl,
          headers: { Authorization: `Bearer ${cleanToken}` },
        }
      : { uri: cleanAvatarUrl }
    : null;

  const initials = getInitials(name);
  const fontSize = Math.max(11, Math.floor(size * 0.38));

  if (imageSource && !hasError) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.card,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image
          source={imageSource}
          style={{ width: size, height: size, borderRadius: size / 2 }}
          contentFit="cover"
          transition={150}
          onError={(e) => {
            console.warn('[UserAvatar] Bild konnte nicht geladen werden:', e?.error || '');
            setFailedUrl(cleanAvatarUrl);
          }}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: colors.primaryBorder,
        backgroundColor: colors.secondary,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text
        style={{
          fontSize,
          fontWeight: '700',
          color: colors.tag,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

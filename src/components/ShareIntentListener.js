import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { buildDraftFromShareIntent } from '../utils/shareIntentHelper';

function getUseShareIntentHook() {
  if (Platform.OS === 'web') return null;
  if (Constants.executionEnvironment === 'storeClient') return null;

  try {
    const nativeMod = requireOptionalNativeModule('ExpoShareIntentModule');
    if (!nativeMod) return null;
    const shareIntentPkg = require('expo-share-intent');
    return typeof shareIntentPkg?.useShareIntent === 'function'
      ? shareIntentPkg.useShareIntent
      : null;
  } catch {
    return null;
  }
}

const resolvedUseShareIntent = getUseShareIntentHook();

function NativeShareIntentListener({ onReceiveShare }) {
  const { hasShareIntent, shareIntent, resetShareIntent } =
    resolvedUseShareIntent({
      resetOnBackground: false,
    });

  useEffect(() => {
    if (!hasShareIntent || !shareIntent) return;

    const draft = buildDraftFromShareIntent(shareIntent);
    if (draft && typeof onReceiveShare === 'function') {
      onReceiveShare(draft);
    }

    if (typeof resetShareIntent === 'function') {
      resetShareIntent();
    }
  }, [hasShareIntent, shareIntent, resetShareIntent, onReceiveShare]);

  return null;
}

/**
 * Safely listens for incoming Android/iOS share intents when running in a
 * custom build (EAS APK / dev build). Renders null cleanly in Expo Go / Web.
 */
export default function ShareIntentListener({ onReceiveShare }) {
  if (!resolvedUseShareIntent) {
    return null;
  }
  return <NativeShareIntentListener onReceiveShare={onReceiveShare} />;
}

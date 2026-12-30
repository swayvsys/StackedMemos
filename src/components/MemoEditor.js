import React, { useState, useEffect, useRef, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
} from 'react-native-reanimated';
import {
  Hash,
  CheckSquare,
  Paperclip,
  Camera,
  ImagePlus,
  Link as LinkIcon,
  Lock,
  Users,
  Globe,
  ChevronsUpDown,
  Send,
  Check,
  Image as ImageIcon,
  FileText,
  X,
  CloudOff,
  Share2,
} from 'lucide-react-native';
import { Image as ExpoImage } from 'expo-image';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  normalizeServerUrl,
  enqueueOfflineMemo,
} from '../services/storage';
import { normalizeMemo, detectApiCapabilities } from '../services/api';
import { isLikelyOfflineError } from '../services/offlineSync';
import MemoLinkModal from './MemoLinkModal';
import {
  formatFileSize,
  parsePickedAssets,
  addAttachmentsToList,
  removeAttachmentFromList,
  uploadSingleAttachment,
  buildMemoPayload,
  persistAttachmentLocally,
} from '../utils/attachmentHelper';
import { continueMarkdownListOnEnter } from '../utils/tagHelper';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

const MIN_INPUT_HEIGHT = 45;
const MAX_INPUT_HEIGHT = 220;

const VISIBILITY_OPTIONS = [
  { id: 'PRIVATE', labelKey: 'editor.visPrivate', Icon: Lock },
  { id: 'PROTECTED', labelKey: 'editor.visProtected', Icon: Users },
  { id: 'PUBLIC', labelKey: 'editor.visPublic', Icon: Globe },
];

export default memo(function MemoEditor({
  baseUrl: propBaseUrl,
  token: propToken,
  memos = [],
  setMemos,
  onSave,
  onQueueOfflineMemo,
  incomingDraft = null,
  onConsumeIncomingDraft,
  isSaving = false,
  disabled = false,
  defaultVisibility = 'PRIVATE',
  autoListContinuation = true,
  quickCaptureSignal = null,
  onConsumeQuickCapture,
}) {
  const { themeId, colors, isTerminal, monoFont, cardRadius, terminal } = useTheme();
  const { t } = useI18n();
  const [content, setContent] = useState('');
  const [inputHeight, setInputHeight] = useState(MIN_INPUT_HEIGHT);
  const [visibility, setVisibility] = useState(defaultVisibility || 'PRIVATE');
  const [lastDefaultVis, setLastDefaultVis] = useState(defaultVisibility || 'PRIVATE');
  if ((defaultVisibility || 'PRIVATE') !== lastDefaultVis) {
    setLastDefaultVis(defaultVisibility || 'PRIVATE');
    if (!content.trim()) {
      setVisibility(defaultVisibility || 'PRIVATE');
    }
  }
  const [showVisibilityMenu, setShowVisibilityMenu] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [cursorSelection, setCursorSelection] = useState({ start: 0, end: 0 });
  const [attachments, setAttachments] = useState([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const [lastDraftId, setLastDraftId] = useState(null);
  const [shareBanner, setShareBanner] = useState(false);
  const [offlineSavedBanner, setOfflineSavedBanner] = useState(false);
  const [lastQuickCaptureId, setLastQuickCaptureId] = useState(null);
  const inputRef = useRef(null);

  if (
    quickCaptureSignal &&
    quickCaptureSignal.id &&
    quickCaptureSignal.id !== lastQuickCaptureId
  ) {
    setLastQuickCaptureId(quickCaptureSignal.id);
    if (quickCaptureSignal.mode === 'todo') {
      setContent((prev) => (prev.trim() ? prev : '- [ ] '));
    }
  }

  useEffect(() => {
    if (!quickCaptureSignal?.id) return undefined;
    if (typeof onConsumeQuickCapture === 'function') {
      onConsumeQuickCapture();
    }
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 180);
    return () => clearTimeout(timer);
  }, [quickCaptureSignal?.id, onConsumeQuickCapture]);

  // Absorb incoming share intent drafts during render (React 19 recommended pattern)
  if (incomingDraft && incomingDraft.id && incomingDraft.id !== lastDraftId) {
    setLastDraftId(incomingDraft.id);
    if (incomingDraft.text) {
      setContent((prev) =>
        prev && prev.trim().length > 0
          ? `${prev.trimEnd()}\n${incomingDraft.text}`
          : incomingDraft.text
      );
    }
    if (Array.isArray(incomingDraft.attachments) && incomingDraft.attachments.length > 0) {
      setAttachments((prev) => addAttachmentsToList(prev, incomingDraft.attachments));
    }
    setShareBanner(true);
  }

  useEffect(() => {
    if (!incomingDraft?.id) return undefined;
    if (typeof onConsumeIncomingDraft === 'function') {
      onConsumeIncomingDraft();
    }
    const focusTimer = setTimeout(() => {
      inputRef.current?.focus();
    }, 150);
    return () => clearTimeout(focusTimer);
  }, [incomingDraft?.id, onConsumeIncomingDraft]);

  useEffect(() => {
    if (!shareBanner) return undefined;
    const timer = setTimeout(() => setShareBanner(false), 3000);
    return () => clearTimeout(timer);
  }, [shareBanner]);

  useEffect(() => {
    if (!offlineSavedBanner) return undefined;
    const timer = setTimeout(() => setOfflineSavedBanner(false), 3500);
    return () => clearTimeout(timer);
  }, [offlineSavedBanner]);

  // Fallback credentials loaded directly from AsyncStorage if props are not yet ready
  const [storedBaseUrl, setStoredBaseUrl] = useState('');

  useEffect(() => {
    if (propBaseUrl) return undefined;
    let mounted = true;
    async function checkStoredCredentials() {
      try {
        const rawUrl = await AsyncStorage.getItem('@memos_server_url');
        const legacyUrl = !rawUrl ? await AsyncStorage.getItem('memos_server_url') : null;
        const resolvedStoredUrl = normalizeServerUrl(rawUrl || legacyUrl || '');

        if (mounted) {
          setStoredBaseUrl(resolvedStoredUrl);
        }
      } catch (_e) {
        // Ignore storage read error
      }
    }
    checkStoredCredentials();
    return () => {
      mounted = false;
    };
  }, [propBaseUrl]);

  const activeVis =
    VISIBILITY_OPTIONS.find((v) => v.id === visibility) || VISIBILITY_OPTIONS[0];
  const ActiveVisIcon = activeVis.Icon;

  const busy = isSubmitting || isSaving || isUploadingAttachments;
  const canSubmit =
    (content.trim().length > 0 || attachments.length > 0) &&
    !busy &&
    !disabled;

  const handleTakePhoto = async () => {
    if (disabled || busy) return;
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('editor.cameraDeniedTitle'),
          t('editor.cameraDeniedBody')
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (!result.canceled && Array.isArray(result.assets) && result.assets.length > 0) {
        const parsed = parsePickedAssets(result);
        setAttachments((prev) => addAttachmentsToList(prev, parsed));
      }
    } catch (error) {
      console.error('[CameraPicker] Fehler bei Kamera:', error);
      Alert.alert(
        t('editor.cameraErrorTitle'),
        t('editor.cameraErrorBody')
      );
    }
  };

  const handlePickGallery = async () => {
    if (disabled || busy) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          t('editor.galleryDeniedTitle'),
          t('editor.galleryDeniedBody')
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        quality: 0.85,
      });

      if (!result.canceled && Array.isArray(result.assets) && result.assets.length > 0) {
        const parsed = parsePickedAssets(result);
        setAttachments((prev) => addAttachmentsToList(prev, parsed));
      }
    } catch (error) {
      console.error('[GalleryPicker] Fehler bei Galerie:', error);
      Alert.alert(
        t('editor.galleryErrorTitle'),
        t('editor.galleryErrorBody')
      );
    }
  };

  const handlePickAttachment = async () => {
    if (disabled || busy) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (!result.canceled && Array.isArray(result.assets) && result.assets.length > 0) {
        const parsed = parsePickedAssets(result);
        setAttachments((prev) => addAttachmentsToList(prev, parsed));
      }
    } catch (error) {
      console.error('[AttachmentPicker] Fehler beim Auswählen:', error);
      Alert.alert(
        t('editor.pickerErrorTitle'),
        error?.message || String(error)
      );
    }
  };

  const handleRemoveAttachment = (identifier) => {
    setAttachments((prev) => removeAttachmentFromList(prev, identifier));
  };

  const handleContentSizeChange = (event) => {
    const rawHeight = event?.nativeEvent?.contentSize?.height || MIN_INPUT_HEIGHT;
    const clampedHeight = Math.min(
      MAX_INPUT_HEIGHT,
      Math.max(MIN_INPUT_HEIGHT, Math.ceil(rawHeight))
    );

    if (Math.abs(clampedHeight - inputHeight) > 2) {
      setInputHeight(clampedHeight);
    }
  };

  const handleChangeText = (text) => {
    const next = autoListContinuation
      ? continueMarkdownListOnEnter(content, text)
      : text;
    setContent(next);
    if (!next) {
      setInputHeight(MIN_INPUT_HEIGHT);
    }
  };

  const handleSave = async () => {
    const text = content.trim();
    if ((!text && attachments.length === 0) || busy || disabled) return;

    // 1. Token frisch und strikt aus AsyncStorage lesen (ohne veraltete propToken/storedToken Fallbacks!)
    const rawToken =
      (await AsyncStorage.getItem('@memos_access_token')) ||
      (await AsyncStorage.getItem('memos_access_token'));

    let cleanToken = String(rawToken || '').trim().replace(/^["']|["']$/g, '');
    if (cleanToken.toLowerCase().startsWith('bearer ')) {
      cleanToken = cleanToken.slice(7).trim();
    }
    cleanToken = cleanToken.replace(/^["']|["']$/g, '').trim();

    // 3. Fallback-Härtung: Blockiere Request, falls kein Token im AsyncStorage existiert
    if (!cleanToken) {
      Alert.alert(
        t('common.error'),
        'Access token missing. Please set it in Settings.'
      );
      return;
    }

    const rawUrl =
      (await AsyncStorage.getItem('@memos_server_url')) ||
      (await AsyncStorage.getItem('memos_server_url')) ||
      propBaseUrl ||
      storedBaseUrl ||
      '';
    const baseUrl = normalizeServerUrl(rawUrl).trim().replace(/\/+$/, '');

    if (!baseUrl) {
      Alert.alert(
        t('common.error'),
        'Server URL missing. Please set it in Settings.'
      );
      return;
    }

    setIsSubmitting(true);
    setShowVisibilityMenu(false);

    const queueMemoOffline = async () => {
      const persistedAttachments =
        attachments.length > 0
          ? await Promise.all(
              attachments.map((att) => persistAttachmentLocally(att))
            )
          : [];
      const queuedItem = await enqueueOfflineMemo({
        content: text,
        visibility,
        attachments: persistedAttachments,
      });
      if (typeof onQueueOfflineMemo === 'function') {
        await onQueueOfflineMemo(queuedItem);
      }
      setContent('');
      setAttachments([]);
      setInputHeight(MIN_INPUT_HEIGHT);
      setOfflineSavedBanner(true);
    };

    try {
      // API-Prefix erkennen (/api ab Memos 26.x, /api/v1 für Legacy 0.24.x)
      const caps = await detectApiCapabilities(baseUrl);
      const apiPrefix = caps.apiPrefix || '/api/v1';

      // 1. Anhänge übertragen (falls vorhanden)
      const uploadedResourceIds = [];
      if (attachments.length > 0) {
        setIsUploadingAttachments(true);
        for (const att of attachments) {
          try {
            console.log('[CreateMemo] Übertrage Anhang:', att.name, att.mimeType, att.size);
            const resId = await uploadSingleAttachment({
              baseUrl,
              token: cleanToken,
              asset: att,
              apiPrefix,
            });
            console.log('[CreateMemo] Anhang erfolgreich übertragen, ID:', resId);
            uploadedResourceIds.push(resId);
          } catch (uploadErr) {
            if (isLikelyOfflineError(uploadErr)) {
              console.warn('[CreateMemo] Offline beim Anhang-Upload -> speichere in Outbox');
              await queueMemoOffline();
              return;
            }
            console.error('[CreateMemo] Anhang-Upload fehlgeschlagen:', uploadErr);
            Alert.alert(
              t('editor.uploadErrorTitle'),
              t('editor.uploadErrorBody', {
                name: att.name || t('common.attachment'),
                error: uploadErr.message || String(uploadErr),
              })
            );
            return; // Abbrechen, Eingaben nicht löschen
          }
        }
      }

      // 2. Memo Payload mit verknüpften Anhängen/Ressourcen aufbauen
      const payload = buildMemoPayload(text, visibility, uploadedResourceIds, apiPrefix);
      const memosEndpoint = `${baseUrl}${apiPrefix}/memos`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      let response;
      try {
        response = await fetch(memosEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': `Bearer ${cleanToken}`,
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }

      // 4. Sinnvolles User-Feedback bei 401/403
      if (response.status === 401 || response.status === 403) {
        const errText = await response.text().catch(() => '');
        console.error('[CreateMemo] Auth-Fehler:', response.status, errText);
        Alert.alert(
          t('editor.authErrorTitle'),
          'Invalid or expired access token. Please check or renew it in Settings.'
        );
        return;
      }

      if (isLikelyOfflineError(null, response.status)) {
        console.warn('[CreateMemo] Server temporär nicht erreichbar -> speichere in Outbox:', response.status);
        await queueMemoOffline();
        return;
      }

      if (response.status !== 200 && response.status !== 201) {
        const errText = await response.text().catch(() => '');
        console.error(
          '[CreateMemo] Fehler-Antwort vom Server:',
          response.status,
          errText
        );
        Alert.alert(t('editor.saveErrorTitle'), `Status ${response.status}: ${errText}`);
        return;
      }

      // 5. Strikte Prüfung auf JSON Content-Type, um SPA-Catch-All HTML-Seiten abzufangen
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const respText = await response.text().catch(() => '');
        console.error('[CreateMemo] Nicht-JSON-Antwort erhalten:', respText.substring(0, 100));
        Alert.alert(
          t('editor.routingErrorTitle'),
          `Unexpected endpoint response (HTML instead of JSON): ${respText.substring(0, 100)}`
        );
        return;
      }

      const createdMemo = await response.json();

      const rawServerMemo =
        createdMemo?.memo ||
        createdMemo?.data?.memo ||
        createdMemo?.data ||
        createdMemo;
      const normalized = normalizeMemo(rawServerMemo, 0, baseUrl);
      const memoToInsert = {
        ...rawServerMemo,
        ...(normalized || {}),
      };

      // Enrich returned memo with local attachment metadata when the server omits it on POST
      // so multi-image previews render immediately in the feed without waiting for a reload.
      if (uploadedResourceIds.length > 0 && attachments.length > 0) {
        const existingAtts = Array.isArray(memoToInsert.attachments)
          ? memoToInsert.attachments
          : Array.isArray(memoToInsert.resources)
          ? memoToInsert.resources
          : [];
        const hasFullMeta =
          existingAtts.length >= uploadedResourceIds.length &&
          existingAtts.every((item) => item && (item.filename || item.name) && (item.type || item.mimeType));
        if (!hasFullMeta) {
          const enriched = uploadedResourceIds.map((uploadedId, idx) => {
            const localAtt = attachments[idx] || {};
            const serverItem = existingAtts[idx] || {};
            return {
              ...serverItem,
              name: serverItem.name || (typeof uploadedId === 'string' ? uploadedId : String(uploadedId)),
              id: serverItem.id || uploadedId,
              filename: serverItem.filename || localAtt.name || `attachment_${idx + 1}`,
              type: serverItem.type || serverItem.mimeType || localAtt.mimeType || 'application/octet-stream',
              size: serverItem.size || localAtt.size || 0,
              uri: serverItem.uri || localAtt.uri || '',
            };
          });
          if (apiPrefix === '/api') {
            memoToInsert.attachments = enriched;
          } else {
            memoToInsert.resources = enriched;
          }
        }
      }

      if (typeof setMemos === 'function') {
        setMemos((prev) => {
          const withoutDuplicate = prev.filter(
            (m) =>
              (m.name || m.id) !== (memoToInsert.name || memoToInsert.id)
          );
          return [memoToInsert, ...withoutDuplicate];
        });
      } else if (typeof onSave === 'function') {
        await onSave(memoToInsert);
      }

      // Erst nach bestätigtem Server-Erfolg (200/201) das Eingabefeld und Anhänge leeren
      setContent('');
      setAttachments([]);
      setInputHeight(MIN_INPUT_HEIGHT);
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        console.warn('[CreateMemo] Netzwerkfehler -> speichere in Outbox:', err?.message || err);
        await queueMemoOffline();
        return;
      }
      console.error('[CreateMemo] Netzwerk-/Request-Fehler:', err);
      Alert.alert(
        t('editor.saveErrorTitle'),
        `Request failed: ${err?.message || String(err)}`
      );
    } finally {
      setIsSubmitting(false);
      setIsUploadingAttachments(false);
    }
  };

  const insertSnippet = (snippet) => {
    setContent((prev) => {
      if (!prev) return snippet;
      if (
        cursorSelection &&
        typeof cursorSelection.start === 'number' &&
        typeof cursorSelection.end === 'number'
      ) {
        const start = Math.min(cursorSelection.start, cursorSelection.end);
        const end = Math.max(cursorSelection.start, cursorSelection.end);
        const before = prev.slice(0, start);
        const after = prev.slice(end);
        const needsSpaceBefore =
          before.length > 0 && !before.endsWith(' ') && !before.endsWith('\n');
        const needsSpaceAfter =
          after.length > 0 && !after.startsWith(' ') && !after.startsWith('\n');
        return `${before}${needsSpaceBefore ? ' ' : ''}${snippet}${needsSpaceAfter ? ' ' : ''}${after}`;
      }
      const needsSpace = !prev.endsWith(' ') && !prev.endsWith('\n');
      return `${prev}${needsSpace ? ' ' : ''}${snippet}`;
    });
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const insertChecklistLine = () => {
    setContent((prev) => {
      if (!prev) return '- [ ] ';
      if (
        cursorSelection &&
        typeof cursorSelection.start === 'number' &&
        typeof cursorSelection.end === 'number'
      ) {
        const start = Math.min(cursorSelection.start, cursorSelection.end);
        const end = Math.max(cursorSelection.start, cursorSelection.end);
        const before = prev.slice(0, start);
        const after = prev.slice(end);
        const needsNewlineBefore = before.length > 0 && !before.endsWith('\n');
        return `${before}${needsNewlineBefore ? '\n' : ''}- [ ] ${after}`;
      }
      const needsNewline = !prev.endsWith('\n');
      return `${prev}${needsNewline ? '\n' : ''}- [ ] `;
    });
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const toggleVisibilityMenu = () => {
    setShowVisibilityMenu((prev) => !prev);
  };

  const handleSelectVisibility = (visId) => {
    setVisibility(visId);
    setShowVisibilityMenu(false);
  };

  return (
    <View
      style={{
        backgroundColor: colors.card,
        borderColor: isTerminal ? colors.border : colors.borderSoft,
        borderWidth: 1,
        borderRadius: cardRadius,
        padding: 16,
        marginBottom: 16,
      }}
    >
      {/* 0. Diskrete Status-Banners (Teilen / Offline-Outbox) */}
      {shareBanner && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.primarySoftStrong,
            borderColor: colors.primary,
            borderWidth: 1,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 6,
            marginBottom: 8,
          }}
        >
          <Share2 size={13} color={colors.link} />
          <Text style={{ color: colors.tag, fontSize: 12, fontWeight: '500' }}>
            {t('editor.shareBanner')}
          </Text>
        </View>
      )}

      {offlineSavedBanner && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.warningSoft,
            borderColor: colors.warningBorder,
            borderWidth: 1,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 6,
            marginBottom: 8,
          }}
        >
          <CloudOff size={13} color={colors.warning} />
          <Text style={{ color: colors.warning, fontSize: 12, fontWeight: '500', flex: 1 }}>
            {t('editor.offlineBanner')}
          </Text>
        </View>
      )}

      {/* 1. Oben – Texteingabe (multiline, kein eigener Rahmen, wächst dynamisch mit) */}
      {isTerminal && terminal && (
        <Text
          style={{
            color: colors.mutedForeground,
            fontFamily: monoFont,
            fontSize: 11,
            marginBottom: 6,
          }}
        >
          <Text style={{ color: colors.primary }}>{terminal.promptHost}</Text>
          {terminal.promptPath}
        </Text>
      )}
      <TextInput
        ref={inputRef}
        value={content}
        onChangeText={handleChangeText}
        onSelectionChange={(e) => setCursorSelection(e.nativeEvent.selection)}
        onContentSizeChange={handleContentSizeChange}
        placeholder={
          disabled
            ? t('editor.disabledPlaceholder')
            : isTerminal && terminal
            ? t(`theme.${themeId}.placeholder`)
            : t('editor.placeholder')
        }
        placeholderTextColor={colors.subtleForeground}
        multiline={true}
        editable={!disabled && !busy}
        scrollEnabled={inputHeight >= MAX_INPUT_HEIGHT}
        style={{
          color: colors.foreground,
          fontFamily: monoFont,
          fontSize: isTerminal ? 14 : 15,
          lineHeight: 22,
          minHeight: MIN_INPUT_HEIGHT,
          height: Math.max(MIN_INPUT_HEIGHT, inputHeight),
          maxHeight: MAX_INPUT_HEIGHT,
          textAlignVertical: 'top',
          padding: 0,
          margin: 0,
          borderWidth: 0,
        }}
      />

      {/* 1.1 Image Thumbnail Strip & Other Attachment Chips */}
      {attachments.length > 0 && (() => {
        const isImgAtt = (att) =>
          (att.mimeType || '').startsWith('image/') ||
          /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif)$/i.test(att.name || '');
        const imageAttachments = attachments.filter(isImgAtt);
        const otherAttachments = attachments.filter((att) => !isImgAtt(att));

        return (
          <View style={{ marginTop: 8, marginBottom: 4, gap: 8 }}>
            {imageAttachments.length > 0 && (
              <View>
                {imageAttachments.length > 1 && (
                  <Text
                    style={{
                      color: colors.mutedForeground,
                      fontSize: 11,
                      fontWeight: '600',
                      marginBottom: 6,
                    }}
                  >
                    {t('editor.imagesSelected', { count: imageAttachments.length })}
                  </Text>
                )}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
                >
                  {imageAttachments.map((att, idx) => (
                    <View
                      key={att.uri || `img-att-${idx}`}
                      style={{
                        width: 88,
                        height: 88,
                        borderRadius: 12,
                        overflow: 'hidden',
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        borderWidth: 1,
                        position: 'relative',
                      }}
                    >
                      {att.uri ? (
                        <ExpoImage
                          source={{ uri: att.uri }}
                          style={{ width: 88, height: 88 }}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                          <ImageIcon size={20} color={colors.link} />
                        </View>
                      )}
                      <TouchableOpacity
                        onPress={() => handleRemoveAttachment(att.uri || idx)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.75}
                        style={{
                          position: 'absolute',
                          top: 4,
                          right: 4,
                          width: 22,
                          height: 22,
                          borderRadius: 11,
                          backgroundColor: 'rgba(0, 0, 0, 0.72)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <X size={12} color="#ffffff" />
                      </TouchableOpacity>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {otherAttachments.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
              >
                {otherAttachments.map((att, idx) => {
                  const formattedSize = formatFileSize(att.size);
                  return (
                    <View
                      key={att.uri || `file-att-${idx}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        borderWidth: 1,
                        borderRadius: 10,
                        paddingVertical: 5,
                        paddingHorizontal: 9,
                        gap: 6,
                        maxWidth: 220,
                      }}
                    >
                      <FileText size={14} color={colors.mutedForeground} />
                      <View style={{ flexShrink: 1 }}>
                        <Text
                          style={{
                            color: colors.foreground,
                            fontSize: 12,
                            fontWeight: '500',
                          }}
                          numberOfLines={1}
                          ellipsizeMode="middle"
                        >
                          {att.name || t('common.attachment')}
                        </Text>
                        {formattedSize ? (
                          <Text style={{ color: colors.subtleForeground, fontSize: 10 }}>
                            {formattedSize}
                          </Text>
                        ) : null}
                      </View>
                      <TouchableOpacity
                        onPress={() => handleRemoveAttachment(att.uri || idx)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        activeOpacity={0.7}
                        style={{
                          padding: 3,
                          borderRadius: 6,
                          backgroundColor: colors.card,
                          marginLeft: 4,
                        }}
                      >
                        <X size={12} color={colors.mutedForeground} />
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        );
      })()}

      {/* 2. Mitte – Die Werkzeug-Icons */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 14,
          marginTop: 8,
          marginBottom: 14,
        }}
      >
        {/* # (Tag / Hash) */}
        <TouchableOpacity
          onPress={() => insertSnippet('#')}
          disabled={disabled}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
        >
          <Hash size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Stift / Checkbox (Format / Task) */}
        <TouchableOpacity
          onPress={insertChecklistLine}
          disabled={disabled}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
        >
          <CheckSquare size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Kamera (Direkt Foto aufnehmen) */}
        <TouchableOpacity
          onPress={handleTakePhoto}
          disabled={disabled || busy}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
          accessibilityLabel={t('editor.cameraLabel')}
        >
          <Camera size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Galerie (Fotos & Videos auswählen) */}
        <TouchableOpacity
          onPress={handlePickGallery}
          disabled={disabled || busy}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
          accessibilityLabel={t('editor.galleryLabel')}
        >
          <ImagePlus size={18} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Büroklammer (Paperclip / Natives Android Datei-Dashboard) */}
        <TouchableOpacity
          onPress={handlePickAttachment}
          onLongPress={() => insertSnippet('![Anhang]()')}
          disabled={disabled}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
        >
          <Paperclip size={18} color={attachments.length > 0 ? colors.link : colors.mutedForeground} />
        </TouchableOpacity>

        {/* Kettenglied (Link / Notiz verlinken) */}
        <TouchableOpacity
          onPress={() => setShowLinkModal(true)}
          onLongPress={() => insertSnippet('[Link](https://)')}
          disabled={disabled}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          activeOpacity={0.7}
        >
          <LinkIcon size={18} color={colors.mutedForeground} />
        </TouchableOpacity>
      </View>

      {/* Inline Visibility Selector (Kein Modal / Kein Popup) */}
      {showVisibilityMenu && (
        <Animated.View
          entering={FadeIn.duration(150)}
          exiting={FadeOut.duration(80)}
          style={{
            backgroundColor: colors.popover,
            borderColor: colors.inputBorder,
            borderWidth: 1,
            borderRadius: 14,
            padding: 6,
            marginBottom: 10,
          }}
        >
          {VISIBILITY_OPTIONS.map((item) => {
            const isSelected = visibility === item.id;
            const ItemIcon = item.Icon;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => handleSelectVisibility(item.id)}
                activeOpacity={0.7}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingHorizontal: 10,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: isSelected ? colors.primarySoft : 'transparent',
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ItemIcon size={15} color={isSelected ? colors.primary : colors.mutedForeground} />
                  <Text
                    style={{
                      color: isSelected ? colors.foreground : colors.mutedForeground,
                      fontSize: 13,
                      fontWeight: isSelected ? '600' : '400',
                    }}
                  >
                    {t(item.labelKey)}
                  </Text>
                </View>
                {isSelected && <Check size={15} color={colors.primary} />}
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      )}

      {/* 3. Unten – Aktions-Leiste */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        {/* Links: Sichtbarkeits-Pill */}
        <TouchableOpacity
          onPress={toggleVisibilityMenu}
          disabled={disabled}
          activeOpacity={0.7}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.background,
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <ActiveVisIcon size={14} color={colors.mutedForeground} />
          <Text
            style={{
              color: colors.foreground,
              fontSize: 12,
              fontWeight: '500',
            }}
            numberOfLines={1}
          >
            {t(activeVis.labelKey)}
          </Text>
          <ChevronsUpDown size={13} color={colors.mutedForeground} />
        </TouchableOpacity>

        {/* Rechts: Speichern-Button */}
        <TouchableOpacity
          onPress={handleSave}
          disabled={!canSubmit}
          activeOpacity={0.8}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.primary,
            opacity: canSubmit ? 1 : 0.5,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 999,
          }}
        >
          {busy ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ActivityIndicator size="small" color={colors.primaryForeground} />
              {isUploadingAttachments && (
                <Text
                  style={{
                    color: colors.primaryForeground,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  Upload...
                </Text>
              )}
            </View>
          ) : (
            <>
              <Text
                style={{
                  color: colors.primaryForeground,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {t('common.save')}
              </Text>
              <Send size={14} color={colors.primaryForeground} />
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Memo Link / Embed Modal */}
      <MemoLinkModal
        visible={showLinkModal}
        onClose={() => {
          setShowLinkModal(false);
          setTimeout(() => inputRef.current?.focus(), 100);
        }}
        memos={memos}
        onSelectMemo={(snippet) => insertSnippet(snippet)}
      />
    </View>
  );
});

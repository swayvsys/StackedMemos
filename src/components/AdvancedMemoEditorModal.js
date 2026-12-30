import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Search,
  Lock,
  Users,
  Globe,
  Check,
  Eye,
  ListChecks,
  Code2,
  GripVertical,
  Plus,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  Undo2,
  Bold,
  Italic,
  List,
  ListOrdered,
  CheckSquare,
  Code,
  Hash,
  Trash2,
  ArrowUp,
  ArrowDown,
  CornerDownRight,
  CornerUpLeft,
  X,
  Type,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { toggleCheckboxAtLine } from '../utils/checklistHelper';
import { parseMemoLineTokens } from '../utils/linkParser';
import {
  parseDocumentLines,
  splitChecklistCompleted,
  updateLineTextAt,
  indentLineAt,
  moveLineToIndex,
  insertChildCheckboxAfter,
  appendChecklistItem,
  appendLine,
  deleteLineAt,
  clearCompletedCheckboxes,
  convertLineTypeAt,
  applyMarkdownFormat,
} from '../utils/advancedEditorHelper';

const MAX_UNDO_HISTORY = 40;

export default function AdvancedMemoEditorModal({
  visible,
  memo,
  onClose,
  onSave,
}) {
  const { colors, isTerminal, monoFont, cardRadius } = useTheme();
  const { t } = useI18n();

  const [activeTab, setActiveTab] = useState('view'); // 'view' | 'editor' | 'markdown'
  const [draftContent, setDraftContent] = useState('');
  const [initialContent, setInitialContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [newItemText, setNewItemText] = useState('');
  const [rowMenuItem, setRowMenuItem] = useState(null);
  const [pendingFocusLineIndex, setPendingFocusLineIndex] = useState(null);

  // Markdown tab undo + selection tracking
  const [undoStack, setUndoStack] = useState([]);
  const [mdSelection, setMdSelection] = useState({ start: 0, end: 0 });
  const mdInputRef = useRef(null);
  const lastUndoPushRef = useRef(0);
  const rowInputRefs = useRef({});
  const memoKeyRef = useRef(null);

  // Reset editor state cleanly each time modal opens for a memo
  useEffect(() => {
    if (!visible || !memo) {
      memoKeyRef.current = null;
      return;
    }
    const key = memo.name || memo.id || '';
    if (memoKeyRef.current === key) return;
    memoKeyRef.current = key;

    const raw = typeof memo.content === 'string' ? memo.content : String(memo.content || '');
    setInitialContent(raw);
    setDraftContent(raw);
    setActiveTab('view');
    setShowSearch(false);
    setSearchQuery('');
    setShowCompleted(false);
    setNewItemText('');
    setRowMenuItem(null);
    setPendingFocusLineIndex(null);
    setUndoStack([]);
    setMdSelection({ start: raw.length, end: raw.length });
  }, [visible, memo]);

  // Focus newly added sub-item or block inside Editor tab
  useEffect(() => {
    if (pendingFocusLineIndex === null || activeTab !== 'editor') return undefined;
    const targetIdx = pendingFocusLineIndex;
    const timer = setTimeout(() => {
      const ref = rowInputRefs.current[targetIdx];
      if (ref && typeof ref.focus === 'function') {
        ref.focus();
      }
      setPendingFocusLineIndex(null);
    }, 80);
    return () => clearTimeout(timer);
  }, [pendingFocusLineIndex, activeTab, draftContent]);

  const hasChanges = draftContent !== initialContent;

  const parsedLines = useMemo(
    () => parseDocumentLines(draftContent),
    [draftContent]
  );

  const { openItems, completedItems } = useMemo(
    () => splitChecklistCompleted(parsedLines),
    [parsedLines]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleOpenItems = useMemo(() => {
    if (!normalizedQuery) return openItems;
    return openItems.filter((item) =>
      String(item.text || item.raw || '').toLowerCase().includes(normalizedQuery)
    );
  }, [openItems, normalizedQuery]);

  const visibleCompletedItems = useMemo(() => {
    if (!normalizedQuery) return completedItems;
    return completedItems.filter((item) =>
      String(item.text || item.raw || '').toLowerCase().includes(normalizedQuery)
    );
  }, [completedItems, normalizedQuery]);

  const pushUndoSnapshot = useCallback((snapshot) => {
    setUndoStack((prev) => {
      if (prev.length > 0 && prev[prev.length - 1] === snapshot) return prev;
      const next = [...prev, snapshot];
      return next.length > MAX_UNDO_HISTORY
        ? next.slice(next.length - MAX_UNDO_HISTORY)
        : next;
    });
  }, []);

  const applyDraftMutation = useCallback(
    (nextContent, { pushUndo = true } = {}) => {
      setDraftContent((prev) => {
        if (nextContent === prev) return prev;
        if (pushUndo) {
          pushUndoSnapshot(prev);
        }
        return nextContent;
      });
    },
    [pushUndoSnapshot]
  );

  const handleSave = async () => {
    if (!memo || isSaving || !hasChanges || typeof onSave !== 'function') return;
    setIsSaving(true);
    try {
      const ok = await onSave(memo, draftContent);
      if (ok) {
        setInitialContent(draftContent);
        memoKeyRef.current = null;
        if (onClose) onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestClose = () => {
    if (isSaving) return;
    if (!hasChanges) {
      memoKeyRef.current = null;
      if (onClose) onClose();
      return;
    }

    Alert.alert(
      t('advEditor.discardTitle'),
      t('advEditor.discardBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('advEditor.discardBtn'),
          style: 'destructive',
          onPress: () => {
            memoKeyRef.current = null;
            if (onClose) onClose();
          },
        },
        {
          text: t('common.save'),
          onPress: handleSave,
        },
      ]
    );
  };

  const handleToggleCheckbox = (lineIndex) => {
    applyDraftMutation(toggleCheckboxAtLine(draftContent, lineIndex));
  };

  const handleUpdateRowText = (lineIndex, text) => {
    const now = Date.now();
    const shouldPush = now - lastUndoPushRef.current > 700;
    if (shouldPush) lastUndoPushRef.current = now;
    applyDraftMutation(updateLineTextAt(draftContent, lineIndex, text), {
      pushUndo: shouldPush,
    });
  };

  const handleAddSubItem = (lineIndex) => {
    const result = insertChildCheckboxAfter(draftContent, lineIndex, '');
    applyDraftMutation(result.content);
    setActiveTab('editor');
    setPendingFocusLineIndex(result.insertedLineIndex);
  };

  const handleQuickAddItem = () => {
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const result = appendChecklistItem(draftContent, trimmed, 0);
    applyDraftMutation(result.content);
    setNewItemText('');
  };

  const handleAddBlock = (kind) => {
    let result;
    if (kind === 'heading') {
      result = appendLine(draftContent, '# ');
    } else if (kind === 'text') {
      result = appendLine(draftContent, '');
    } else {
      result = appendChecklistItem(draftContent, '', 0);
    }
    applyDraftMutation(result.content);
    setActiveTab('editor');
    setPendingFocusLineIndex(result.insertedLineIndex);
  };

  const handleClearCompleted = () => {
    if (completedItems.length === 0) return;
    Alert.alert(
      t('advEditor.clearCompletedTitle'),
      t('advEditor.clearCompletedBody', { count: completedItems.length }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            applyDraftMutation(clearCompletedCheckboxes(draftContent));
            setShowCompleted(false);
          },
        },
      ]
    );
  };

  const handleMarkdownTextChange = (nextText) => {
    const now = Date.now();
    const shouldPush = now - lastUndoPushRef.current > 700;
    if (shouldPush) lastUndoPushRef.current = now;
    applyDraftMutation(nextText, { pushUndo: shouldPush });
  };

  const handleUndo = () => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setDraftContent(previous);
      return prev.slice(0, prev.length - 1);
    });
  };

  const handleMarkdownToolbar = (action) => {
    if (action === 'undo') {
      handleUndo();
      return;
    }
    const result = applyMarkdownFormat(draftContent, mdSelection, action);
    pushUndoSnapshot(draftContent);
    setDraftContent(result.content);
    setMdSelection(result.selection);
    setTimeout(() => {
      mdInputRef.current?.focus();
    }, 40);
  };

  const renderHighlightedText = (text, baseStyle) => {
    const tokens = parseMemoLineTokens(String(text ?? ''));
    return (
      <Text style={baseStyle}>
        {tokens.map((tok, idx) => {
          if (tok.type === 'tag') {
            return (
              <Text key={`t-${idx}`} style={{ color: colors.tag, fontWeight: '600' }}>
                {tok.displayText}
              </Text>
            );
          }
          if (tok.type === 'link') {
            return (
              <Text
                key={`t-${idx}`}
                style={{ color: colors.link, textDecorationLine: 'underline' }}
              >
                {tok.displayText}
              </Text>
            );
          }
          return tok.value;
        })}
      </Text>
    );
  };

  const renderVisibilityIcon = () => {
    if (memo?.visibility === 'PUBLIC') {
      return <Globe size={16} color={colors.mutedForeground} />;
    }
    if (memo?.visibility === 'PROTECTED') {
      return <Users size={16} color={colors.mutedForeground} />;
    }
    return <Lock size={16} color={colors.mutedForeground} />;
  };

  const renderCompletedAccordion = () => {
    if (visibleCompletedItems.length === 0) return null;

    return (
      <View
        style={{
          marginTop: 18,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 12,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <TouchableOpacity
            onPress={() => setShowCompleted((prev) => !prev)}
            activeOpacity={0.7}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 6,
              flex: 1,
            }}
          >
            <Text
              style={{
                color: colors.mutedForeground,
                fontSize: 14,
                fontWeight: '600',
                fontFamily: monoFont,
              }}
            >
              {t('advEditor.completedCount', { count: visibleCompletedItems.length })}
            </Text>
            {showCompleted ? (
              <ChevronUp size={16} color={colors.mutedForeground} />
            ) : (
              <ChevronDown size={16} color={colors.mutedForeground} />
            )}
          </TouchableOpacity>

          {showCompleted && (
            <TouchableOpacity
              onPress={handleClearCompleted}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ paddingVertical: 4, paddingHorizontal: 8 }}
            >
              <Text style={{ color: colors.destructive, fontSize: 12, fontWeight: '600' }}>
                {t('advEditor.clearCompleted')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {showCompleted && (
          <View style={{ marginTop: 8, gap: 6 }}>
            {visibleCompletedItems.map((item) => (
              <View
                key={`done-${item.lineIndex}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingLeft: item.indentLevel * 18,
                  paddingVertical: 6,
                  gap: 10,
                }}
              >
                <TouchableOpacity
                  onPress={() => handleToggleCheckbox(item.lineIndex)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: isTerminal ? 4 : 6,
                    backgroundColor: colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Check size={13} color={colors.primaryForeground} strokeWidth={3} />
                </TouchableOpacity>
                <Text
                  onPress={() => handleToggleCheckbox(item.lineIndex)}
                  style={{
                    flex: 1,
                    color: colors.subtleForeground,
                    textDecorationLine: 'line-through',
                    fontFamily: monoFont,
                    fontSize: 14.5,
                    lineHeight: 20,
                  }}
                >
                  {item.text || ' '}
                </Text>
                <TouchableOpacity
                  onPress={() => setRowMenuItem(item)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={{ padding: 4 }}
                >
                  <MoreVertical size={15} color={colors.subtleForeground} />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  const renderViewTab = () => (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 36 }}
      keyboardShouldPersistTaps="handled"
    >
      {visibleOpenItems.length === 0 ? (
        <View style={{ paddingVertical: 28, alignItems: 'center' }}>
          <Text style={{ color: colors.mutedForeground, fontSize: 13.5 }}>
            {t('advEditor.emptyNote')}
          </Text>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          {visibleOpenItems.map((item) => {
            if (item.type === 'heading') {
              const fontSize = item.level === 1 ? 22 : item.level === 2 ? 18 : 16;
              return (
                <View
                  key={`v-${item.lineIndex}`}
                  style={{
                    paddingTop: item.lineIndex === 0 ? 2 : 12,
                    paddingBottom: 4,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <Text
                    style={{
                      flex: 1,
                      color: colors.foreground,
                      fontSize,
                      fontWeight: '700',
                      fontFamily: monoFont,
                    }}
                  >
                    {item.text}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setRowMenuItem(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={{ padding: 4 }}
                  >
                    <MoreVertical size={15} color={colors.subtleForeground} />
                  </TouchableOpacity>
                </View>
              );
            }

            if (item.type === 'checkbox') {
              return (
                <View
                  key={`v-${item.lineIndex}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingLeft: item.indentLevel * 20,
                    paddingVertical: 7,
                    gap: 8,
                  }}
                >
                  <GripVertical size={14} color={colors.subtleForeground} />
                  <TouchableOpacity
                    onPress={() => handleToggleCheckbox(item.lineIndex)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    style={{
                      width: 21,
                      height: 21,
                      borderRadius: isTerminal ? 4 : 6,
                      borderWidth: 1.5,
                      borderColor: colors.mutedForeground,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  />
                  <TouchableOpacity
                    onPress={() => handleToggleCheckbox(item.lineIndex)}
                    activeOpacity={0.75}
                    style={{ flex: 1, minWidth: 0 }}
                  >
                    {renderHighlightedText(item.text || ' ', {
                      color: colors.foreground,
                      fontSize: 15,
                      lineHeight: 21,
                      fontFamily: monoFont,
                    })}
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleAddSubItem(item.lineIndex)}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    accessibilityLabel={t('advEditor.addSubItem')}
                    style={{ padding: 4 }}
                  >
                    <Plus size={16} color={colors.mutedForeground} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setRowMenuItem(item)}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
                    style={{ padding: 4 }}
                  >
                    <MoreVertical size={16} color={colors.mutedForeground} />
                  </TouchableOpacity>
                </View>
              );
            }

            if (item.type === 'bullet') {
              return (
                <View
                  key={`v-${item.lineIndex}`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-start',
                    paddingLeft: item.indentLevel * 18 + 6,
                    paddingVertical: 4,
                    gap: 8,
                  }}
                >
                  <Text style={{ color: colors.primary, fontSize: 16, lineHeight: 21 }}>•</Text>
                  <View style={{ flex: 1 }}>
                    {renderHighlightedText(item.text, {
                      color: colors.foreground,
                      fontSize: 15,
                      lineHeight: 21,
                      fontFamily: monoFont,
                    })}
                  </View>
                </View>
              );
            }

            return (
              <View
                key={`v-${item.lineIndex}`}
                style={{ paddingVertical: 3, paddingHorizontal: 2 }}
              >
                {renderHighlightedText(item.raw, {
                  color: colors.foreground,
                  fontSize: 15,
                  lineHeight: 22,
                  fontFamily: monoFont,
                })}
              </View>
            );
          })}
        </View>
      )}

      {/* Quick Add Item Row */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginTop: 14,
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: isTerminal ? 8 : 14,
          paddingHorizontal: 12,
          paddingVertical: 6,
        }}
      >
        <Plus size={16} color={colors.mutedForeground} />
        <TextInput
          value={newItemText}
          onChangeText={setNewItemText}
          onSubmitEditing={handleQuickAddItem}
          returnKeyType="done"
          placeholder={t('advEditor.addItemPlaceholder')}
          placeholderTextColor={colors.subtleForeground}
          style={{
            flex: 1,
            color: colors.foreground,
            fontSize: 14.5,
            fontFamily: monoFont,
            paddingVertical: 6,
          }}
        />
        {newItemText.trim().length > 0 && (
          <TouchableOpacity
            onPress={handleQuickAddItem}
            style={{
              backgroundColor: colors.primary,
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
            }}
          >
            <Check size={14} color={colors.primaryForeground} />
          </TouchableOpacity>
        )}
      </View>

      {renderCompletedAccordion()}
    </ScrollView>
  );

  const renderEditorTab = () => (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 40 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ gap: 6 }}>
        {visibleOpenItems.map((item) => {
          const isHeading = item.type === 'heading';
          const isCheckbox = item.type === 'checkbox';
          const isBullet = item.type === 'bullet';

          return (
            <View
              key={`e-${item.lineIndex}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingLeft: (isCheckbox || isBullet ? item.indentLevel : 0) * 18,
                paddingVertical: 4,
                gap: 6,
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: isTerminal ? 6 : 12,
                paddingHorizontal: 8,
              }}
            >
              <GripVertical size={14} color={colors.subtleForeground} />

              {isCheckbox ? (
                <TouchableOpacity
                  onPress={() => handleToggleCheckbox(item.lineIndex)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: isTerminal ? 4 : 6,
                    borderWidth: 1.5,
                    borderColor: colors.mutedForeground,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 2,
                  }}
                />
              ) : (
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderWidth: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={{
                      color: isHeading ? colors.primary : colors.mutedForeground,
                      fontSize: 10.5,
                      fontWeight: '700',
                      fontFamily: monoFont || 'monospace',
                    }}
                  >
                    {isHeading ? `H${item.level}` : isBullet ? '•' : '¶'}
                  </Text>
                </View>
              )}

              <TextInput
                ref={(el) => {
                  if (el) rowInputRefs.current[item.lineIndex] = el;
                }}
                value={item.type === 'text' ? item.raw : item.text}
                onChangeText={(txt) => handleUpdateRowText(item.lineIndex, txt)}
                placeholder={
                  item.indentLevel > 0
                    ? t('advEditor.subItemPlaceholder')
                    : t('advEditor.addItemPlaceholder')
                }
                placeholderTextColor={colors.subtleForeground}
                multiline={false}
                style={{
                  flex: 1,
                  color: colors.foreground,
                  fontSize: isHeading ? (item.level === 1 ? 17 : 15.5) : 14.5,
                  fontWeight: isHeading ? '700' : '400',
                  fontFamily: monoFont,
                  paddingVertical: 7,
                  paddingHorizontal: 4,
                }}
              />

              <TouchableOpacity
                onPress={() => handleAddSubItem(item.lineIndex)}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                accessibilityLabel={t('advEditor.addSubItem')}
                style={{ padding: 4 }}
              >
                <Plus size={16} color={colors.mutedForeground} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setRowMenuItem(item)}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 6 }}
                style={{ padding: 4 }}
              >
                <MoreVertical size={16} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
          );
        })}
      </View>

      {/* Block quick-add buttons */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          marginTop: 14,
          flexWrap: 'wrap',
        }}
      >
        {[
          { kind: 'task', label: t('advEditor.addTask'), Icon: CheckSquare },
          { kind: 'heading', label: t('advEditor.addHeading'), Icon: Hash },
          { kind: 'text', label: t('advEditor.addText'), Icon: Type },
        ].map(({ kind, label, Icon }) => (
          <TouchableOpacity
            key={kind}
            onPress={() => handleAddBlock(kind)}
            activeOpacity={0.75}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: colors.card,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 8,
            }}
          >
            <Icon size={14} color={colors.primary} />
            <Text style={{ color: colors.foreground, fontSize: 12.5, fontWeight: '600' }}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {renderCompletedAccordion()}
    </ScrollView>
  );

  const renderMarkdownTab = () => {
    const toolbarItems = [
      { id: 'undo', label: null, Icon: Undo2, disabled: undoStack.length === 0 },
      { id: 'h1', label: 'H1', Icon: null },
      { id: 'h2', label: 'H2', Icon: null },
      { id: 'plain', label: 'Abc', Icon: null },
      { id: 'bold', label: null, Icon: Bold },
      { id: 'italic', label: null, Icon: Italic },
      { id: 'bullet', label: null, Icon: List },
      { id: 'numbered', label: null, Icon: ListOrdered },
      { id: 'checkbox', label: null, Icon: CheckSquare },
      { id: 'code', label: null, Icon: Code },
      { id: 'tag', label: null, Icon: Hash },
    ];

    const editorMono =
      monoFont || Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

    return (
      <View style={{ flex: 1 }}>
        {/* Horizontal Markdown Formatting Toolbar */}
        <View
          style={{
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              gap: 6,
              alignItems: 'center',
            }}
          >
            {toolbarItems.map(({ id, label, Icon, disabled }) => (
              <TouchableOpacity
                key={id}
                onPress={() => handleMarkdownToolbar(id)}
                disabled={disabled}
                activeOpacity={0.7}
                style={{
                  minWidth: 34,
                  height: 32,
                  paddingHorizontal: label ? 8 : 6,
                  borderRadius: 8,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: disabled ? 0.38 : 1,
                }}
              >
                {Icon ? (
                  <Icon size={15} color={colors.foreground} />
                ) : (
                  <Text
                    style={{
                      color: colors.foreground,
                      fontSize: 12.5,
                      fontWeight: id === 'plain' ? '500' : '800',
                    }}
                  >
                    {label}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <TextInput
          ref={mdInputRef}
          value={draftContent}
          onChangeText={handleMarkdownTextChange}
          onSelectionChange={(e) => setMdSelection(e.nativeEvent.selection)}
          multiline
          scrollEnabled
          textAlignVertical="top"
          placeholder={t('advEditor.markdownPlaceholder')}
          placeholderTextColor={colors.subtleForeground}
          autoCapitalize="none"
          style={{
            flex: 1,
            paddingHorizontal: 16,
            paddingTop: 14,
            paddingBottom: 32,
            color: colors.foreground,
            fontFamily: editorMono,
            fontSize: 14.5,
            lineHeight: 22,
          }}
        />
      </View>
    );
  };

  const tabs = [
    { id: 'view', label: t('advEditor.tabView'), Icon: Eye },
    { id: 'editor', label: t('advEditor.tabEditor'), Icon: ListChecks },
    { id: 'markdown', label: t('advEditor.tabMarkdown'), Icon: Code2 },
  ];

  const menuActions = rowMenuItem
    ? [
        {
          id: 'subitem',
          label: t('advEditor.addSubItem'),
          Icon: Plus,
          color: colors.foreground,
          onPress: () => handleAddSubItem(rowMenuItem.lineIndex),
        },
        ...(rowMenuItem.type === 'checkbox' || rowMenuItem.type === 'bullet'
          ? [
              {
                id: 'indent',
                label: t('advEditor.indent'),
                Icon: CornerDownRight,
                color: colors.foreground,
                onPress: () =>
                  applyDraftMutation(indentLineAt(draftContent, rowMenuItem.lineIndex, 1)),
              },
              {
                id: 'outdent',
                label: t('advEditor.outdent'),
                Icon: CornerUpLeft,
                color: colors.foreground,
                onPress: () =>
                  applyDraftMutation(indentLineAt(draftContent, rowMenuItem.lineIndex, -1)),
              },
            ]
          : []),
        {
          id: 'up',
          label: t('advEditor.moveUp'),
          Icon: ArrowUp,
          color: colors.foreground,
          onPress: () =>
            applyDraftMutation(
              moveLineToIndex(draftContent, rowMenuItem.lineIndex, rowMenuItem.lineIndex - 1)
            ),
        },
        {
          id: 'down',
          label: t('advEditor.moveDown'),
          Icon: ArrowDown,
          color: colors.foreground,
          onPress: () =>
            applyDraftMutation(
              moveLineToIndex(draftContent, rowMenuItem.lineIndex, rowMenuItem.lineIndex + 1)
            ),
        },
        {
          id: 'toTask',
          label: t('advEditor.convertTask'),
          Icon: CheckSquare,
          color: colors.mutedForeground,
          onPress: () =>
            applyDraftMutation(
              convertLineTypeAt(draftContent, rowMenuItem.lineIndex, 'checkbox')
            ),
        },
        {
          id: 'toHeading',
          label: t('advEditor.convertHeading'),
          Icon: Hash,
          color: colors.mutedForeground,
          onPress: () =>
            applyDraftMutation(
              convertLineTypeAt(draftContent, rowMenuItem.lineIndex, 'heading1')
            ),
        },
        {
          id: 'toText',
          label: t('advEditor.convertText'),
          Icon: Type,
          color: colors.mutedForeground,
          onPress: () =>
            applyDraftMutation(
              convertLineTypeAt(draftContent, rowMenuItem.lineIndex, 'text')
            ),
        },
        {
          id: 'delete',
          label: t('advEditor.deleteLine'),
          Icon: Trash2,
          color: colors.destructive,
          onPress: () =>
            applyDraftMutation(deleteLineAt(draftContent, rowMenuItem.lineIndex)),
        },
      ]
    : [];

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={handleRequestClose}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.background }}
        edges={['top', 'left', 'right', 'bottom']}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Top Header */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <TouchableOpacity
                onPress={handleRequestClose}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ArrowLeft size={18} color={colors.foreground} />
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 17,
                    fontWeight: '700',
                    fontFamily: monoFont,
                  }}
                >
                  {t('advEditor.title')}
                </Text>
                {hasChanges && (
                  <View
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 4,
                      backgroundColor: colors.primary,
                    }}
                  />
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  setShowSearch((prev) => {
                    if (prev) setSearchQuery('');
                    return !prev;
                  });
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  backgroundColor: showSearch ? colors.primarySoft : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Search size={17} color={showSearch ? colors.primary : colors.mutedForeground} />
              </TouchableOpacity>

              <View
                style={{
                  width: 28,
                  height: 28,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {renderVisibilityIcon()}
              </View>

              <TouchableOpacity
                onPress={handleSave}
                disabled={!hasChanges || isSaving}
                activeOpacity={0.8}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: colors.primary,
                  opacity: hasChanges && !isSaving ? 1 : 0.42,
                  borderRadius: 999,
                  paddingHorizontal: 13,
                  paddingVertical: 7,
                }}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={colors.primaryForeground} />
                ) : (
                  <>
                    <Check size={14} color={colors.primaryForeground} strokeWidth={2.5} />
                    <Text
                      style={{
                        color: colors.primaryForeground,
                        fontSize: 12.5,
                        fontWeight: '700',
                      }}
                    >
                      {t('common.save')}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* 3-Tab Segmented Switcher: Ansicht | Editor | Markdown */}
          <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: isTerminal ? 8 : 999,
                overflow: 'hidden',
              }}
            >
              {tabs.map(({ id, label, Icon }, idx) => {
                const isActive = activeTab === id;
                return (
                  <TouchableOpacity
                    key={id}
                    onPress={() => setActiveTab(id)}
                    activeOpacity={0.8}
                    style={{
                      flex: 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                      paddingVertical: 9,
                      backgroundColor: isActive ? colors.primarySoftStrong : 'transparent',
                      borderRightWidth: idx < tabs.length - 1 ? 1 : 0,
                      borderRightColor: colors.border,
                    }}
                  >
                    <Icon
                      size={15}
                      color={isActive ? colors.primary : colors.mutedForeground}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: isActive ? colors.foreground : colors.mutedForeground,
                        fontSize: 13,
                        fontWeight: isActive ? '700' : '500',
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Optional inline search bar for View / Editor tabs */}
          {showSearch && activeTab !== 'markdown' && (
            <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                }}
              >
                <Search size={14} color={colors.mutedForeground} />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  autoFocus
                  placeholder={t('advEditor.searchPlaceholder')}
                  placeholderTextColor={colors.subtleForeground}
                  style={{
                    flex: 1,
                    color: colors.foreground,
                    fontSize: 13.5,
                    paddingVertical: 4,
                  }}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <X size={15} color={colors.mutedForeground} />
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* Active Tab Body */}
          <View style={{ flex: 1 }}>
            {activeTab === 'view' && renderViewTab()}
            {activeTab === 'editor' && renderEditorTab()}
            {activeTab === 'markdown' && renderMarkdownTab()}
          </View>

          {/* Row Action Modal */}
          {Boolean(rowMenuItem) && (
            <Modal
              visible={true}
              transparent
              animationType="fade"
              onRequestClose={() => setRowMenuItem(null)}
            >
              <TouchableOpacity
                activeOpacity={1}
                onPress={() => setRowMenuItem(null)}
                style={{
                  flex: 1,
                  backgroundColor: 'rgba(0,0,0,0.6)',
                  justifyContent: 'center',
                  alignItems: 'center',
                  paddingHorizontal: 24,
                }}
              >
                <View
                  style={{
                    width: '100%',
                    maxWidth: 320,
                    backgroundColor: colors.popover,
                    borderColor: colors.inputBorder,
                    borderWidth: 1,
                    borderRadius: cardRadius,
                    padding: 10,
                  }}
                >
                  {menuActions.map(({ id, label, Icon, color, onPress }) => (
                    <TouchableOpacity
                      key={id}
                      onPress={() => {
                        setRowMenuItem(null);
                        onPress();
                      }}
                      activeOpacity={0.75}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingHorizontal: 12,
                        paddingVertical: 11,
                        borderRadius: 10,
                      }}
                    >
                      <Icon size={16} color={color} />
                      <Text style={{ color, fontSize: 14, fontWeight: '500' }}>
                        {label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </TouchableOpacity>
            </Modal>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

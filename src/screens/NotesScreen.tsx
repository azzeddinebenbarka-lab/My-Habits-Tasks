import { DrawerMenuButton } from '../components/DrawerMenuButton';
import React, { useState, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Animated, PanResponder } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getAllNotes, createNote, updateNote, deleteNote as deleteNoteDB } from '../database';
import { generateId } from '../utils';
import { noteMatches } from '../utils/noteSearch';
import type { Note } from '../types';
import type { Theme } from '../theme/themes';

const noteTags = ['Working', 'Blogging', 'Personal', 'Study', 'Ideas', 'Todo'];
const noteColors = ['#FF6B6B', '#4ECDC4', '#95E1D3', '#AA96DA', '#FFD93D', '#F38181'];

const SwipeableNote = ({ note, tagLabel, locale, onEdit, onDelete, isSelected, deleteLabel, theme }: {
  note: Note;
  tagLabel: string;
  locale: string;
  onEdit: () => void;
  onDelete: () => void;
  isSelected: boolean;
  deleteLabel: string;
  theme: Theme;
}) => {
  const pan = useRef(new Animated.Value(0)).current;
  const panResponder = useMemo(() => {
    const reset = () => Animated.spring(pan, { toValue: 0, useNativeDriver: true }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) => dx < -12 && Math.abs(dx) > Math.abs(dy) * 1.5,
      onPanResponderMove: (_, { dx }) => pan.setValue(Math.min(0, dx)),
      onPanResponderRelease: (_, { dx }) => {
        reset();
        if (dx < -100) onDelete();
      },
      onPanResponderTerminate: reset,
    });
  }, [pan, onDelete]);

  const dynamicStyles = styles(theme);

  return (
    <View style={dynamicStyles.swipeContainer}>
      <View style={dynamicStyles.deleteBackground} />
      <Animated.View
        style={[
          dynamicStyles.noteCardWrapper,
          {
            transform: [{ translateX: pan }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={[
            dynamicStyles.noteCard,
            isSelected && { borderColor: theme.primary, borderWidth: 2 }
          ]}
          accessibilityRole="button"
          onPress={onEdit}
          onLongPress={onDelete}
          activeOpacity={0.95}
          delayLongPress={500}
        >
          <Text style={dynamicStyles.noteTitle} numberOfLines={1}>
            {note.title}
          </Text>
          <Text style={dynamicStyles.noteContent} numberOfLines={3}>
            {note.content}
          </Text>
          <View style={dynamicStyles.noteFooter}>
            <View style={[dynamicStyles.noteTag, { backgroundColor: note.color }]}>
              <Ionicons name="pricetag" size={12} color="#FFFFFF" />
              <Text style={dynamicStyles.noteTagText}>{tagLabel}</Text>
            </View>
            <Text style={dynamicStyles.noteDate}>
              {new Date(note.updated_at).toLocaleString(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={deleteLabel}
          style={dynamicStyles.deleteAction} onPress={onDelete}>
          <Ionicons name="trash-outline" size={18} color={theme.textSecondary} />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export default function NotesScreen() {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [notes, setNotes] = useState<Note[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState(noteTags[0]);
  const [newColor, setNewColor] = useState(noteColors[0]);
  const [customTag, setCustomTag] = useState('');
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const listRef = useRef<ScrollView>(null);
  const formOpen = isAdding || editingId !== null;
  const tagLabel = (tag: string) => noteTags.includes(tag) ? t(`notes.tags.${tag.toLowerCase()}`) : tag;

  const loadNotes = useCallback(() => {
    const data = getAllNotes();
    setNotes(data);
    setSelectedTagFilter(filter => data.some(note => note.tag === filter) ? filter : null);
    if (data.length === 0) setSearch('');
  }, []);

  useFocusEffect(loadNotes);

  const closeForm = () => {
    setEditingId(null);
    setIsAdding(false);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setCustomTag('');
    setShowCustomTagInput(false);
  };

  const confirmDiscard = (action: () => void) => {
    const saved = notes.find(note => note.id === editingId);
    const draftTag = showCustomTagInput ? customTag.trim() : newTag;
    const dirty = saved
      ? newTitle !== saved.title || newContent !== saved.content || draftTag !== saved.tag || newColor !== saved.color
      : Boolean(newTitle.trim() || newContent.trim() || customTag.trim());
    if (!formOpen || !dirty) {
      action();
      return;
    }
    Alert.alert(t('notes.discardDraft'), t('notes.discardDraftMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('notes.discard'), style: 'destructive', onPress: action },
    ]);
  };

  const openForm = (note?: Note) => {
    if (note && editingId === note.id) return;
    confirmDiscard(() => {
      setEditingId(note?.id ?? null);
      setIsAdding(!note);
      setNewTitle(note?.title ?? '');
      setNewContent(note?.content ?? '');
      setNewTag(note?.tag ?? noteTags[0]);
      setNewColor(note?.color ?? noteColors[0]);
      const custom = Boolean(note && !noteTags.includes(note.tag));
      setCustomTag(custom ? note?.tag ?? '' : '');
      setShowCustomTagInput(custom);
      listRef.current?.scrollTo({ y: 0, animated: true });
    });
  };

  const saveNote = () => {
    if (!newTitle.trim() && !newContent.trim()) {
      Alert.alert(t('common.error'), t('notes.enterContent'));
      return;
    }

    const tag = showCustomTagInput ? customTag.trim() : newTag;
    if (showCustomTagInput && !tag) {
      Alert.alert(t('common.error'), t('notes.customTagRequired'));
      return;
    }

    const now = new Date().toISOString();
    const fields = {
      title: newTitle.trim() || t('notes.untitledNote'),
      content: newContent.trim(),
      tag,
      color: newColor,
      updated_at: now,
    };
    try {
      if (editingId) updateNote(editingId, fields);
      else createNote({ ...fields, id: generateId('note_'), created_at: now });
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    if (selectedTagFilter && fields.tag !== selectedTagFilter) setSelectedTagFilter(null);
    if (!noteMatches(fields, search, null, tagLabel(fields.tag))) setSearch('');
    loadNotes();
    closeForm();
  };

  const deleteNoteLocal = (id: string) => {
    Alert.alert(t('notes.deleteConfirmTitle'), t('notes.deleteConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        try {
          deleteNoteDB(id);
          if (editingId === id) closeForm();
          loadNotes();
        } catch {
          Alert.alert(t('common.error'), t('notes.deleteFailed'));
        }
      } },
    ]);
  };

  const visibleNotes = notes.filter(note => noteMatches(note, search, selectedTagFilter, tagLabel(note.tag)));

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={dynamicStyles.welcomeText}>{t('notes.title')}</Text>
            <Text style={dynamicStyles.title}>{t('notes.myNotes')}</Text>
          </View>
          <TouchableOpacity 
            style={dynamicStyles.addButton}
            accessibilityRole="button"
            accessibilityLabel={t(formOpen ? 'common.cancel' : 'notes.newNote')}
            onPress={() => formOpen ? confirmDiscard(closeForm) : openForm()}
          >
            <Ionicons name={formOpen ? "close" : "add"} size={24} color="#FFF" />
          </TouchableOpacity>
        </View>

        {notes.length > 0 && (
          <View style={[dynamicStyles.inputContainer, { marginHorizontal: 20, marginTop: 16, marginBottom: 0 }]}>
            <Ionicons name="search-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
            <TextInput
              style={dynamicStyles.inputField}
              value={search}
              onChangeText={setSearch}
              placeholder={t('notes.search')}
              accessibilityLabel={t('notes.search')}
              placeholderTextColor={theme.textSecondary}
              returnKeyType="search"
            />
          </View>
        )}

        {/* Tags Filter */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          style={dynamicStyles.tagsFilterContainer}
          contentContainerStyle={dynamicStyles.tagsFilterContent}
        >
          <TouchableOpacity
            style={[
              dynamicStyles.tagFilterChip,
              !selectedTagFilter && dynamicStyles.tagFilterChipActive
            ]}
            onPress={() => setSelectedTagFilter(null)}
          >
            <Text style={[
              dynamicStyles.tagFilterText,
              !selectedTagFilter && dynamicStyles.tagFilterTextActive
            ]}>
              {t('tasks.all')} ({notes.length})
            </Text>
          </TouchableOpacity>
          {Array.from(new Set(notes.map(n => n.tag).filter(t => t))).map((tag) => (
            <TouchableOpacity
              key={tag}
              style={[
                dynamicStyles.tagFilterChip,
                selectedTagFilter === tag && dynamicStyles.tagFilterChipActive
              ]}
              onPress={() => setSelectedTagFilter(selectedTagFilter === tag ? null : tag)}
            >
              <View style={[
                dynamicStyles.tagFilterDot,
                { backgroundColor: notes.find(n => n.tag === tag)?.color || theme.primary }
              ]} />
              <Text style={[
                dynamicStyles.tagFilterText,
                selectedTagFilter === tag && dynamicStyles.tagFilterTextActive
              ]}>
                {tagLabel(tag)} ({notes.filter(n => n.tag === tag).length})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView 
        ref={listRef}
        style={dynamicStyles.content}
        keyboardShouldPersistTaps="handled"
      >
        {formOpen && (
          <View style={dynamicStyles.newNoteCard}>
            <View style={dynamicStyles.formHeader}>
              <Text style={dynamicStyles.formTitle}>
                {editingId ? t('notes.editNote') : t('notes.newNote')}
              </Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.cancel')}
                onPress={() => confirmDiscard(closeForm)}>
                <Ionicons name="close" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
            <View style={dynamicStyles.inputContainer}>
              <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
              <TextInput
                style={dynamicStyles.inputField}
                placeholder={t('notes.noteTitle')}
                placeholderTextColor={theme.textSecondary}
                value={newTitle}
                onChangeText={setNewTitle}
              />
            </View>
            <View style={[dynamicStyles.inputContainer, { alignItems: 'flex-start' }]}>
              <Ionicons name="document-text-outline" size={20} color={theme.textSecondary} style={[dynamicStyles.inputIcon, { marginTop: 12 }]} />
              <TextInput
                style={[dynamicStyles.inputField, dynamicStyles.textArea]}
                placeholder={t('notes.noteContent')}
                placeholderTextColor={theme.textSecondary}
                value={newContent}
                onChangeText={setNewContent}
                multiline
                numberOfLines={4}
              />
            </View>
            
            {!newTitle.trim() && !newContent.trim() && (
              <View style={dynamicStyles.hintContainer}>
                <Ionicons name="information-circle-outline" size={16} color={theme.primary} />
                <Text style={dynamicStyles.hintText}>
                  {t('notes.enterContent')}
                </Text>
              </View>
            )}
            
            <Text style={dynamicStyles.sectionLabel}>{t('notes.selectTag')}</Text>
            <View style={dynamicStyles.tagSelector}>
              {noteTags.map((tag, index) => (
                <TouchableOpacity
                  key={tag}
                  style={[
                    dynamicStyles.tagOption,
                    { backgroundColor: noteColors[index] },
                    newTag === tag && !showCustomTagInput && dynamicStyles.tagOptionSelected
                  ]}
                  onPress={() => {
                    setNewTag(tag);
                    setNewColor(noteColors[index]);
                    setShowCustomTagInput(false);
                    setCustomTag('');
                  }}
                >
                  <Ionicons 
                    name="pricetag" 
                    size={14} 
                    color="#FFFFFF" 
                  />
                  <Text style={dynamicStyles.tagOptionText}>
                    {t(`notes.tags.${tag.toLowerCase()}`)}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={[
                  dynamicStyles.tagOption,
                  { backgroundColor: theme.primary },
                  showCustomTagInput && dynamicStyles.tagOptionSelected
                ]}
                onPress={() => {
                  setShowCustomTagInput(true);
                }}
              >
                <Ionicons name="add" size={14} color="#FFFFFF" />
                <Text style={dynamicStyles.tagOptionText}>{t('notes.customTag')}</Text>
              </TouchableOpacity>
            </View>

            {showCustomTagInput && (
              <View style={dynamicStyles.customTagContainer}>
                <View style={dynamicStyles.inputContainer}>
                  <Ionicons name="pricetag-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                  <TextInput
                    style={dynamicStyles.inputField}
                    placeholder={t('notes.customTagPlaceholder')}
                    placeholderTextColor={theme.textSecondary}
                    value={customTag}
                    onChangeText={setCustomTag}
                    autoFocus
                  />
                </View>
                <View style={dynamicStyles.colorPicker}>
                  {noteColors.map((color, index) => (
                    <TouchableOpacity
                      key={color}
                      style={[
                        dynamicStyles.colorOption,
                        { backgroundColor: color },
                        newColor === color && dynamicStyles.colorOptionSelected
                      ]}
                      onPress={() => setNewColor(color)}
                    >
                      {newColor === color && (
                        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            <TouchableOpacity 
              style={dynamicStyles.saveButton} 
              accessibilityRole="button"
              onPress={saveNote}
            >
              <Text style={dynamicStyles.saveButtonText}>
                {editingId ? t('notes.updateNote') : t('notes.saveNote')}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {visibleNotes.map((note) => (
          <SwipeableNote
            key={note.id}
            note={note}
            onEdit={() => openForm(note)}
            onDelete={() => deleteNoteLocal(note.id)}
            isSelected={editingId === note.id}
            tagLabel={tagLabel(note.tag)}
            locale={language}
            deleteLabel={t('notes.deleteConfirmTitle')}
            theme={theme}
          />
        ))}

        {notes.length > 0 && visibleNotes.length === 0 && !formOpen && (
          <View style={dynamicStyles.emptyContainer}>
            <Text style={dynamicStyles.emptyText}>{t('notes.noResults')}</Text>
          </View>
        )}

        {notes.length === 0 && !formOpen && (
          <View style={dynamicStyles.emptyContainer}>
            <Ionicons name="document-text-outline" size={80} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('notes.noNotesYet')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('notes.createFirst')}</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerContainer: {
    paddingTop: 10,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: theme.border + '20',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  tagsFilterContainer: {
    marginTop: 16,
    marginBottom: 8,
  },
  tagsFilterContent: {
    paddingHorizontal: 20,
    gap: 8,
  },
  tagFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.background,
    borderWidth: 1,
    borderColor: theme.border,
    gap: 6,
  },
  tagFilterChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  tagFilterDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tagFilterText: {
    ...typography.body,
    fontSize: 13,
    color: theme.textSecondary,
  },
  tagFilterTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  welcomeText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 14,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  newNoteCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  formTitle: {
    ...typography.h3,
    color: theme.text,
  },
  input: {
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    color: theme.text,
    ...typography.body,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  inputIcon: {
    marginEnd: 8,
  },
  inputField: {
    flex: 1,
    padding: 12,
    color: theme.text,
    ...typography.body,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 12,
    marginTop: 8,
  },
  tagSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
    gap: 8,
  },
  tagOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    gap: 6,
  },
  tagOptionSelected: {
    borderWidth: 3,
    borderColor: theme.primary,
  },
  tagOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  saveButton: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  saveButtonText: {
    ...typography.bodyBold,
    color: '#FFFFFF',
  },
  hintContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: theme.primary + '10',
    borderRadius: 8,
    marginTop: 8,
    marginBottom: 8,
  },
  hintText: {
    ...typography.caption,
    color: theme.primary,
    flex: 1,
  },
  customTagContainer: {
    marginTop: 12,
    gap: 12,
  },
  customTagInput: {
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 12,
    ...typography.body,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  colorPicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  colorOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorOptionSelected: {
    borderColor: theme.text,
  },
  swipeContainer: {
    marginBottom: 12,
    position: 'relative',
  },
  deleteBackground: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 80,
    backgroundColor: theme.error,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noteCardWrapper: {
    width: '100%',
  },
  noteCard: {
    borderRadius: 16,
    padding: 20,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.cardBackground,
  },
  deleteAction: { position: 'absolute', top: 4, right: 4, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  noteTitle: {
    paddingEnd: 30,
    ...typography.h4,
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 8,
  },
  noteContent: {
    ...typography.body,
    fontSize: 13,
    lineHeight: 20,
    color: theme.textSecondary,
    marginBottom: 16,
  },
  noteFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  noteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  noteTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  noteDate: {
    ...typography.caption,
    fontSize: 11,
    color: theme.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    ...typography.h3,
    color: theme.text,
    marginTop: 20,
  },
  emptySubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
});

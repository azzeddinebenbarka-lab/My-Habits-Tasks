import React, { useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Animated, PanResponder } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getAllNotes, createNote, updateNote, deleteNote as deleteNoteDB } from '../database';
import { generateId } from '../utils';

const noteTags = ['Working', 'Blogging', 'Personal', 'Study', 'Ideas', 'Todo'];
const noteColors = ['#FF6B6B', '#4ECDC4', '#95E1D3', '#AA96DA', '#FFD93D', '#F38181'];

const SwipeableNote = ({ note, onEdit, onDelete, isSelected, t, theme }: { note: any; onEdit: () => void; onDelete: () => void; isSelected?: boolean; t: any; theme: any }) => {
  const pan = useState(new Animated.ValueXY())[0];

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 10,
    onPanResponderMove: (_, gesture) => {
      if (gesture.dx < 0) {
        pan.setValue({ x: gesture.dx, y: 0 });
      }
    },
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx < -100) {
        onDelete();
      }
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: false,
      }).start();
    },
  });

  const dynamicStyles = styles(theme);

  return (
    <View style={dynamicStyles.swipeContainer}>
      <View style={dynamicStyles.deleteBackground} />
      <Animated.View
        style={[
          dynamicStyles.noteCardWrapper,
          {
            transform: [{ translateX: pan.x }],
          },
        ]}
        {...panResponder.panHandlers}
      >
        <TouchableOpacity
          style={[
            dynamicStyles.noteCard,
            isSelected && { borderColor: theme.primary, borderWidth: 2 }
          ]}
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
              <Text style={dynamicStyles.noteTagText}>{note.tag}</Text>
            </View>
            <Text style={dynamicStyles.noteDate}>
              {new Date(note.updated_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export default function NotesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [notes, setNotes] = useState<any[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState(noteTags[0]);
  const [newColor, setNewColor] = useState(noteColors[0]);
  const [customTag, setCustomTag] = useState('');
  const [showCustomTagInput, setShowCustomTagInput] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const scrollY = useState(new Animated.Value(0))[0];
  const lastScrollY = useRef(0);

  const loadNotes = () => {
    const data = getAllNotes();
    setNotes(data);
  };

  useFocusEffect(
    useCallback(() => {
      loadNotes();
    }, [])
  );

  const addNote = () => {
    if (!newTitle.trim() && !newContent.trim()) {
      Alert.alert(t('common.error'), t('notes.enterContent'));
      return;
    }
    
    const finalTag = showCustomTagInput && customTag.trim() ? customTag.trim() : newTag;
    
    const note = {
      id: generateId('note_'),
      title: newTitle.trim() || t('notes.untitledNote'),
      content: newContent.trim(),
      tag: finalTag,
      color: newColor,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    
    try {
      createNote(note);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    loadNotes();
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setCustomTag('');
    setShowCustomTagInput(false);
    setIsAdding(false);
  };

  const startEdit = (note: any) => {
    setEditingId(note.id);
    setNewTitle(note.title);
    setNewContent(note.content);
    setNewTag(note.tag);
    setNewColor(note.color);
    setCustomTag('');
    setShowCustomTagInput(!noteTags.includes(note.tag));
    if (!noteTags.includes(note.tag)) {
      setCustomTag(note.tag);
    }
    setIsAdding(false);
  };

  const saveEdit = () => {
    if (!editingId) return;
    if (!newTitle.trim() && !newContent.trim()) {
      Alert.alert(t('common.error'), t('notes.enterContent'));
      return;
    }

    const finalTag = showCustomTagInput && customTag.trim() ? customTag.trim() : newTag;

    const updatedNote = {
      title: newTitle.trim() || t('notes.untitledNote'),
      content: newContent.trim(),
      tag: finalTag,
      color: newColor,
      updated_at: new Date().toISOString(),
    };

    try {
      updateNote(editingId, updatedNote);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    loadNotes();
    
    setEditingId(null);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setCustomTag('');
    setShowCustomTagInput(false);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setCustomTag('');
    setShowCustomTagInput(false);
    setIsAdding(false);
  };

  const deleteNoteLocal = (id: string) => {
    Alert.alert(
      'Delete Note',
      'Are you sure you want to delete this note?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => {
            deleteNoteDB(id);
            loadNotes();
          }
        },
      ]
    );
  };

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    {
      useNativeDriver: false,
      listener: (event: any) => {
        const currentScrollY = event.nativeEvent.contentOffset.y;
        
        if (currentScrollY > lastScrollY.current && currentScrollY > 50) {
          // Scrolling down
          setHeaderVisible(false);
        } else if (currentScrollY < lastScrollY.current) {
          // Scrolling up
          setHeaderVisible(true);
        }
        
        lastScrollY.current = currentScrollY;
      },
    }
  );

  const headerTranslateY = headerVisible ? 0 : -100;
  const normalizeSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const terms = normalizeSearch(search).trim().split(/\s+/).filter(Boolean);
  const visibleNotes = notes.filter(note => {
    if (selectedTagFilter && note.tag !== selectedTagFilter) return false;
    const searchableText = normalizeSearch([note.title, note.content, note.tag].join(' '));
    return terms.every(term => searchableText.includes(term));
  });

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <View>
            <Text style={dynamicStyles.welcomeText}>{t('notes.title')}</Text>
            <Text style={dynamicStyles.title}>{t('notes.myNotes')}</Text>
          </View>
          <TouchableOpacity 
            style={dynamicStyles.addButton}
            onPress={() => setIsAdding(!isAdding)}
          >
            <Ionicons name={isAdding ? "close" : "add"} size={24} color="#FFF" />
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
                {tag} ({notes.filter(n => n.tag === tag).length})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <ScrollView 
        style={dynamicStyles.content}
      >
        {(isAdding || editingId) && (
          <View style={dynamicStyles.newNoteCard}>
            <View style={dynamicStyles.formHeader}>
              <Text style={dynamicStyles.formTitle}>
                {editingId ? t('notes.editNote') : t('notes.newNote')}
              </Text>
              <TouchableOpacity onPress={cancelEdit}>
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
                  Veuillez remplir au moins le titre ou le contenu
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
                <Text style={dynamicStyles.tagOptionText}>Autre</Text>
              </TouchableOpacity>
            </View>

            {showCustomTagInput && (
              <View style={dynamicStyles.customTagContainer}>
                <View style={dynamicStyles.inputContainer}>
                  <Ionicons name="pricetag-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                  <TextInput
                    style={dynamicStyles.inputField}
                    placeholder="Nouvelle étiquette..."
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
              onPress={editingId ? saveEdit : addNote}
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
            onEdit={() => {
              setSelectedNoteId(note.id);
              startEdit(note);
            }}
            onDelete={() => deleteNoteLocal(note.id)}
            isSelected={selectedNoteId === note.id}
            t={t}
            theme={theme}
          />
        ))}

        {notes.length > 0 && visibleNotes.length === 0 && !isAdding && !editingId && (
          <View style={dynamicStyles.emptyContainer}>
            <Text style={dynamicStyles.emptyText}>{t('notes.noResults')}</Text>
          </View>
        )}

        {notes.length === 0 && !isAdding && (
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
    marginRight: 8,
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
  noteTitle: {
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

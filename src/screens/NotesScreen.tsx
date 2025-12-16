import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Animated, PanResponder } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

interface Note {
  id: string;
  title: string;
  content: string;
  date: string;
  tag: string;
  color: string;
}

const noteTags = ['Working', 'Blogging', 'Personal', 'Study', 'Ideas', 'Todo'];
const noteColors = ['#FF6B6B', '#4ECDC4', '#95E1D3', '#AA96DA', '#FFD93D', '#F38181'];

const SwipeableNote = ({ note, onEdit, onDelete, isSelected, t, theme }: { note: Note; onEdit: () => void; onDelete: () => void; isSelected?: boolean; t: any; theme: any }) => {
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
              <Text style={dynamicStyles.noteTagText}>{t(`notes.tags.${note.tag.toLowerCase()}`)}</Text>
            </View>
            <Text style={dynamicStyles.noteDate}>{note.date}</Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
};

export default function NotesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [notes, setNotes] = useState<Note[]>([
    {
      id: '1',
      title: 'Work on budget report for...',
      content: 'Working on a budget report for the next quarter involves planning and forecasting the financial performance of a company or organization. It typically involves analyzing past...',
      date: 'Today, 15:24',
      tag: 'Working',
      color: noteColors[0],
    },
    {
      id: '2',
      title: 'The Remarkable Story of...',
      content: 'Jeff Bezos is a business magnate and the founder, CEO, and president of Amazon, the world\'s largest online retailer. Born on January 12, 1964, in Albuquerque, New Mexico...',
      date: 'Today, 11:23',
      tag: 'Blogging',
      color: noteColors[1],
    },
    {
      id: '3',
      title: 'Grocery shopping after work..',
      content: 'Grocery shopping after work can be a convenient way to get your weekly or monthly shopping done. It can be helpful to make a list of items you need beforehand...',
      date: 'Today, 12:24',
      tag: 'Personal',
      color: noteColors[3],
    },
  ]);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>('2');
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newTag, setNewTag] = useState(noteTags[0]);
  const [newColor, setNewColor] = useState(noteColors[0]);
  const [headerVisible, setHeaderVisible] = useState(true);
  const scrollY = useState(new Animated.Value(0))[0];
  const lastScrollY = useRef(0);

  const addNote = () => {
    if (!newTitle.trim() && !newContent.trim()) {
      Alert.alert(t('common.error'), t('notes.enterContent'));
      return;
    }
    
    const now = new Date();
    const timeStr = `Today, ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    
    const note: Note = {
      id: Date.now().toString(),
      title: newTitle.trim() || t('notes.untitledNote'),
      content: newContent.trim(),
      date: timeStr,
      tag: newTag,
      color: newColor,
    };
    
    setNotes([note, ...notes]);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setIsAdding(false);
  };

  const startEdit = (note: Note) => {
    setEditingId(note.id);
    setNewTitle(note.title);
    setNewContent(note.content);
    setNewTag(note.tag);
    setNewColor(note.color);
    setIsAdding(false);
  };

  const saveEdit = () => {
    if (!newTitle.trim() && !newContent.trim()) {
      Alert.alert(t('common.error'), t('notes.enterContent'));
      return;
    }

    const now = new Date();
    const timeStr = `Today, ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    setNotes(notes.map(note => 
      note.id === editingId 
        ? { 
            ...note, 
            title: newTitle.trim() || t('notes.untitledNote'), 
            content: newContent.trim(),
            date: timeStr,
            tag: newTag,
            color: newColor
          }
        : note
    ));
    
    setEditingId(null);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setNewTitle('');
    setNewContent('');
    setNewTag(noteTags[0]);
    setNewColor(noteColors[0]);
    setIsAdding(false);
  };

  const deleteNote = (id: string) => {
    Alert.alert(
      'Delete Note',
      'Are you sure you want to delete this note?',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => setNotes(notes.filter(n => n.id !== id))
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

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <Text style={dynamicStyles.title}>{t('notes.myNotes').toUpperCase()}</Text>
        <TouchableOpacity 
          style={dynamicStyles.addButton}
          onPress={() => setIsAdding(!isAdding)}
        >
          <Ionicons name={isAdding ? "close" : "add"} size={24} color={theme.text} />
        </TouchableOpacity>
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
            <TextInput
              style={dynamicStyles.input}
              placeholder={t('notes.noteTitle')}
              placeholderTextColor={theme.textSecondary}
              value={newTitle}
              onChangeText={setNewTitle}
            />
            <TextInput
              style={[dynamicStyles.input, dynamicStyles.textArea]}
              placeholder={t('notes.noteContent')}
              placeholderTextColor={theme.textSecondary}
              value={newContent}
              onChangeText={setNewContent}
              multiline
              numberOfLines={4}
            />
            
            <Text style={dynamicStyles.sectionLabel}>{t('notes.selectTag')}</Text>
            <View style={dynamicStyles.tagSelector}>
              {noteTags.map((tag, index) => (
                <TouchableOpacity
                  key={tag}
                  style={[
                    dynamicStyles.tagOption,
                    { backgroundColor: noteColors[index] },
                    newTag === tag && dynamicStyles.tagOptionSelected
                  ]}
                  onPress={() => {
                    setNewTag(tag);
                    setNewColor(noteColors[index]);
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
            </View>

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

        {notes.map((note) => (
          <SwipeableNote
            key={note.id}
            note={note}
            onEdit={() => {
              setSelectedNoteId(note.id);
              startEdit(note);
            }}
            onDelete={() => deleteNote(note.id)}
            isSelected={selectedNoteId === note.id}
            t={t}
            theme={theme}
          />
        ))}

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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 16,
    backgroundColor: theme.background,
  },
  title: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: theme.textSecondary,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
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

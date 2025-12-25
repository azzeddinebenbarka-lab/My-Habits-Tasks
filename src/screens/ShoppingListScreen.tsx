import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { RootStackParamList } from '../navigation/types';
import * as ShoppingDB from '../services/shoppingDatabase';
import { importList } from '../services/exportService';

interface ShoppingList {
  id: string;
  name: string;
  itemsCount: number;
  completedCount: number;
  color: string;
}

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const LIST_COLORS = ['#E53935', '#D81B60', '#8E24AA', '#5E35B1', '#3949AB', '#1E88E5', '#00ACC1', '#00897B'];

export default function ShoppingListScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const [lists, setLists] = useState<ShoppingDB.ShoppingList[]>([]);
  const [templates, setTemplates] = useState<ShoppingDB.ShoppingTemplate[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [loading, setLoading] = useState(true);

  // Load lists on mount and when screen focuses
  useFocusEffect(
    React.useCallback(() => {
      loadLists();
    }, [])
  );

  const loadLists = async () => {
    try {
      const loadedLists = await ShoppingDB.getAllLists();
      const loadedTemplates = await ShoppingDB.getAllTemplates();
      setLists(loadedLists);
      setTemplates(loadedTemplates);
    } catch (error) {
      console.error('Error loading lists:', error);
    } finally {
      setLoading(false);
    }
  };

  const addList = async () => {
    if (!newListName.trim()) {
      Alert.alert(t('common.error'), t('shopping.enterListName'));
      return;
    }

    try {
      await ShoppingDB.insertList({
        name: newListName.trim(),
        itemsCount: 0,
        completedCount: 0,
        color: LIST_COLORS[lists.length % LIST_COLORS.length],
        totalPrice: 0,
      });
      
      setNewListName('');
      setIsAdding(false);
      await loadLists();
    } catch (error) {
      console.error('Error adding list:', error);
      Alert.alert(t('common.error'), 'Failed to add list');
    }
  };

  const deleteList = (id: string) => {
    Alert.alert(
      t('shopping.deleteList'),
      t('shopping.deleteListMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.deleteList(id);
              await loadLists();
            } catch (error) {
              console.error('Error deleting list:', error);
              Alert.alert(t('common.error'), 'Failed to delete list');
            }
          },
        },
      ]
    );
  };

  const openListDetails = (listId: string) => {
    navigation.navigate('ShoppingListDetails', { listId });
  };

  const createFromTemplate = async (templateId: string) => {
    try {
      const newList = await ShoppingDB.createListFromTemplate(templateId);
      setShowTemplates(false);
      await loadLists();
      navigation.navigate('ShoppingListDetails', { listId: newList.id });
    } catch (error) {
      console.error('Error creating list from template:', error);
      Alert.alert(t('common.error'), 'Failed to create list from template');
    }
  };

  const handleImportList = async () => {
    try {
      const success = await importList();
      if (success) {
        Alert.alert(t('common.success'), t('shopping.importSuccess'));
        await loadLists();
      } else {
        Alert.alert(t('common.error'), t('shopping.importCancelled'));
      }
    } catch (error) {
      console.error('Error importing list:', error);
      Alert.alert(t('common.error'), t('shopping.importError'));
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <View>
            <Text style={dynamicStyles.welcomeText}>{t('shopping.title')}</Text>
            <Text style={dynamicStyles.title}>{t('shopping.myLists')}</Text>
          </View>
          <View style={dynamicStyles.headerButtons}>
            <TouchableOpacity 
              style={dynamicStyles.iconButton}
              onPress={handleImportList}
            >
              <Ionicons name="cloud-download-outline" size={20} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity 
              style={dynamicStyles.iconButton}
              onPress={() => setShowTemplates(!showTemplates)}
            >
              <Ionicons name="document-text-outline" size={20} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity 
              style={dynamicStyles.addButton}
              onPress={() => setIsAdding(!isAdding)}
            >
              <Ionicons name={isAdding ? "close" : "add"} size={24} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {showTemplates && (
          <View style={dynamicStyles.templatesSection}>
            <Text style={dynamicStyles.sectionTitle}>📋 {t('shopping.templates')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={dynamicStyles.templatesScroll}>
              {templates.map((template) => (
                <TouchableOpacity
                  key={template.id}
                  style={[dynamicStyles.templateCard, { borderColor: template.color }]}
                  onPress={() => createFromTemplate(template.id)}
                >
                  <Text style={dynamicStyles.templateIcon}>{template.icon}</Text>
                  <Text style={dynamicStyles.templateName}>{template.name}</Text>
                  <Text style={dynamicStyles.templateCount}>{template.itemsCount} articles</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {isAdding && (
          <View style={dynamicStyles.newListCard}>
            <TextInput
              style={dynamicStyles.newListInput}
              placeholder={t('shopping.listNamePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={newListName}
              onChangeText={setNewListName}
              autoFocus
            />
            <TouchableOpacity style={dynamicStyles.saveButton} onPress={addList}>
              <Text style={dynamicStyles.saveButtonText}>{t('common.add')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {lists.map((list) => (
          <TouchableOpacity
            key={list.id}
            style={dynamicStyles.listCard}
            onPress={() => openListDetails(list.id)}
            onLongPress={() => deleteList(list.id)}
          >
            <View style={[dynamicStyles.listColorBar, { backgroundColor: list.color }]} />
            <View style={dynamicStyles.listContent}>
              <View style={dynamicStyles.listHeader}>
                <Text style={dynamicStyles.listName}>{list.name}</Text>
                <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
              </View>
              <View style={dynamicStyles.listStats}>
                <View style={dynamicStyles.statItem}>
                  <Ionicons name="cart-outline" size={16} color={theme.textSecondary} />
                  <Text style={dynamicStyles.statText}>
                    {list.completedCount}/{list.itemsCount} {t('shopping.items')}
                  </Text>
                </View>
                {list.itemsCount > 0 && (
                  <View style={dynamicStyles.progressBar}>
                    <View 
                      style={[
                        dynamicStyles.progressFill, 
                        { 
                          width: `${(list.completedCount / list.itemsCount) * 100}%`,
                          backgroundColor: list.color 
                        }
                      ]} 
                    />
                  </View>
                )}
              </View>
            </View>
          </TouchableOpacity>
        ))}

        {lists.length === 0 && !isAdding && (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="list-outline" size={64} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('shopping.noLists')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('shopping.createFirstList')}</Text>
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
  headerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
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
  },
  templatesSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 12,
  },
  templatesScroll: {
    marginBottom: 8,
  },
  templateCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 16,
    marginRight: 12,
    width: 140,
    alignItems: 'center',
    borderWidth: 2,
  },
  templateIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  templateName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  templateCount: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  newListCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  newListInput: {
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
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
  listCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  listColorBar: {
    width: 6,
  },
  listContent: {
    flex: 1,
    padding: 20,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  listHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deleteButton: {
    padding: 4,
  },
  listName: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.text,
    flex: 1,
  },
  listStats: {
    gap: 8,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statText: {
    fontSize: 14,
    color: theme.textSecondary,
  },
  progressBar: {
    height: 6,
    backgroundColor: theme.border,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyText: {
    ...typography.h3,
    color: theme.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    ...typography.body,
    color: theme.textSecondary,
  },
});

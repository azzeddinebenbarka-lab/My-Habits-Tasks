import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import * as ShoppingDB from '../services/shoppingDatabase';
import { shoppingCategoryLabel } from '../i18n/defaultLabels';

const EMOJI_OPTIONS = ['🥬', '🍖', '🥛', '🍞', '🥫', '❄️', '🥤', '🧴', '🧹', '📦', '🍎', '🥕', '🧀', '🥚', '🍗', '🍅', '🌽', '🥔', '🍌', '🥐'];
const COLOR_OPTIONS = ['#10B981', '#EF4444', '#3B82F6', '#F59E0B', '#8B5CF6', '#06B6D4', '#EC4899', '#14B8A6', '#6B7280', '#64748B'];

export default function CategoriesScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const navigation = useNavigation();
  const [categories, setCategories] = useState<ShoppingDB.ShoppingCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCategory, setEditingCategory] = useState<ShoppingDB.ShoppingCategory | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('📦');
  const [selectedColor, setSelectedColor] = useState('#64748B');

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const loadedCategories = await ShoppingDB.getAllCategories();
      setCategories(loadedCategories);
    } catch (error) {
      console.error('Error loading categories:', error);
    } finally {
      setLoading(false);
    }
  };

  const startAddCategory = () => {
    setCategoryName('');
    setSelectedIcon('📦');
    setSelectedColor('#64748B');
    setEditingCategory(null);
    setShowAddModal(true);
  };

  const startEditCategory = (category: ShoppingDB.ShoppingCategory) => {
    setCategoryName(category.name);
    setSelectedIcon(category.icon);
    setSelectedColor(category.color);
    setEditingCategory(category);
    setShowAddModal(true);
  };

  const savingCategory = useRef(false);

  const saveCategory = async () => {
    if (savingCategory.current) return;
    if (!categoryName.trim()) {
      Alert.alert(t('common.error'), t('shopping.categoryNameRequired'));
      return;
    }

    savingCategory.current = true;
    try {
      if (editingCategory) {
        await ShoppingDB.updateCategory(editingCategory.id, {
          name: categoryName.trim(),
          icon: selectedIcon,
          color: selectedColor,
        });
      } else {
        await ShoppingDB.insertCategory({
          name: categoryName.trim(),
          icon: selectedIcon,
          color: selectedColor,
          order: categories.length,
        });
      }
      
      setShowAddModal(false);
      await loadCategories();
    } catch (error) {
      console.error('Error saving category:', error);
      Alert.alert(t('common.error'), t('shopping.categorySaveError'));
    } finally {
      savingCategory.current = false;
    }
  };

  const deleteCategory = (category: ShoppingDB.ShoppingCategory) => {
    Alert.alert(
      t('shopping.deleteCategory'),
      t('shopping.deleteCategoryMessage', { name: shoppingCategoryLabel(category) }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.deleteCategory(category.id);
              await loadCategories();
            } catch (error) {
              console.error('Error deleting category:', error);
              Alert.alert(t('common.error'), t('shopping.categoryDeleteError'));
            }
          },
        },
      ]
    );
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <DrawerMenuButton />
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={dynamicStyles.title}>{t('shopping.categories')}</Text>
        <TouchableOpacity style={dynamicStyles.addButton} onPress={startAddCategory}>
          <Ionicons name="add" size={24} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {categories.map((category) => (
          <View key={category.id} style={dynamicStyles.categoryCard}>
            <View style={dynamicStyles.categoryInfo}>
              <View style={[dynamicStyles.categoryIconContainer, { backgroundColor: category.color + '20' }]}>
                <Text style={dynamicStyles.categoryIcon}>{category.icon}</Text>
              </View>
              <Text style={dynamicStyles.categoryName}>{shoppingCategoryLabel(category)}</Text>
            </View>
            <View style={dynamicStyles.categoryActions}>
              <TouchableOpacity
                style={dynamicStyles.actionButton}
                onPress={() => startEditCategory(category)}
              >
                <Ionicons name="pencil" size={20} color={theme.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={dynamicStyles.actionButton}
                onPress={() => deleteCategory(category)}
              >
                <Ionicons name="trash-outline" size={20} color={theme.error} />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Add/Edit Modal */}
      <LocalizedModal
        visible={showAddModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowAddModal(false)}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <Text style={dynamicStyles.modalTitle}>
              {editingCategory ? t('shopping.editCategory') : t('shopping.newCategory')}
            </Text>

            <Text style={dynamicStyles.label}>{t('shopping.name')}</Text>
            <TextInput
              style={dynamicStyles.input}
              value={categoryName}
              onChangeText={setCategoryName}
              placeholder={t('shopping.categoryExample')}
              placeholderTextColor={theme.textSecondary}
              autoFocus
            />

            <Text style={dynamicStyles.label}>{t('shopping.icon')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={dynamicStyles.emojiScroll}>
              {EMOJI_OPTIONS.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  style={[
                    dynamicStyles.emojiButton,
                    selectedIcon === emoji && dynamicStyles.emojiButtonSelected,
                  ]}
                  onPress={() => setSelectedIcon(emoji)}
                >
                  <Text style={dynamicStyles.emoji}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={dynamicStyles.label}>{t('shopping.color')}</Text>
            <View style={dynamicStyles.colorGrid}>
              {COLOR_OPTIONS.map((color) => (
                <TouchableOpacity
                  key={color}
                  style={[
                    dynamicStyles.colorButton,
                    { backgroundColor: color },
                    selectedColor === color && dynamicStyles.colorButtonSelected,
                  ]}
                  onPress={() => setSelectedColor(color)}
                >
                  {selectedColor === color && (
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={dynamicStyles.cancelButtonText}>{t('shopping.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={saveCategory}
              >
                <Text style={dynamicStyles.saveButtonText}>
                  {editingCategory ? t('shopping.modify') : t('shopping.add')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>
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
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: theme.text,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  categoryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  categoryIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  categoryIcon: {
    fontSize: 24,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    flex: 1,
  },
  categoryActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: theme.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 24,
    textAlign: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
    marginTop: 16,
  },
  input: {
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  emojiScroll: {
    marginBottom: 8,
  },
  emojiButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 8,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  emojiButtonSelected: {
    borderColor: theme.primary,
    backgroundColor: theme.primary + '20',
  },
  emoji: {
    fontSize: 28,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  colorButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'transparent',
  },
  colorButtonSelected: {
    borderColor: theme.text,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: theme.cardBackground,
  },
  cancelButtonText: {
    color: theme.text,
    fontSize: 16,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: theme.primary,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
});

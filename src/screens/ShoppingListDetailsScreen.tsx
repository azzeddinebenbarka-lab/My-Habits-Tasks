import { lavenderAction, lavenderCard, lavenderTheme } from '../theme/lavender';
import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Animated, Keyboard, PanResponder } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRoute, useNavigation, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { RootStackParamList } from '../navigation/types';
import * as ShoppingDB from '../services/shoppingDatabase';
import { exportList } from '../services/exportService';

// Use a local type that matches UI needs (boolean checked)
type ShoppingItemUI = {
  id: string;
  listId: string;
  text: string;
  checked: boolean;
  order: number;
  createdAt: string;
};

type RouteProps = RouteProp<RootStackParamList, 'ShoppingListDetails'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'ShoppingListDetails'>;
const ITEM_PITCH = 60;

const DraggableItem = ({ 
  item, 
  index,
  isDragged,
  onToggle, 
  onEdit, 
  onDelete, 
  onMove,
  onDragStart,
  onDragMove,
  onDragEnd,
  theme
}: { 
  item: ShoppingItemUI; 
  index: number;
  isDragged: boolean;
  onToggle: () => void; 
  onEdit: () => void; 
  onDelete: () => void;
  onMove: (fromIndex: number, toIndex: number) => void;
  onDragStart: () => void;
  onDragMove: (offsetY: number) => void;
  onDragEnd: () => void;
  theme: any;
}) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  const isDragging = useRef(false);
  const currentIndex = useRef(index);
  const drag = useRef({ index, onDragStart, onDragMove, onDragEnd, onMove });
  drag.current = { index, onDragStart, onDragMove, onDragEnd, onMove };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        return Math.abs(gestureState.dy) > 10;
      },
      onPanResponderGrant: () => {
        isDragging.current = true;
        currentIndex.current = drag.current.index;
        drag.current.onDragStart();
        
        // Animation de début de drag
        Animated.parallel([
          Animated.spring(scale, {
            toValue: 1.05,
            useNativeDriver: true,
            friction: 8,
          }),
          Animated.spring(opacity, {
            toValue: 0.9,
            useNativeDriver: true,
          }),
        ]).start();
      },
      onPanResponderMove: (_, gestureState) => {
        translateY.setValue(gestureState.dy);
        drag.current.onDragMove(gestureState.dy);
      },
      onPanResponderRelease: (_, gestureState) => {
        isDragging.current = false;
        
        const displacement = Math.round(gestureState.dy / ITEM_PITCH);
        const newIndex = Math.max(0, currentIndex.current + displacement);
        
        if (displacement !== 0) {
          drag.current.onMove(currentIndex.current, newIndex);
        }
        
        drag.current.onDragEnd();
        
        // Animation de fin de drag
        Animated.parallel([
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
            friction: 8,
          }),
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: true,
            friction: 8,
          }),
          Animated.spring(opacity, {
            toValue: 1,
            useNativeDriver: true,
          }),
        ]).start();
      },
      onPanResponderTerminate: () => {
        isDragging.current = false;
        translateY.setValue(0);
        scale.setValue(1);
        opacity.setValue(1);
        drag.current.onDragEnd();
      },
    })
  ).current;

  const dynamicStyles = styles(theme);

  return (
    <Animated.View
      style={[
        dynamicStyles.itemContainer,
        isDragged && dynamicStyles.itemContainerDragging,
        {
          transform: [{ translateY }, { scale }],
          opacity,
          zIndex: isDragging.current ? 1000 : 1,
          elevation: isDragging.current ? 8 : 0,
        },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity 
        style={dynamicStyles.checkbox}
        accessibilityRole="checkbox"
        accessibilityLabel={item.text}
        accessibilityState={{ checked: item.checked }}
        onPress={onToggle}
      >
        <View style={[
          dynamicStyles.checkboxBox,
          item.checked && dynamicStyles.checkboxChecked
        ]}>
          {item.checked && (
            <Ionicons name="checkmark" size={16} color="#FFFFFF" />
          )}
        </View>
      </TouchableOpacity>
      
      <TouchableOpacity 
        style={dynamicStyles.itemTextContainer}
        onPress={onEdit}
      >
        <Text numberOfLines={2} style={[
          dynamicStyles.itemText,
          item.checked && dynamicStyles.itemTextChecked
        ]}>
          {item.text}
        </Text>
      </TouchableOpacity>

      <View style={dynamicStyles.itemActions}>
        <View style={dynamicStyles.dragHandle}>
          <Ionicons name="reorder-two" size={23} color={theme.textSecondary} />
        </View>
        
        <TouchableOpacity 
          style={dynamicStyles.deleteButton}
          onPress={onDelete}
        >
          <Ionicons name="trash-outline" size={18} color={theme.error} />
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

export default function ShoppingListDetailsScreen() {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme: appTheme, isDark } = useTheme();
  const theme = lavenderTheme(appTheme, isDark);
  const { listId } = route.params;

  const [listName, setListName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [tempListName, setTempListName] = useState('');
  const [items, setItems] = useState<ShoppingItemUI[]>([]);
  const [categories, setCategories] = useState<ShoppingDB.ShoppingCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSaveAsTemplateModal, setShowSaveAsTemplateModal] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateIcon, setTemplateIcon] = useState('📋');
  const [templateColor, setTemplateColor] = useState('#3B82F6');

  // Load data on mount and when screen focuses
  useFocusEffect(
    React.useCallback(() => {
      loadData();
    }, [listId])
  );

  const loadData = async () => {
    try {
      const currentList = await ShoppingDB.getListById(listId);
      if (currentList) {
        setListName(currentList.name);
      }
      
      // Load categories
      const loadedCategories = await ShoppingDB.getAllCategories();
      setCategories(loadedCategories);
      
      const loadedItems = await ShoppingDB.getItemsByListId(listId);
      // Convert SQLite boolean (0/1) to JS boolean
      const itemsWithBooleans = loadedItems.map(item => ({
        ...item,
        checked: item.checked === 1
      }));
      
      // Trier les articles : non cochés en haut, cochés en bas
      const sortedItems = itemsWithBooleans.sort((a, b) => {
        if (a.checked === b.checked) {
          return a.order - b.order; // Garder l'ordre original pour les items du même type
        }
        return a.checked ? 1 : -1; // Non cochés (false) en premier, cochés (true) en dernier
      });
      
      setItems(sortedItems as any);
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
    }
  };
  const [inputText, setInputText] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItemUI | null>(null);
  const [editItemText, setEditItemText] = useState('');
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [suggestedItems, setSuggestedItems] = useState<ShoppingDB.ItemSuggestion[]>([]);
  const [searchResults, setSearchResults] = useState<ShoppingDB.ItemSuggestion[]>([]);

  // Load smart suggestions
  useEffect(() => {
    loadSuggestions();
  }, []);

  const loadSuggestions = async () => {
    try {
      const suggestions = await ShoppingDB.getFrequentItems(12);
      setSuggestedItems(suggestions);
    } catch (error) {
      console.error('Error loading suggestions:', error);
    }
  };

  // Search history when user types
  useEffect(() => {
    const searchHistory = async () => {
      if (inputText.trim().length > 1) {
        try {
          const results = await ShoppingDB.searchHistory(inputText.trim(), 5);
          setSearchResults(results);
        } catch (error) {
          console.error('Error searching history:', error);
        }
      } else {
        setSearchResults([]);
      }
    };
    
    const timer = setTimeout(searchHistory, 300);
    return () => clearTimeout(timer);
  }, [inputText]);

  const updatingItems = useRef(new Set<string>());
  const toggleItem = async (id: string) => {
    const item = items.find(i => i.id === id);
    if (item && !updatingItems.current.has(id)) {
      updatingItems.current.add(id);
      try {
        await ShoppingDB.updateItem(id, { checked: item.checked ? 0 : 1 });
        await loadData();
        if (!item.checked) await loadSuggestions();
      } catch (error) {
        console.error('Error toggling item:', error);
        Alert.alert(t('common.error'), t('forms.saveFailed'));
      } finally {
        updatingItems.current.delete(id);
      }
    }
  };

  const savingShoppingForm = useRef(false);

  const addItem = async (text?: string) => {
    if (savingShoppingForm.current) return;
    const itemText = (text ?? inputText).trim();
    if (!itemText) {
      Alert.alert(t('common.error'), t('forms.itemNameRequired'));
      return;
    }

    savingShoppingForm.current = true;
    try {
      await ShoppingDB.insertItem({
        listId,
        text: itemText.trim(),
        checked: 0,
        categoryId: selectedCategoryId || undefined,
        quantity: 1,
      });
      
      setInputText('');
      setShowAddModal(false);
      setSelectedCategoryId(null);
      setSearchResults([]);
      Keyboard.dismiss();
      await loadData();
    } catch (error) {
      console.error('Error adding item:', error);
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    } finally {
      savingShoppingForm.current = false;
    }
  };

  const addSuggestedItem = (suggestion: string) => {
    addItem(suggestion);
  };

  const deleteItem = (id: string) => {
    Alert.alert(
      t('shopping.deleteItem'),
      t('shopping.deleteItemMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { 
          text: t('common.delete'), 
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.deleteItem(id);
              await loadData();
            } catch (error) {
              console.error('Error deleting item:', error);
            }
          }
        },
      ]
    );
  };

  const clearCompleted = () => {
    const completedCount = items.filter(item => item.checked).length;
    if (completedCount === 0) return;

    Alert.alert(
      t('shopping.clearCompleted'),
      `${completedCount} ${t('shopping.items')}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        { 
          text: t('common.delete'), 
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.clearCompletedItems(listId);
              await loadData();
            } catch (error) {
              console.error('Error clearing completed items:', error);
            }
          }
        },
      ]
    );
  };

  const startEditingName = () => {
    setTempListName(listName);
    setEditingName(true);
  };

  const saveListName = async () => {
    if (savingShoppingForm.current) return;
    const name = tempListName.trim();
    if (!name) {
      Alert.alert(t('common.error'), t('shopping.enterListName'));
      return;
    }

    savingShoppingForm.current = true;
    try {
      await ShoppingDB.updateList(listId, { name });
      setListName(name);
      setEditingName(false);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    } finally {
      savingShoppingForm.current = false;
    }
  };

  const cancelEditingName = () => {
    setTempListName('');
    setEditingName(false);
  };

  const startSaveAsTemplate = () => {
    setTemplateName(listName);
    setShowSaveAsTemplateModal(true);
  };

  const saveAsTemplate = async () => {
    if (savingShoppingForm.current) return;
    if (!templateName.trim()) {
      Alert.alert(t('common.error'), t('shopping.templateNameRequired'));
      return;
    }

    savingShoppingForm.current = true;
    try {
      await ShoppingDB.saveListAsTemplate(listId, templateName.trim(), templateIcon, templateColor);
      setShowSaveAsTemplateModal(false);
      Alert.alert(t('common.success'), t('shopping.templateSaved'));
    } catch (error) {
      console.error('Error saving template:', error);
      Alert.alert(t('common.error'), t('shopping.templateSaveError'));
    } finally {
      savingShoppingForm.current = false;
    }
  };

  const handleShareList = async () => {
    try {
      const success = await exportList(listId);
      if (!success) {
        Alert.alert(t('common.error'), t('shopping.shareError'));
      }
    } catch (error) {
      console.error('Error sharing list:', error);
      Alert.alert(t('common.error'), t('shopping.shareErrorGeneric'));
    }
  };

  const startEditingItem = (item: ShoppingItemUI) => {
    setEditingItem(item);
    setEditItemText(item.text);
  };

  const saveEditItem = async () => {
    if (!editingItem || savingShoppingForm.current) return;
    const text = editItemText.trim();
    if (!text) {
      Alert.alert(t('common.error'), t('forms.itemNameRequired'));
      return;
    }

    savingShoppingForm.current = true;
    try {
      await ShoppingDB.updateItem(editingItem.id, { text });
      setEditingItem(null);
      setEditItemText('');
      await loadData();
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    } finally {
      savingShoppingForm.current = false;
    }
  };

  const cancelEditItem = () => {
    setEditingItem(null);
    setEditItemText('');
  };

  const moveItem = async (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= items.length) return;
    const newItems = [...items];
    const [movedItem] = newItems.splice(fromIndex, 1);
    newItems.splice(toIndex, 0, movedItem);
    
    try {
      await ShoppingDB.reorderItems(listId, newItems.map(item => item.id));
      setItems(newItems);
    } catch (error) {
      console.error('Error reordering items:', error);
    }
    setDraggedIndex(null);
    setDropIndex(null);
  };

  const updateDropIndicator = (dragIndex: number, offsetY: number) => {
    const displacement = Math.round(offsetY / ITEM_PITCH);
    const newDropIndex = Math.max(0, Math.min(items.length - 1, dragIndex + displacement));
    setDropIndex(newDropIndex);
  };

  const dynamicStyles = styles(theme);
  const checkedCount = items.filter(item => item.checked).length;
  const percentage = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0;
  const locale = t('common.locale');

  return (
    <SafeAreaView style={dynamicStyles.container} edges={['bottom']}>
      <View style={dynamicStyles.header}>
        <DrawerMenuButton />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()}>
          <DirectionalIcon name="arrow-back" size={23} color={theme.text} />
        </TouchableOpacity>
        <TouchableOpacity onPress={startEditingName} style={dynamicStyles.titleContainer}>
          <Text numberOfLines={2} style={dynamicStyles.title}>{listName}</Text>
          <Ionicons name="pencil" size={16} color={theme.primary} style={dynamicStyles.editIcon} />
        </TouchableOpacity>
        <View style={dynamicStyles.headerActions}>
          <TouchableOpacity 
            accessibilityRole="button" accessibilityLabel={t('shopping.share')}
            style={dynamicStyles.headerButton}
            onPress={handleShareList}
          >
            <Ionicons name="share-outline" size={20} color={theme.primary} />
          </TouchableOpacity>
          <TouchableOpacity 
            accessibilityRole="button" accessibilityLabel={t('shopping.clearCompleted')}
            style={dynamicStyles.headerButton}
            onPress={clearCompleted}
          >
            <Ionicons name="trash-outline" size={20} color={theme.danger} />
          </TouchableOpacity>
          <TouchableOpacity 
            accessibilityRole="button" accessibilityLabel={t('shopping.saveAsTemplate')}
            style={dynamicStyles.headerButton}
            onPress={startSaveAsTemplate}
          >
            <Ionicons name="bookmark-outline" size={20} color={theme.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {items.map((item, index) => (
          <React.Fragment key={item.id}>
            {dropIndex === index && draggedIndex !== null && draggedIndex !== index && (
              <View style={dynamicStyles.dropIndicator}>
                <View style={dynamicStyles.dropLine} />
                <Ionicons name="chevron-down" size={20} color={theme.primary} />
              </View>
            )}
            <DraggableItem
              item={item}
              index={index}
              isDragged={draggedIndex === index}
              onToggle={() => toggleItem(item.id)}
              onEdit={() => startEditingItem(item)}
              onDelete={() => deleteItem(item.id)}
              onMove={moveItem}
              onDragStart={() => setDraggedIndex(index)}
              onDragMove={(offsetY) => updateDropIndicator(index, offsetY)}
              onDragEnd={() => {
                setDraggedIndex(null);
                setDropIndex(null);
              }}
              theme={theme}
            />
            {dropIndex === items.length - 1 && draggedIndex !== null && draggedIndex !== items.length - 1 && index === items.length - 1 && (
              <View style={dynamicStyles.dropIndicator}>
                <View style={dynamicStyles.dropLine} />
                <Ionicons name="chevron-down" size={20} color={theme.primary} />
              </View>
            )}
          </React.Fragment>
        ))}

        {items.length === 0 && (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="cart-outline" size={64} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('shopping.empty')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('shopping.addFirstItem')}</Text>
          </View>
        )}
      </ScrollView>

      <View style={dynamicStyles.shoppingProgress}>
        <View style={dynamicStyles.progressContent}>
          <View style={dynamicStyles.progressLabels}>
            <Text style={dynamicStyles.progressTitle}>{t('shopping.checkedProgress')}</Text>
            <Text style={dynamicStyles.progressTitle}>{checkedCount.toLocaleString(locale)} / {items.length.toLocaleString(locale)}</Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityLabel={t('shopping.checkedProgress')}
            accessibilityValue={{ min: 0, max: 100, now: percentage }} style={dynamicStyles.progressLabels}>
            <View style={dynamicStyles.progressTrack}>
              <View style={[dynamicStyles.progressFill, { width: `${percentage}%` }]} />
            </View>
            <Text style={dynamicStyles.progressTitle}>{(percentage / 100).toLocaleString(locale, { style: 'percent' })}</Text>
          </View>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('shopping.addItem')}
          style={dynamicStyles.addProgressButton} onPress={() => setShowAddModal(true)}>
          <Ionicons name="add" size={26} color="#FFF" />
        </TouchableOpacity>
      </View>

      {/* Add Item Modal */}
      <LocalizedModal
        visible={showAddModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => {
          setShowAddModal(false);
          setSearchResults([]);
          setInputText('');
        }}
      >
        <TouchableOpacity 
          style={dynamicStyles.modalOverlay}
          activeOpacity={1}
          onPress={() => {
            setShowAddModal(false);
            setSearchResults([]);
            setInputText('');
          }}
        >
          <View style={dynamicStyles.modalContent} onStartShouldSetResponder={() => true}>
            <View style={dynamicStyles.modalHandle} />
            
            <Text style={dynamicStyles.modalTitle}>{t('shopping.addItem')}</Text>
            
            <View style={dynamicStyles.inputWrapper}>
              <Ionicons name="cart-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
              <TextInput
                style={dynamicStyles.modalInput}
                placeholder={t('shopping.inputPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                value={inputText}
                onChangeText={setInputText}
                onSubmitEditing={() => addItem()}
                returnKeyType="done"
                autoFocus
              />
              {inputText.length > 0 && (
                <TouchableOpacity onPress={() => setInputText('')}>
                  <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            {/* Search Results */}
            {searchResults.length > 0 && (
              <View style={dynamicStyles.searchResults}>
                <Text style={dynamicStyles.searchResultsTitle}>💡 {t('shopping.historySuggestions')}</Text>
                {searchResults.map((result, index) => (
                  <TouchableOpacity
                    key={index}
                    style={dynamicStyles.searchResultItem}
                    onPress={() => {
                      setInputText(result.text);
                      setSearchResults([]);
                    }}
                  >
                    <Text style={dynamicStyles.searchResultText}>{result.text}</Text>
                    {result.avgPrice && (
                      <Text style={dynamicStyles.searchResultPrice}>{result.avgPrice.toFixed(2)}€</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TouchableOpacity 
              style={[dynamicStyles.addModalButton, !inputText.trim() && dynamicStyles.addModalButtonDisabled]}
              onPress={() => addItem()}
              disabled={!inputText.trim()}
            >
              <Text style={dynamicStyles.addModalButtonText}>{t('common.add')}</Text>
            </TouchableOpacity>

            {/* Category Selector */}
            <View style={dynamicStyles.categorySection}>
              <View style={dynamicStyles.categorySectionHeader}>
                <Text style={dynamicStyles.categoryLabel}>{t('shopping.categoryOptional')}</Text>
                <TouchableOpacity
                  style={dynamicStyles.manageCategoriesButton}
                  onPress={() => {
                    setShowAddModal(false);
                    navigation.navigate('Categories' as never);
                  }}
                >
                  <Ionicons name="settings-outline" size={18} color={theme.primary} />
                  <Text style={dynamicStyles.manageCategoriesText}>{t('shopping.manage')}</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={dynamicStyles.categoriesScroll}>
                <TouchableOpacity
                  style={[dynamicStyles.categoryChip, !selectedCategoryId && dynamicStyles.categoryChipSelected]}
                  onPress={() => setSelectedCategoryId(null)}
                >
                  <Text style={dynamicStyles.categoryChipText}>📦</Text>
                </TouchableOpacity>
                {categories.map((category) => (
                  <TouchableOpacity
                    key={category.id}
                    style={[
                      dynamicStyles.categoryChip,
                      selectedCategoryId === category.id && dynamicStyles.categoryChipSelected,
                      selectedCategoryId === category.id && { backgroundColor: category.color + '30', borderColor: category.color, borderWidth: 2 }
                    ]}
                    onPress={() => setSelectedCategoryId(category.id)}
                  >
                    <Text style={dynamicStyles.categoryChipText}>{category.icon}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={dynamicStyles.divider}>
              <View style={dynamicStyles.dividerLine} />
              <Text style={dynamicStyles.dividerText}>{t('shopping.orChoose')}</Text>
              <View style={dynamicStyles.dividerLine} />
            </View>

            <Text style={dynamicStyles.suggestionsTitle}>
              {suggestedItems.length > 0 ? t('shopping.frequentItems') : t('shopping.suggestions')}
            </Text>
            <ScrollView 
              style={dynamicStyles.suggestionsContainer}
              showsVerticalScrollIndicator={false}
            >
              <View style={dynamicStyles.suggestionsGrid}>
                {suggestedItems.length > 0 ? (
                  suggestedItems.map((item, index) => (
                    <TouchableOpacity
                      key={index}
                      style={dynamicStyles.suggestionChip}
                      onPress={() => addSuggestedItem(item.text)}
                    >
                      <Text style={dynamicStyles.suggestionText}>
                        {item.text}
                        {item.avgPrice && (
                          <Text style={dynamicStyles.suggestionPrice}> • {item.avgPrice.toFixed(2)}€</Text>
                        )}
                      </Text>
                      {item.frequency > 1 && (
                        <Text style={dynamicStyles.suggestionFrequency}>×{item.frequency}</Text>
                      )}
                    </TouchableOpacity>
                  ))
                ) : (
                  <Text style={dynamicStyles.noSuggestionsText}>
                    {t('shopping.suggestionsHint')}
                  </Text>
                )}
              </View>
            </ScrollView>
          </View>
        </TouchableOpacity>
      </LocalizedModal>

      {/* Edit List Name Modal */}
      <LocalizedModal
        visible={editingName}
        animationType="fade"
        transparent={true}
        onRequestClose={cancelEditingName}
      >
        <View style={dynamicStyles.editNameOverlay}>
          <View style={dynamicStyles.editNameModal}>
            <Text style={dynamicStyles.editNameTitle}>{t('shopping.editListName')}</Text>
            
            <View style={dynamicStyles.inputWrapper}>
              <Ionicons name="list-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
              <TextInput
                style={dynamicStyles.modalInput}
                value={tempListName}
                onChangeText={setTempListName}
                placeholder={t('shopping.listNamePlaceholder')}
                placeholderTextColor={theme.textSecondary}
                autoFocus
                selectTextOnFocus
              />
            </View>

            <View style={dynamicStyles.editNameButtons}>
              <TouchableOpacity 
                style={[dynamicStyles.editNameButton, dynamicStyles.cancelButton]}
                onPress={cancelEditingName}
              >
                <Text style={dynamicStyles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[dynamicStyles.editNameButton, dynamicStyles.saveButton]}
                onPress={saveListName}
              >
                <Text style={dynamicStyles.saveButtonText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>

      {/* Edit Item Modal */}
      <LocalizedModal
        visible={editingItem !== null}
        animationType="fade"
        transparent={true}
        onRequestClose={cancelEditItem}
      >
        <View style={dynamicStyles.editNameOverlay}>
          <View style={dynamicStyles.editNameModal}>
            <Text style={dynamicStyles.editNameTitle}>{t('shopping.editItem')}</Text>
            
            <View style={dynamicStyles.inputWrapper}>
              <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
              <TextInput
                style={dynamicStyles.modalInput}
                value={editItemText}
                onChangeText={setEditItemText}
                placeholder={t('shopping.inputPlaceholder')}
                placeholderTextColor={theme.textSecondary}
                autoFocus
                selectTextOnFocus
              />
            </View>

            <View style={dynamicStyles.editNameButtons}>
              <TouchableOpacity 
                style={[dynamicStyles.editNameButton, dynamicStyles.cancelButton]}
                onPress={cancelEditItem}
              >
                <Text style={dynamicStyles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[dynamicStyles.editNameButton, dynamicStyles.saveButton]}
                onPress={saveEditItem}
              >
                <Text style={dynamicStyles.saveButtonText}>{t('common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>

      {/* Save as Template Modal */}
      <LocalizedModal
        visible={showSaveAsTemplateModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowSaveAsTemplateModal(false)}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <Text style={dynamicStyles.modalTitle}>{t('shopping.saveAsTemplate')}</Text>

            <Text style={dynamicStyles.label}>{t('shopping.templateName')}</Text>
            <View style={dynamicStyles.inputWrapper}>
              <Ionicons name="bookmark-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
              <TextInput
                style={dynamicStyles.modalInput}
                value={templateName}
                onChangeText={setTemplateName}
                placeholder={t('shopping.templateExample')}
                placeholderTextColor={theme.textSecondary}
                autoFocus
              />
            </View>

            <Text style={dynamicStyles.label}>{t('shopping.icon')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={dynamicStyles.emojiScroll}>
              {['📋', '🛒', '🍎', '🥖', '🎉', '☕', '🍕', '🥗', '🍔', '🌮'].map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  style={[
                    dynamicStyles.emojiButton,
                    templateIcon === emoji && dynamicStyles.emojiButtonSelected,
                  ]}
                  onPress={() => setTemplateIcon(emoji)}
                >
                  <Text style={dynamicStyles.emoji}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={dynamicStyles.label}>{t('shopping.color')}</Text>
            <View style={dynamicStyles.colorGrid}>
              {['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#64748B'].map((color) => (
                <TouchableOpacity
                  key={color}
                  style={[
                    dynamicStyles.colorButton,
                    { backgroundColor: color },
                    templateColor === color && dynamicStyles.colorButtonSelected,
                  ]}
                  onPress={() => setTemplateColor(color)}
                >
                  {templateColor === color && (
                    <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowSaveAsTemplateModal(false)}
              >
                <Text style={dynamicStyles.cancelButtonText}>{t('shopping.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={saveAsTemplate}
              >
                <Text style={dynamicStyles.saveButtonText}>{t('shopping.save')}</Text>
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
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: theme.background,
  },
  titleContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
    marginStart: 6,
    paddingVertical: 8,
  },
  title: {
    fontSize: 17,
    flexShrink: 1,
    fontWeight: '600',
    color: theme.text,
  },
  editIcon: {
    marginStart: 8,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 2,
  },
  headerButton: {
    width: 33,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 13,
    paddingTop: 6,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ITEM_PITCH - 4,
    paddingHorizontal: 8,
    backgroundColor: theme.cardBackground,
    marginBottom: 4,
    borderRadius: 10,
  },
  itemContainerDragging: {
    backgroundColor: theme.primary + '20',
    borderWidth: 2,
    borderColor: theme.primary,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  dropIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 30,
    marginVertical: -4,
    zIndex: 999,
  },
  dropLine: {
    flex: 1,
    height: 3,
    backgroundColor: theme.primary,
    borderRadius: 2,
  },
  checkbox: {
    width: 37,
    height: 44,
    justifyContent: 'center',
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: theme.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: lavenderAction,
    borderColor: lavenderAction,
  },
  itemTextContainer: {
    flex: 1,
    paddingVertical: 4,
  },
  itemText: {
    fontSize: 14,
    color: theme.text,
  },
  itemTextChecked: {
    textDecorationLine: 'line-through',
    color: theme.textSecondary,
  },
  itemActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  shoppingProgress: {
    ...lavenderCard, marginHorizontal: 13, marginVertical: 8, padding: 10,
    borderRadius: 16, backgroundColor: theme.cardBackground, flexDirection: 'row', alignItems: 'center', gap: 9,
  },
  progressContent: { flex: 1, minWidth: 0, gap: 6 },
  progressLabels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  progressTitle: { color: theme.text, fontSize: 12, fontWeight: '700' },
  progressTrack: { flex: 1, height: 7, borderRadius: 5, backgroundColor: theme.border, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5, backgroundColor: lavenderAction },
  addProgressButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: lavenderAction },
  dragHandle: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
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
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: theme.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: theme.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 20,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 2,
    borderColor: theme.border,
    marginBottom: 16,
  },
  inputIcon: {
    marginEnd: 12,
  },
  modalInput: {
    flex: 1,
    fontSize: 16,
    color: theme.text,
  },
  searchResults: {
    backgroundColor: theme.background,
    borderRadius: 12,
    marginBottom: 16,
    padding: 12,
  },
  searchResultsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.textSecondary,
    marginBottom: 8,
  },
  searchResultItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    marginBottom: 6,
  },
  searchResultText: {
    fontSize: 14,
    color: theme.text,
    flex: 1,
  },
  searchResultPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.primary,
  },
  addModalButton: {
    backgroundColor: theme.primary,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  addModalButtonDisabled: {
    backgroundColor: theme.border,
    opacity: 0.5,
  },
  addModalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: theme.border,
  },
  dividerText: {
    paddingHorizontal: 12,
    fontSize: 12,
    color: theme.textSecondary,
    textTransform: 'uppercase',
  },
  suggestionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
    marginBottom: 12,
  },
  suggestionsContainer: {
    maxHeight: 200,
  },
  suggestionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.border,
  },
  suggestionText: {
    fontSize: 14,
    color: theme.text,
    flex: 1,
  },
  suggestionPrice: {
    fontSize: 12,
    color: theme.primary,
    fontWeight: '600',
  },
  suggestionFrequency: {
    fontSize: 11,
    color: theme.textSecondary,
    backgroundColor: theme.background,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginStart: 8,
  },
  noSuggestionsText: {
    fontSize: 14,
    color: theme.textSecondary,
    textAlign: 'center',
    fontStyle: 'italic',
    padding: 20,
  },
  categorySection: {
    marginTop: 16,
    marginBottom: 8,
  },
  categorySectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  categoryLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.textSecondary,
  },
  manageCategoriesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  manageCategoriesText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.primary,
  },
  categoriesScroll: {
    flexDirection: 'row',
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    marginEnd: 8,
    borderWidth: 1,
    borderColor: theme.border,
    minWidth: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryChipSelected: {
    backgroundColor: theme.primary + '20',
    borderColor: theme.primary,
    borderWidth: 2,
  },
  categoryChipText: {
    fontSize: 20,
  },
  editNameOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  editNameModal: {
    width: '100%',
    backgroundColor: theme.background,
    borderRadius: 20,
    padding: 24,
  },
  editNameTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 20,
    textAlign: 'center',
  },
  editNameInput: {
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: theme.text,
    borderWidth: 2,
    borderColor: theme.border,
    marginBottom: 20,
  },
  editNameButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  editNameButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
  },
  saveButton: {
    backgroundColor: theme.primary,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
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
});

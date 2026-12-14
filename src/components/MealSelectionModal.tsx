import { DirectionalIcon } from './DirectionalIcon';
import { LocalizedModal } from './LocalizedModal';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,

  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import { typography } from '../theme';
import { 
  getMealTemplatesByType, 
  createMealTemplate, 
  updateMealTemplate,
  deleteMealTemplate,
  getSuggestedMeals,
  getTagsByMealTemplate,
} from '../database';
import { generateId } from '../utils';
import { MealDetailsModal } from './MealDetailsModal';

interface MealTemplate {
  id: string;
  name: string;
  meal_type: string;
  description?: string;
  image?: string;
  calories?: number;
  prepTime?: number;
  isFavorite?: number;
  created_at: string;
}

interface MealSelectionModalProps {
  visible: boolean;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  onClose: () => void;
  onSelectMeal: (meal: MealTemplate) => boolean;
  onManualEntry: () => void;
}

export const MealSelectionModal: React.FC<MealSelectionModalProps> = ({
  visible,
  mealType,
  onClose,
  onSelectMeal,
  onManualEntry,
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [meals, setMeals] = useState<MealTemplate[]>([]);
  const [filteredMeals, setFilteredMeals] = useState<MealTemplate[]>([]);
  const [suggestedMeals, setSuggestedMeals] = useState<MealTemplate[]>([]);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [selectedMealForDetails, setSelectedMealForDetails] = useState<MealTemplate | null>(null);
  const [newMealName, setNewMealName] = useState('');
  const [newMealDescription, setNewMealDescription] = useState('');
  const [newMealCalories, setNewMealCalories] = useState('');
  const [newMealPrepTime, setNewMealPrepTime] = useState('');
  const [newMealImage, setNewMealImage] = useState('');

  const mealTypeLabels = {
    breakfast: { label: t('mealPlan.breakfast'), icon: '🌅' },
    lunch: { label: t('mealPlan.lunch'), icon: '🍽️' },
    dinner: { label: t('mealPlan.dinner'), icon: '🌙' },
    snack: { label: t('mealPlan.snack'), icon: '🍎' },
  };

  useEffect(() => {
    if (visible) {
      loadMeals();
      loadSuggestedMeals();
      setSearchQuery('');
      setShowFavoritesOnly(false);
      setShowCreateForm(false);
      setSelectedMealForDetails(null);
    }
  }, [visible, mealType]);

  useEffect(() => {
    filterMeals();
  }, [meals, searchQuery, showFavoritesOnly]);

  const loadMeals = () => {
    const templates = getMealTemplatesByType(mealType);
    setMeals(templates as MealTemplate[]);
  };

  const loadSuggestedMeals = () => {
    const suggested = getSuggestedMeals(mealType, 7);
    setSuggestedMeals((suggested as MealTemplate[]).slice(0, 3));
  };

  const filterMeals = () => {
    let filtered = [...meals];
    
    // Filter by search query
    if (searchQuery.trim()) {
      filtered = filtered.filter(meal => 
        meal.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
    
    // Filter by favorites
    if (showFavoritesOnly) {
      filtered = filtered.filter(meal => meal.isFavorite === 1);
    }
    
    setFilteredMeals(filtered);
  };

  const handleCreateNewMeal = () => {
    if (!newMealName.trim()) {
      Alert.alert(t('common.error'), t('forms.mealNameRequired'));
      return;
    }
    const calories = newMealCalories.trim();
    const prepTime = newMealPrepTime.trim();
    if ([calories, prepTime].some(value => value && (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))))) {
      Alert.alert(t('common.error'), t('forms.mealNumbersInvalid'));
      return;
    }

    const newMeal = {
      id: generateId('meal_template_'),
      name: newMealName.trim(),
      meal_type: mealType,
      description: newMealDescription.trim(),
      calories: calories ? Number(calories) : null,
      prepTime: prepTime ? Number(prepTime) : null,
      image: newMealImage.trim() || null,
      isFavorite: 0,
    };

    try {
      createMealTemplate(newMeal);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    setNewMealName('');
    setNewMealDescription('');
    setNewMealCalories('');
    setNewMealPrepTime('');
    setNewMealImage('');
    setShowCreateForm(false);
    
    // Recharger immédiatement les listes pour afficher le nouveau repas
    loadMeals();
    loadSuggestedMeals();
  };

  const toggleFavorite = (meal: MealTemplate) => {
    updateMealTemplate(meal.id, { isFavorite: meal.isFavorite ? 0 : 1 });
    loadMeals();
    loadSuggestedMeals();
  };

  const handleDeleteMealTemplate = (meal: MealTemplate) => {
    Alert.alert(
      t('mealPlan.deletePermanently'),
      t('mealPlan.confirmDeleteTemplate', { name: meal.name }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteMealTemplate(meal.id);
            loadMeals();
            loadSuggestedMeals();
          },
        },
      ]
    );
  };

  const handleSelectMeal = (meal: MealTemplate) => {
    if (onSelectMeal(meal)) onClose();
  };

  const handleOpenDetails = (meal: MealTemplate) => {
    setSelectedMealForDetails(meal);
  };

  const dynamicStyles = styles(theme);

  return (
    <LocalizedModal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={dynamicStyles.overlay}>
        <View style={dynamicStyles.modalContainer}>
          {/* Header */}
          <View style={dynamicStyles.header}>
            <View>
              <Text style={dynamicStyles.title}>
                {mealTypeLabels[mealType].icon} {mealTypeLabels[mealType].label}
              </Text>
              <Text style={dynamicStyles.subtitle}>
                {t('mealPlan.mealsAvailable', { count: meals.length })}
              </Text>
            </View>
            <TouchableOpacity
              style={dynamicStyles.closeButton}
              onPress={onClose}
            >
              <Ionicons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>
          {!showCreateForm && (
            <TouchableOpacity accessibilityRole="button" style={dynamicStyles.createButton} onPress={onManualEntry}>
              <Ionicons name="create-outline" size={20} color="#FFF" />
              <Text style={dynamicStyles.createButtonText}>{t('mealPlan.manualEntry')}</Text>
            </TouchableOpacity>
          )}

          {/* Create New Meal Form */}
          {showCreateForm ? (
            <ScrollView style={dynamicStyles.createForm}>
              <Text style={dynamicStyles.formTitle}>
                {t('mealPlan.newMealType', { type: mealTypeLabels[mealType].label })}
              </Text>
              <View style={dynamicStyles.mealTypeIndicator}>
                <Text style={dynamicStyles.mealTypeIcon}>{mealTypeLabels[mealType].icon}</Text>
                <Text style={dynamicStyles.mealTypeText}>
                  {t('mealPlan.availableForType', { type: mealTypeLabels[mealType].label })}
                </Text>
              </View>
              <View style={dynamicStyles.inputContainer}>
                <Ionicons name="restaurant-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                <TextInput
                  style={dynamicStyles.inputField}
                  placeholder={t('mealPlan.mealName')}
                  placeholderTextColor={theme.textSecondary}
                  value={newMealName}
                  onChangeText={setNewMealName}
                />
              </View>
              <View style={[dynamicStyles.inputContainer, { alignItems: 'flex-start' }]}>
                <Ionicons name="document-text-outline" size={20} color={theme.textSecondary} style={[dynamicStyles.inputIcon, { marginTop: 16 }]} />
                <TextInput
                  style={[dynamicStyles.inputField, dynamicStyles.textArea]}
                  placeholder={t('mealPlan.description')}
                  placeholderTextColor={theme.textSecondary}
                  value={newMealDescription}
                  onChangeText={setNewMealDescription}
                  multiline
                  numberOfLines={3}
                />
              </View>
              <View style={dynamicStyles.formRow}>
                <View style={dynamicStyles.formRowItem}>
                  <Text style={dynamicStyles.formLabel}>{t('mealPlan.calories')}</Text>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="flame-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      placeholder="300"
                      placeholderTextColor={theme.textSecondary}
                      value={newMealCalories}
                      onChangeText={setNewMealCalories}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
                <View style={dynamicStyles.formRowItem}>
                  <Text style={dynamicStyles.formLabel}>{t('mealPlan.timeMinutes')}</Text>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="time-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      placeholder="15"
                      placeholderTextColor={theme.textSecondary}
                      value={newMealPrepTime}
                      onChangeText={setNewMealPrepTime}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
              </View>
              <View style={dynamicStyles.inputContainer}>
                <Ionicons name="image-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                <TextInput
                  style={dynamicStyles.inputField}
                  placeholder={t('mealPlan.emojiOrImage')}
                  placeholderTextColor={theme.textSecondary}
                  value={newMealImage}
                  onChangeText={setNewMealImage}
                />
              </View>
              <View style={dynamicStyles.formButtons}>
                <TouchableOpacity
                  style={[dynamicStyles.formButton, dynamicStyles.cancelButton]}
                  onPress={() => {
                    setShowCreateForm(false);
                    setNewMealName('');
                    setNewMealDescription('');
                    setNewMealCalories('');
                    setNewMealPrepTime('');
                    setNewMealImage('');
                  }}
                >
                  <Text style={dynamicStyles.cancelButtonText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[dynamicStyles.formButton, dynamicStyles.saveButton]}
                  onPress={handleCreateNewMeal}
                >
                  <Text style={dynamicStyles.saveButtonText}>{t('mealPlan.create')}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
            <>
              {/* Favorites Filter */}
              <TouchableOpacity
                style={[
                  dynamicStyles.favoritesFilter,
                  showFavoritesOnly && dynamicStyles.favoritesFilterActive
                ]}
                onPress={() => setShowFavoritesOnly(!showFavoritesOnly)}
              >
                <Ionicons 
                  name={showFavoritesOnly ? "star" : "star-outline"} 
                  size={18} 
                  color={showFavoritesOnly ? '#FFD700' : theme.text} 
                />
                <Text style={[
                  dynamicStyles.favoritesFilterText,
                  showFavoritesOnly && dynamicStyles.favoritesFilterTextActive
                ]}>
                  {t('mealPlan.favoritesOnly')}
                </Text>
              </TouchableOpacity>

              {/* Meal List */}
              <ScrollView style={dynamicStyles.mealList}>
                {meals.length === 0 ? (
                  <View style={dynamicStyles.emptyState}>
                    <Ionicons name="restaurant-outline" size={64} color={theme.textSecondary} />
                    <Text style={dynamicStyles.emptyText}>
                      {t('mealPlan.noMealsForType', { type: mealTypeLabels[mealType].label })}
                    </Text>
                    <Text style={dynamicStyles.emptySubtext}>
                      {t('mealPlan.createFirst')}
                    </Text>
                  </View>
                ) : (
                  meals
                    .filter(meal => !showFavoritesOnly || meal.isFavorite === 1)
                    .map((meal) => (
                    <View key={meal.id} style={dynamicStyles.mealCard}>
                      <TouchableOpacity
                        style={dynamicStyles.mealCardContent}
                        onPress={() => handleSelectMeal(meal)}
                      >
                        {/* Image or Emoji */}
                        <View style={dynamicStyles.mealImageContainer}>
                          {meal.image ? (
                            meal.image.startsWith('http') ? (
                              <Image 
                                source={{ uri: meal.image }} 
                                style={dynamicStyles.mealImage}
                                resizeMode="cover"
                              />
                            ) : (
                              <Text style={dynamicStyles.mealEmoji}>{meal.image}</Text>
                            )
                          ) : (
                            <Ionicons name="restaurant" size={32} color={theme.textSecondary} />
                          )}
                        </View>

                        {/* Meal Info */}
                        <View style={dynamicStyles.mealInfo}>
                          <Text style={dynamicStyles.mealName}>{meal.name}</Text>
                          {meal.description && (
                            <Text style={dynamicStyles.mealDescription} numberOfLines={1}>
                              {meal.description}
                            </Text>
                          )}
                          
                          {/* Nutrition Info */}
                          {(meal.calories || meal.prepTime) && (
                            <View style={dynamicStyles.nutritionInfo}>
                              {meal.calories && (
                                <Text style={dynamicStyles.nutritionText}>
                                  🔥 {meal.calories} kcal
                                </Text>
                              )}
                              {meal.prepTime && (
                                <Text style={dynamicStyles.nutritionText}>
                                  ⏱️ {meal.prepTime} min
                                </Text>
                              )}
                            </View>
                          )}
                        </View>

                        <DirectionalIcon name="chevron-forward" size={20} color={theme.textSecondary} />
                      </TouchableOpacity>

                      {/* Action Buttons */}
                      <View style={dynamicStyles.mealActions}>
                        <TouchableOpacity
                          style={dynamicStyles.actionButton}
                          onPress={() => handleOpenDetails(meal)}
                        >
                          <Ionicons name="information-circle-outline" size={20} color={theme.primary} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={dynamicStyles.actionButton}
                          onPress={() => toggleFavorite(meal)}
                        >
                          <Ionicons 
                            name={meal.isFavorite ? "star" : "star-outline"} 
                            size={20} 
                            color={meal.isFavorite ? '#FFD700' : theme.textSecondary} 
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={dynamicStyles.actionButton}
                          onPress={() => handleDeleteMealTemplate(meal)}
                        >
                          <Ionicons name="trash-outline" size={20} color="#FF3B30" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>

              {/* Create New Button */}
              <TouchableOpacity
                style={dynamicStyles.createButton}
                onPress={() => setShowCreateForm(true)}
              >
                <Ionicons name="add-circle" size={24} color="#FFF" />
                <Text style={dynamicStyles.createButtonText}>{t('mealPlan.createMeal')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* Meal Details Modal */}
      {selectedMealForDetails && (
        <MealDetailsModal
          visible={!!selectedMealForDetails}
          mealTemplate={selectedMealForDetails}
          onClose={() => {
            setSelectedMealForDetails(null);
            // Recharger les données après fermeture pour voir les modifications
            loadMeals();
            loadSuggestedMeals();
          }}
          onUpdate={() => {
            // Recharger immédiatement quand une modification est faite
            const templates = getMealTemplatesByType(mealType);
            setMeals(templates as MealTemplate[]);
            
            const suggested = getSuggestedMeals(mealType, 7);
            setSuggestedMeals((suggested as MealTemplate[]).slice(0, 3));
            
            // Mettre à jour l'objet selectedMealForDetails avec les nouvelles données
            if (selectedMealForDetails) {
              const updatedMeal = templates.find((m: any) => m.id === selectedMealForDetails.id);
              if (updatedMeal) {
                setSelectedMealForDetails(updatedMeal as MealTemplate);
              }
            }
          }}
        />
      )}
    </LocalizedModal>
  );
};

const styles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: theme.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    minHeight: '60%',
    maxHeight: '80%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  title: {
    ...typography.h2,
    color: theme.text,
    marginBottom: 4,
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  closeButton: {
    padding: 4,
  },
  mealList: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    ...typography.h3,
    color: theme.textSecondary,
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  mealCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  mealCardContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  mealImageContainer: {
    width: 60,
    height: 60,
    borderRadius: 12,
    backgroundColor: theme.background,
    justifyContent: 'center',
    alignItems: 'center',
    marginEnd: 12,
    overflow: 'hidden',
  },
  mealImage: {
    width: 60,
    height: 60,
  },
  mealEmoji: {
    fontSize: 32,
  },
  mealInfo: {
    flex: 1,
  },
  mealName: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 4,
  },
  mealDescription: {
    ...typography.caption,
    color: theme.textSecondary,
    marginBottom: 4,
  },
  nutritionInfo: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  nutritionText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 12,
  },
  mealActions: {
    flexDirection: 'row',
    gap: 8,
    paddingEnd: 8,
  },
  actionButton: {
    padding: 8,
  },
  favoriteButton: {
    padding: 16,
  },
  suggestionsSection: {
    marginHorizontal: 20,
    marginTop: 12,
    marginBottom: 8,
  },
  suggestionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  suggestionTitle: {
    ...typography.h4,
    color: theme.text,
  },
  suggestionScroll: {
    marginHorizontal: -20,
    paddingHorizontal: 20,
  },
  suggestionCard: {
    width: 100,
    marginEnd: 12,
    alignItems: 'center',
  },
  suggestionImage: {
    width: 80,
    height: 80,
    borderRadius: 12,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  suggestionEmoji: {
    fontSize: 40,
  },
  suggestionName: {
    ...typography.caption,
    color: theme.text,
    textAlign: 'center',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 20,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  searchIcon: {
    marginEnd: 8,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: theme.text,
  },
  favoritesFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginHorizontal: 20,
    marginTop: 12,
    borderRadius: 8,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
    alignSelf: 'flex-start',
  },
  favoritesFilterActive: {
    backgroundColor: '#FFD700' + '20',
    borderColor: '#FFD700',
  },
  favoritesFilterText: {
    ...typography.caption,
    color: theme.text,
  },
  favoritesFilterTextActive: {
    color: '#FFD700',
    fontWeight: '600',
  },
  formRow: {
    flexDirection: 'row',
    gap: 12,
  },
  formRowItem: {
    flex: 1,
  },
  formLabel: {
    ...typography.caption,
    color: theme.text,
    marginBottom: 8,
    fontWeight: '600',
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 12,
    gap: 8,
  },
  createButtonText: {
    ...typography.body,
    color: '#FFF',
    fontWeight: '600',
  },
  createForm: {
    padding: 20,
  },
  formTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 12,
  },
  mealTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary + '15',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  mealTypeIcon: {
    fontSize: 24,
  },
  mealTypeText: {
    ...typography.caption,
    color: theme.primary,
    flex: 1,
  },
  input: {
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    ...typography.body,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  inputIcon: {
    marginEnd: 10,
  },
  inputField: {
    flex: 1,
    padding: 16,
    ...typography.body,
    color: theme.text,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  formButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  formButton: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cancelButtonText: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
  },
  saveButton: {
    backgroundColor: theme.primary,
  },
  saveButtonText: {
    ...typography.body,
    color: '#FFF',
    fontWeight: '600',
  },
});

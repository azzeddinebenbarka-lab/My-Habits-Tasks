import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../theme';
import { getMealsByWeek, createMeal, updateMeal, deleteMeal, copyRecurringMealsToWeek, copyWeekMeals, deleteMealsByDay, createMealTemplate, getMealTemplatesByType } from '../database';
import { generateId, formatDate } from '../utils';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { MealSelectionModal } from '../components/MealSelectionModal';

interface Meal {
  id: string;
  day_of_week: number;
  meal_type: string;
  title: string;
  description?: string;
  week_start_date: string;
  is_recurring: number;
}

export default function MealPlanScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedMealType, setSelectedMealType] = useState('breakfast');
  const [mealTitle, setMealTitle] = useState('');
  const [mealDescription, setMealDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [showCopyWeekModal, setShowCopyWeekModal] = useState(false);
  const [copyFromWeekOffset, setCopyFromWeekOffset] = useState(-1);
  const [copyMode, setCopyMode] = useState<'from' | 'to'>('from');
  const [currentWeekOffset, setCurrentWeekOffset] = useState(0);
  const [showMealSelectionModal, setShowMealSelectionModal] = useState(false);
  const [selectedDayForMeal, setSelectedDayForMeal] = useState(0);
  const [selectedMealTypeForSelection, setSelectedMealTypeForSelection] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('breakfast');

  const getWeekStartDate = (offset = 0) => {
    const today = new Date();
    const day = today.getDay();
    const dayOfWeek = day === 0 ? 7 : day;
    const diff = today.getDate() - dayOfWeek + 1 + (offset * 7);
    const monday = new Date(today);
    monday.setDate(diff);
    return formatDate(monday);
  };

  const weekStartDate = getWeekStartDate(currentWeekOffset);

  const loadMeals = () => {
    copyRecurringMealsToWeek(weekStartDate);
    const data = getMealsByWeek(weekStartDate);
    setMeals(data as Meal[]);
  };

  useFocusEffect(
    useCallback(() => {
      loadMeals();
    }, [currentWeekOffset])
  );

  const dayNames = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const mealTypes = [
    { key: 'breakfast', label: 'Petit-déjeuner', icon: '🌅' },
    { key: 'lunch', label: 'Déjeuner', icon: '🍽️' },
    { key: 'dinner', label: 'Dîner', icon: '🌙' },
    { key: 'snack', label: 'Collation', icon: '🍎' },
  ];

  const handleAddMeal = () => {
    if (!mealTitle.trim()) {
      Alert.alert('Erreur', 'Veuillez entrer un titre');
      return;
    }

    if (editingMeal) {
      updateMeal(editingMeal.id, {
        title: mealTitle,
        description: mealDescription,
        meal_type: selectedMealType,
      });
    } else {
      // Créer le repas dans le planning
      createMeal({
        id: generateId('meal_'),
        day_of_week: selectedDay,
        meal_type: selectedMealType,
        title: mealTitle,
        description: mealDescription,
        week_start_date: weekStartDate,
        is_recurring: isRecurring ? 1 : 0,
      });

      // Vérifier si ce repas existe déjà dans les templates
      const existingTemplates = getMealTemplatesByType(selectedMealType);
      const templateExists = existingTemplates.some(
        (t: any) => t.name.toLowerCase() === mealTitle.trim().toLowerCase()
      );

      // Si le repas n'existe pas dans les templates, l'ajouter pour réutilisation future
      if (!templateExists) {
        createMealTemplate({
          id: generateId('meal_template_'),
          name: mealTitle.trim(),
          meal_type: selectedMealType,
          description: mealDescription.trim(),
        });
      }
    }

    loadMeals();
    setShowAddModal(false);
    setMealTitle('');
    setMealDescription('');
    setIsRecurring(false);
    setEditingMeal(null);
  };

  const handleEditMeal = (meal: Meal) => {
    setEditingMeal(meal);
    setSelectedDay(meal.day_of_week);
    setSelectedMealType(meal.meal_type);
    setMealTitle(meal.title);
    setMealDescription(meal.description || '');
    setIsRecurring(meal.is_recurring === 1);
    setShowAddModal(true);
  };

  const handleQuickAddMeal = (dayIndex: number) => {
    // Trouver le premier type de repas manquant pour ce jour
    const dayMeals = getMealsForDay(dayIndex);
    const mealTypeOrder: ('breakfast' | 'lunch' | 'dinner' | 'snack')[] = ['breakfast', 'lunch', 'dinner', 'snack'];
    
    let selectedType: 'breakfast' | 'lunch' | 'dinner' | 'snack' = 'breakfast';
    for (const type of mealTypeOrder) {
      if (!dayMeals.find(m => m.meal_type === type)) {
        selectedType = type;
        break;
      }
    }
    
    // Créer un repas vide dans les templates
    const emptyMealName = `Nouveau repas`;
    createMealTemplate({
      id: generateId('meal_template_'),
      name: emptyMealName,
      meal_type: selectedType,
      description: 'Cliquez pour modifier',
      calories: null,
      prepTime: null,
      image: null,
      isFavorite: 0,
    });
    
    // Ouvrir le modal de sélection avec le bon type
    setSelectedDayForMeal(dayIndex);
    setSelectedMealTypeForSelection(selectedType);
    setShowMealSelectionModal(true);
  };

  const handleSelectMealFromTemplate = (template: any) => {
    // Créer un repas à partir du template sélectionné
    createMeal({
      id: generateId('meal_'),
      day_of_week: selectedDayForMeal,
      meal_type: selectedMealTypeForSelection,
      title: template.name,
      description: template.description || '',
      week_start_date: weekStartDate,
      is_recurring: 0,
    });
    
    loadMeals();
    setShowMealSelectionModal(false);
  };

  const handleDeleteMeal = (mealId: string) => {
    deleteMeal(mealId);
    loadMeals();
  };

  const handleDeleteDay = (dayIndex: number, dayName: string) => {
    const dayMeals = getMealsForDay(dayIndex);
    if (dayMeals.length === 0) {
      return;
    }
    
    // Vider directement sans confirmation
    deleteMealsByDay(weekStartDate, dayIndex);
    loadMeals();
  };

  const handleCopyWeek = () => {
    let fromDate: string;
    let toDate: string;
    
    if (copyMode === 'from') {
      // Copier DEPUIS une autre semaine VERS la semaine actuelle
      fromDate = getWeekStartDateWithOffset(copyFromWeekOffset);
      toDate = weekStartDate;
    } else {
      // Copier DEPUIS la semaine actuelle VERS une autre semaine
      fromDate = weekStartDate;
      toDate = getWeekStartDateWithOffset(copyFromWeekOffset);
    }
    
    console.log('Copying from:', fromDate, 'to:', toDate);
    console.log('Current week offset:', currentWeekOffset);
    console.log('Copy from week offset:', copyFromWeekOffset);
    console.log('Copy mode:', copyMode);
    
    try {
      copyWeekMeals(fromDate, toDate);
      loadMeals();
      setShowCopyWeekModal(false);
      Alert.alert('Succès', `Les repas de la semaine du ${fromDate} ont été copiés vers la semaine du ${toDate} !`);
    } catch (error) {
      console.error('Error copying week:', error);
      Alert.alert('Erreur', 'Impossible de copier la semaine');
    }
  };

  const getWeekStartDateWithOffset = (weekOffset: number) => {
    const today = new Date();
    const day = today.getDay();
    const dayOfWeek = day === 0 ? 7 : day;
    const diff = today.getDate() - dayOfWeek + 1 + (weekOffset * 7);
    const monday = new Date(today);
    monday.setDate(diff);
    return formatDate(monday);
  };

  const getMealsForDay = (dayIndex: number) => {
    return meals.filter(meal => meal.day_of_week === dayIndex);
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <View style={{ flex: 1 }}>
          <Text style={dynamicStyles.title}>Programme Alimentaire</Text>
          <View style={dynamicStyles.weekNavigation}>
            <TouchableOpacity
              style={dynamicStyles.weekNavButton}
              onPress={() => setCurrentWeekOffset(currentWeekOffset - 1)}
            >
              <Ionicons name="chevron-back" size={24} color={theme.primary} />
            </TouchableOpacity>
            <View style={dynamicStyles.weekInfo}>
              <Text style={dynamicStyles.subtitle}>Semaine du {weekStartDate}</Text>
              {currentWeekOffset !== 0 && (
                <Text style={dynamicStyles.weekOffset}>
                  {currentWeekOffset < 0 
                    ? `Il y a ${Math.abs(currentWeekOffset)} semaine${Math.abs(currentWeekOffset) > 1 ? 's' : ''}` 
                    : `Dans ${currentWeekOffset} semaine${currentWeekOffset > 1 ? 's' : ''}`}
                </Text>
              )}
            </View>
            <TouchableOpacity
              style={dynamicStyles.weekNavButton}
              onPress={() => setCurrentWeekOffset(currentWeekOffset + 1)}
            >
              <Ionicons name="chevron-forward" size={24} color={theme.primary} />
            </TouchableOpacity>
          </View>
        </View>
        <TouchableOpacity
          style={dynamicStyles.copyButton}
          onPress={() => setShowCopyWeekModal(true)}
        >
          <Ionicons name="copy-outline" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {dayNames.map((dayName, dayIndex) => {
          const dayMeals = getMealsForDay(dayIndex);
          
          return (
            <View key={dayIndex} style={dynamicStyles.dayCard}>
              <View style={dynamicStyles.dayHeader}>
                <Text style={dynamicStyles.dayName}>{dayName}</Text>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <TouchableOpacity
                    onPress={() => handleDeleteDay(dayIndex, dayName)}
                  >
                    <Ionicons name="trash-outline" size={22} color={theme.error} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleQuickAddMeal(dayIndex)}
                  >
                    <Ionicons name="add-circle" size={28} color={theme.primary} />
                  </TouchableOpacity>
                </View>
              </View>

              {mealTypes.map(mealType => {
                const meal = dayMeals.find(m => m.meal_type === mealType.key);
                
                return (
                  <View key={mealType.key} style={dynamicStyles.mealRow}>
                    <Text style={dynamicStyles.mealTypeLabel}>
                      {mealType.icon} {mealType.label}
                    </Text>
                    {meal ? (
                      <View style={dynamicStyles.mealContent}>
                        <TouchableOpacity
                          style={dynamicStyles.mealInfo}
                          onPress={() => handleEditMeal(meal)}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Text style={dynamicStyles.mealTitle}>{meal.title}</Text>
                            {meal.is_recurring === 1 && (
                              <Ionicons name="repeat" size={14} color={theme.primary} />
                            )}
                          </View>
                          {meal.description && (
                            <Text style={dynamicStyles.mealDescription}>{meal.description}</Text>
                          )}
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleDeleteMeal(meal.id)}>
                          <Ionicons name="trash-outline" size={20} color={theme.error} />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity 
                        style={dynamicStyles.addMealButton}
                        onPress={() => {
                          setSelectedDayForMeal(dayIndex);
                          setSelectedMealTypeForSelection(mealType.key as any);
                          setShowMealSelectionModal(true);
                        }}
                      >
                        <Ionicons name="add-circle-outline" size={20} color={theme.primary} />
                        <Text style={dynamicStyles.addMealText}>Ajouter un repas</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </ScrollView>

      {/* Add/Edit Meal Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowAddModal(false);
          setEditingMeal(null);
          setMealTitle('');
          setMealDescription('');
        }}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <View style={dynamicStyles.modalHeader}>
              <Text style={dynamicStyles.modalTitle}>
                {editingMeal ? 'Modifier le repas' : 'Ajouter un repas'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setShowAddModal(false);
                  setEditingMeal(null);
                  setMealTitle('');
                  setMealDescription('');
                }}
              >
                <Ionicons name="close" size={28} color={theme.text} />
              </TouchableOpacity>
            </View>

            <Text style={dynamicStyles.label}>Jour</Text>
            <Text style={dynamicStyles.selectedDay}>{dayNames[selectedDay]}</Text>

            <Text style={dynamicStyles.label}>Type de repas</Text>
            <View style={dynamicStyles.mealTypeGrid}>
              {mealTypes.map(type => (
                <TouchableOpacity
                  key={type.key}
                  style={[
                    dynamicStyles.mealTypeButton,
                    selectedMealType === type.key && dynamicStyles.mealTypeButtonActive,
                  ]}
                  onPress={() => setSelectedMealType(type.key)}
                >
                  <Text style={dynamicStyles.mealTypeIcon}>{type.icon}</Text>
                  <Text
                    style={[
                      dynamicStyles.mealTypeText,
                      selectedMealType === type.key && dynamicStyles.mealTypeTextActive,
                    ]}
                  >
                    {type.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={dynamicStyles.label}>Titre</Text>
            <TextInput
              style={dynamicStyles.input}
              placeholder="Ex: Salade César"
              placeholderTextColor={theme.textSecondary}
              value={mealTitle}
              onChangeText={setMealTitle}
            />

            <Text style={dynamicStyles.label}>Description (optionnel)</Text>
            <TextInput
              style={[dynamicStyles.input, dynamicStyles.textArea]}
              placeholder="Ingrédients, recette..."
              placeholderTextColor={theme.textSecondary}
              value={mealDescription}
              onChangeText={setMealDescription}
              multiline
              numberOfLines={4}
            />

            <View style={dynamicStyles.recurringContainer}>
              <View style={dynamicStyles.recurringRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Ionicons name="repeat-outline" size={20} color={theme.primary} />
                  <Text style={dynamicStyles.recurringLabel}>Répéter chaque semaine</Text>
                </View>
                <Switch
                  value={isRecurring}
                  onValueChange={setIsRecurring}
                  trackColor={{ false: theme.border, true: theme.primary + '50' }}
                  thumbColor={isRecurring ? theme.primary : theme.textSecondary}
                />
              </View>
              {isRecurring && (
                <View style={dynamicStyles.recurringHintContainer}>
                  <Ionicons name="information-circle-outline" size={16} color={theme.primary} />
                  <Text style={dynamicStyles.recurringHint}>
                    Ce repas apparaîtra automatiquement à la même journée et au même type de repas chaque semaine
                  </Text>
                </View>
              )}
            </View>

            <TouchableOpacity style={dynamicStyles.saveButton} onPress={handleAddMeal}>
              <Text style={dynamicStyles.saveButtonText}>
                {editingMeal ? 'Modifier' : 'Ajouter'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Copy Week Modal */}
      <Modal
        visible={showCopyWeekModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCopyWeekModal(false)}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <View style={dynamicStyles.modalHeader}>
              <Text style={dynamicStyles.modalTitle}>Copier une semaine</Text>
              <TouchableOpacity onPress={() => setShowCopyWeekModal(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            <View style={dynamicStyles.copyModeSelector}>
              <TouchableOpacity
                style={[
                  dynamicStyles.copyModeButton,
                  copyMode === 'from' && dynamicStyles.copyModeButtonActive,
                ]}
                onPress={() => setCopyMode('from')}
              >
                <Ionicons 
                  name="arrow-down" 
                  size={20} 
                  color={copyMode === 'from' ? '#fff' : theme.text} 
                />
                <Text
                  style={[
                    dynamicStyles.copyModeButtonText,
                    copyMode === 'from' && dynamicStyles.copyModeButtonTextActive,
                  ]}
                >
                  Copier vers ici
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  dynamicStyles.copyModeButton,
                  copyMode === 'to' && dynamicStyles.copyModeButtonActive,
                ]}
                onPress={() => setCopyMode('to')}
              >
                <Ionicons 
                  name="arrow-up" 
                  size={20} 
                  color={copyMode === 'to' ? '#fff' : theme.text} 
                />
                <Text
                  style={[
                    dynamicStyles.copyModeButtonText,
                    copyMode === 'to' && dynamicStyles.copyModeButtonTextActive,
                  ]}
                >
                  Copier depuis ici
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={dynamicStyles.label}>
              {copyMode === 'from' ? 'Sélectionnez la semaine source :' : 'Sélectionnez la semaine de destination :'}
            </Text>
            
            <ScrollView style={{ maxHeight: 200 }}>
              {[-4, -3, -2, -1, 1, 2, 3, 4].map((offset) => (
                <TouchableOpacity
                  key={offset}
                  style={[
                    dynamicStyles.weekOption,
                    copyFromWeekOffset === offset && dynamicStyles.weekOptionSelected,
                  ]}
                  onPress={() => setCopyFromWeekOffset(offset)}
                >
                  <Text
                    style={[
                      dynamicStyles.weekOptionText,
                      copyFromWeekOffset === offset && dynamicStyles.weekOptionTextSelected,
                    ]}
                  >
                    {offset < 0 ? `Il y a ${Math.abs(offset)} semaine${Math.abs(offset) > 1 ? 's' : ''}` : `Dans ${offset} semaine${offset > 1 ? 's' : ''}`}
                  </Text>
                  <Text
                    style={[
                      dynamicStyles.weekOptionDate,
                      copyFromWeekOffset === offset && dynamicStyles.weekOptionTextSelected,
                    ]}
                  >
                    {getWeekStartDateWithOffset(offset)}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity 
              style={dynamicStyles.saveButton} 
              onPress={handleCopyWeek}
            >
              <Text style={dynamicStyles.saveButtonText}>
                {copyMode === 'from' ? 'Copier vers cette semaine' : 'Copier depuis cette semaine'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Meal Selection Modal */}
      <MealSelectionModal
        visible={showMealSelectionModal}
        mealType={selectedMealTypeForSelection}
        onClose={() => setShowMealSelectionModal(false)}
        onSelectMeal={handleSelectMealFromTemplate}
      />
    </SafeAreaView>
  );
}

const styles = (theme: any) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: theme.border + '20',
    },
    weekNavigation: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      gap: 12,
    },
    weekNavButton: {
      padding: 4,
      borderRadius: 8,
      backgroundColor: theme.primary + '15',
    },
    weekInfo: {
      flex: 1,
      alignItems: 'center',
    },
    weekOffset: {
      ...typography.caption,
      color: theme.primary,
      marginTop: 2,
      fontWeight: '600',
    },
    copyButton: {
      padding: 8,
      borderRadius: 8,
      backgroundColor: theme.primary + '15',
      marginTop: 4,
    },
    title: {
      ...typography.h1,
      color: theme.text,
      fontSize: 22,
      fontWeight: '700',
    },
    subtitle: {
      ...typography.caption,
      color: theme.textSecondary,
      marginTop: 4,
    },
    content: {
      flex: 1,
    },
    dayCard: {
      marginHorizontal: 20,
      marginVertical: 10,
      backgroundColor: theme.cardBackground,
      borderRadius: 16,
      padding: 16,
    },
    dayHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    dayName: {
      ...typography.h3,
      color: theme.text,
    },
    mealRow: {
      marginVertical: 8,
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.border + '10',
    },
    mealTypeLabel: {
      ...typography.bodyBold,
      color: theme.textSecondary,
      marginBottom: 4,
    },
    mealContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    mealInfo: {
      flex: 1,
    },
    mealTitle: {
      ...typography.body,
      color: theme.text,
    },
    mealDescription: {
      ...typography.caption,
      color: theme.textSecondary,
      marginTop: 2,
    },
    emptyMeal: {
      ...typography.caption,
      color: theme.textSecondary,
      fontStyle: 'italic',
    },
    addMealButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 8,
    },
    addMealText: {
      ...typography.caption,
      color: theme.primary,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: theme.cardBackground,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 24,
      maxHeight: '90%',
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
    },
    modalTitle: {
      ...typography.h3,
      color: theme.text,
    },
    label: {
      ...typography.bodyBold,
      color: theme.text,
      marginTop: 16,
      marginBottom: 8,
    },
    selectedDay: {
      ...typography.body,
      color: theme.primary,
      padding: 12,
      backgroundColor: theme.primary + '20',
      borderRadius: 8,
    },
    mealTypeGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    mealTypeButton: {
      flex: 1,
      minWidth: '45%',
      padding: 12,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: theme.border,
      alignItems: 'center',
    },
    mealTypeButtonActive: {
      borderColor: theme.primary,
      backgroundColor: theme.primary + '20',
    },
    mealTypeIcon: {
      fontSize: 24,
      marginBottom: 4,
    },
    mealTypeText: {
      ...typography.caption,
      color: theme.text,
    },
    mealTypeTextActive: {
      color: theme.primary,
      fontWeight: '600',
    },
    input: {
      backgroundColor: theme.background,
      borderRadius: 12,
      padding: 12,
      ...typography.body,
      color: theme.text,
      borderWidth: 1,
      borderColor: theme.border,
    },
    textArea: {
      minHeight: 80,
      textAlignVertical: 'top',
    },
    recurringContainer: {
      marginTop: 16,
      backgroundColor: theme.primary + '08',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.primary + '30',
      overflow: 'hidden',
    },
    recurringRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 16,
    },
    recurringLabel: {
      ...typography.body,
      color: theme.text,
      fontWeight: '600',
    },
    recurringHintContainer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
      backgroundColor: theme.primary + '05',
    },
    recurringHint: {
      ...typography.caption,
      color: theme.textSecondary,
      flex: 1,
      lineHeight: 18,
    },
    saveButton: {
      backgroundColor: theme.primary,
      borderRadius: 12,
      padding: 16,
      alignItems: 'center',
      marginTop: 24,
    },
    saveButtonText: {
      ...typography.bodyBold,
      color: '#fff',
    },
    weekOption: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 16,
      backgroundColor: theme.background,
      borderRadius: 12,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: theme.border,
    },
    weekOptionSelected: {
      backgroundColor: theme.primary + '15',
      borderColor: theme.primary,
    },
    weekOptionText: {
      ...typography.body,
      color: theme.text,
    },
    weekOptionTextSelected: {
      color: theme.primary,
      fontWeight: '600',
    },
    weekOptionDate: {
      ...typography.caption,
      color: theme.textSecondary,
    },
    copyModeSelector: {
      flexDirection: 'row',
      gap: 12,
      marginBottom: 16,
    },
    copyModeButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.background,
    },
    copyModeButtonActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    copyModeButtonText: {
      ...typography.body,
      color: theme.text,
    },
    copyModeButtonTextActive: {
      color: '#fff',
      fontWeight: '600',
    },
  });

import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,

  Alert,
  Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../theme';
import { addMealToHistory, getDb, getMealsByWeek, createMeal, updateMeal, deleteMeal, copyRecurringMealsToWeek, copyWeekMeals, deleteMealsByDay, createMealTemplate, getMealTemplatesByType } from '../database';
import { generateId, formatDate } from '../utils';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { MealSelectionModal } from '../components/MealSelectionModal';

import type { Meal } from '../types';
import type { TabParamList } from '../navigation/types';
import { ShoppingListGenerator } from '../components/ShoppingListGenerator';

type MealType = Meal['meal_type'];
const mealTypeOrder: readonly MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];

export default function MealPlanScreen({ navigation, route }: BottomTabScreenProps<TabParamList, 'MealPlan'>) {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [meals, setMeals] = useState<Meal[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedMealType, setSelectedMealType] = useState<MealType>('breakfast');
  const [mealTitle, setMealTitle] = useState('');
  const [mealDescription, setMealDescription] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [editingMeal, setEditingMeal] = useState<Meal | null>(null);
  const [showCopyWeekModal, setShowCopyWeekModal] = useState(false);
  const [copyWeekOffset, setCopyWeekOffset] = useState(-1);
  const [copyMode, setCopyMode] = useState<'from' | 'to'>('from');
  const [currentWeekOffset, setCurrentWeekOffset] = useState(0);
  const [showShopping, setShowShopping] = useState(false);
  const [showMealSelectionModal, setShowMealSelectionModal] = useState(false);
  const [selectedDayForMeal, setSelectedDayForMeal] = useState(0);
  const [selectedMealTypeForSelection, setSelectedMealTypeForSelection] = useState<MealType>('breakfast');

  const getWeekStartDate = (offset = 0) => {
    const today = new Date();
    const day = today.getDay();
    const dayOfWeek = day === 0 ? 7 : day;
    const diff = today.getDate() - dayOfWeek + 1 + (offset * 7);
    const monday = new Date(today);
    monday.setDate(diff);
    return formatDate(monday);
  };

  const calendarDate = route.params?.date;
  useEffect(() => {
    if (!calendarDate) return;
    const selected = new Date(`${calendarDate}T12:00:00`);
    if (Number.isFinite(selected.getTime())) {
      selected.setDate(selected.getDate() - (selected.getDay() + 6) % 7);
      const origin = Date.parse(getWeekStartDate());
      const target = Date.parse(formatDate(selected));
      setCurrentWeekOffset(Math.round((target - origin) / (7 * 86400000)));
    }
    navigation.setParams({ date: undefined });
  }, [calendarDate, navigation]);

  const weekStartDate = getWeekStartDate(currentWeekOffset);

  const loadMeals = () => {
    try {
      copyRecurringMealsToWeek(weekStartDate);
    } catch (error) {
      console.error('Error copying recurring meals:', error);
    }
    const data = getMealsByWeek(weekStartDate);
    setMeals(data as Meal[]);
  };

  useFocusEffect(
    useCallback(() => {
      loadMeals();
    }, [currentWeekOffset])
  );

  const formatWeekDate = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(language, {
    day: 'numeric', month: 'short', year: 'numeric',
  });
  const dayNames = Array.from({ length: 7 }, (_, day) =>
    new Date(2024, 0, 1 + day, 12).toLocaleDateString(language, { weekday: 'long' })
  );
  const mealIcons = { breakfast: '??', lunch: '???', dinner: '??', snack: '??' };
  const mealTypes = mealTypeOrder.map(key => ({ key, icon: mealIcons[key], label: t(`mealPlan.${key}`) }));

  const closeMealForm = () => {
    setShowAddModal(false);
    setEditingMeal(null);
    setMealTitle('');
    setMealDescription('');
    setIsRecurring(false);
  };

  const openManualMeal = (day: number, type: MealType) => {
    setShowMealSelectionModal(false);
    setSelectedDay(day);
    setSelectedMealType(type);
    setShowAddModal(true);
  };

  const handleAddMeal = () => {
    const title = mealTitle.trim();
    const description = mealDescription.trim();
    if (!title) {
      Alert.alert(t('common.error'), t('forms.mealNameRequired'));
      return;
    }

    const fields = { title, description, meal_type: selectedMealType, is_recurring: isRecurring ? 1 : 0 };
    try {
      if (editingMeal) {
        updateMeal(editingMeal.id, fields);
      } else {
        getDb().withTransactionSync(() => {
          const matching = getMealTemplatesByType(selectedMealType)
            .filter(template => template.name.trim().toLowerCase() === title.toLowerCase());
          let templateId = matching.length === 1 ? matching[0].id : null;
          if (matching.length === 0) {
            templateId = generateId('meal_template_');
            createMealTemplate({ id: templateId, name: title, meal_type: selectedMealType, description });
          }
          createMeal({
            ...fields,
            id: generateId('meal_'),
            day_of_week: selectedDay,
            week_start_date: weekStartDate,
            meal_template_id: templateId,
          });
        });
      }
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }

    loadMeals();
    closeMealForm();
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
    const dayMeals = getMealsForDay(dayIndex);
    const selectedType = mealTypeOrder.find(type => !dayMeals.some(meal => meal.meal_type === type)) ?? 'breakfast';
    setSelectedDayForMeal(dayIndex);
    setSelectedMealTypeForSelection(selectedType);
    setShowMealSelectionModal(true);
  };

  const handleSelectMealFromTemplate = (template: { id: string; name: string; description?: string }): boolean => {
    try {
      getDb().withTransactionSync(() => {
        createMeal({
          id: generateId('meal_'),
          day_of_week: selectedDayForMeal,
          meal_type: selectedMealTypeForSelection,
          title: template.name,
          description: template.description || '',
          week_start_date: weekStartDate,
          is_recurring: 0,
          meal_template_id: template.id,
        });
        addMealToHistory(template.id, selectedMealTypeForSelection);
      });
      loadMeals();
      return true;
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return false;
    }
  };

  const confirmDelete = (label: string, remove: () => void) => {
    Alert.alert(t('common.delete'), label, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        try {
          remove();
          loadMeals();
        } catch {
          Alert.alert(t('common.error'), t('mealPlan.deleteFailed'));
        }
      } },
    ]);
  };

  const chooseCopyMode = (mode: 'from' | 'to') => {
    setCopyMode(mode);
    setCopyWeekOffset(currentWeekOffset + (mode === 'from' ? -1 : 1));
  };

  const handleCopyWeek = () => {
    const otherWeek = getWeekStartDate(copyWeekOffset);
    const from = copyMode === 'from' ? otherWeek : weekStartDate;
    const to = copyMode === 'from' ? weekStartDate : otherWeek;
    try {
      const copied = copyWeekMeals(from, to);
      if (copied === 0) {
        Alert.alert(t('common.info'), t('mealPlan.nothingCopied'));
        return;
      }
      setShowCopyWeekModal(false);
      setCurrentWeekOffset(copyMode === 'from' ? currentWeekOffset : copyWeekOffset);
      if (copyMode === 'from') loadMeals();
      Alert.alert(t('common.success'), t('mealPlan.copySuccess', { count: copied, date: formatWeekDate(to) }));
    } catch {
      Alert.alert(t('common.error'), t('mealPlan.copyFailed'));
    }
  };

  const getMealsForDay = (dayIndex: number) => {
    return meals.filter(meal => meal.day_of_week === dayIndex);
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <DrawerMenuButton />
        <View style={{ flex: 1 }}>
          <Text style={dynamicStyles.title}>{t('mealPlan.title')}</Text>
          <View style={dynamicStyles.weekNavigation}>
            <TouchableOpacity
              style={dynamicStyles.weekNavButton}
              onPress={() => setCurrentWeekOffset(currentWeekOffset - 1)}
            >
              <DirectionalIcon name="chevron-back" size={24} color={theme.primary} />
            </TouchableOpacity>
            <View style={dynamicStyles.weekInfo}>
              <Text style={dynamicStyles.subtitle}>{t('mealPlan.weekOf', { date: formatWeekDate(weekStartDate) })}</Text>
            </View>
            <TouchableOpacity
              style={dynamicStyles.weekNavButton}
              onPress={() => setCurrentWeekOffset(currentWeekOffset + 1)}
            >
              <DirectionalIcon name="chevron-forward" size={24} color={theme.primary} />
            </TouchableOpacity>
          </View>
        </View>
        <View style={dynamicStyles.headerActions}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('mealPlan.copyWeek')}
            style={dynamicStyles.copyButton} onPress={() => {
              chooseCopyMode('from');
              setShowCopyWeekModal(true);
            }}>
            <Ionicons name="copy-outline" size={24} color={theme.primary} />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('mealPlan.weekShopping')}
            style={dynamicStyles.copyButton} onPress={() => setShowShopping(true)}>
            <Ionicons name="cart-outline" size={24} color={theme.primary} />
          </TouchableOpacity>
        </View>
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
                    accessibilityRole="button" accessibilityLabel={t('mealPlan.clearDay')}
                    disabled={dayMeals.length === 0}
                    onPress={() => confirmDelete(t('mealPlan.confirmClearDay', { day: dayName }), () => deleteMealsByDay(weekStartDate, dayIndex))}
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
                const slotMeals = dayMeals.filter(meal => meal.meal_type === mealType.key);
                
                return (
                  <View key={mealType.key} style={dynamicStyles.mealRow}>
                    <Text style={dynamicStyles.mealTypeLabel}>
                      {mealType.icon} {mealType.label}
                    </Text>
                    {slotMeals.length ? slotMeals.map(meal => (
                      <View key={meal.id} style={dynamicStyles.mealContent}>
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
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.delete')}
                          onPress={() => confirmDelete(meal.title, () => deleteMeal(meal.id))}>
                          <Ionicons name="trash-outline" size={20} color={theme.error} />
                        </TouchableOpacity>
                      </View>
                    )) : (
                      <TouchableOpacity 
                        style={dynamicStyles.addMealButton}
                        onPress={() => {
                          setSelectedDayForMeal(dayIndex);
                          setSelectedMealTypeForSelection(mealType.key);
                          setShowMealSelectionModal(true);
                        }}
                      >
                        <Ionicons name="add-circle-outline" size={20} color={theme.primary} />
                        <Text style={dynamicStyles.addMealText}>{t('mealPlan.addMeal')}</Text>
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
      <LocalizedModal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={closeMealForm}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <View style={dynamicStyles.modalHeader}>
              <Text style={dynamicStyles.modalTitle}>
                {editingMeal ? t('mealPlan.editMeal') : t('mealPlan.addMeal')}
              </Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.cancel')}
                onPress={closeMealForm}>
                <Ionicons name="close" size={28} color={theme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={dynamicStyles.label}>{t('weeklyReview.day')}</Text>
              <Text style={dynamicStyles.selectedDay}>{dayNames[selectedDay]}</Text>

              <Text style={dynamicStyles.label}>{t('mealPlan.mealType')}</Text>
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

              <Text style={dynamicStyles.label}>{t('tasks.title_field')}</Text>
              <TextInput
                style={dynamicStyles.input}
                placeholder={t('mealPlan.exampleTitle')}
                placeholderTextColor={theme.textSecondary}
                value={mealTitle}
                onChangeText={setMealTitle}
              />

              <Text style={dynamicStyles.label}>{t('mealPlan.description')}</Text>
              <TextInput
                style={[dynamicStyles.input, dynamicStyles.textArea]}
                placeholder={t('mealPlan.description')}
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
                    <Text style={dynamicStyles.recurringLabel}>{t('mealPlan.repeatWeekly')}</Text>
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
                      {t('mealPlan.repeatHint')}
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity style={dynamicStyles.saveButton} onPress={handleAddMeal}>
                <Text style={dynamicStyles.saveButtonText}>
                  {t(editingMeal ? 'common.save' : 'common.add')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </LocalizedModal>

      {/* Copy Week Modal */}
      <LocalizedModal
        visible={showCopyWeekModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCopyWeekModal(false)}
      >
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContent}>
            <View style={dynamicStyles.modalHeader}>
              <Text style={dynamicStyles.modalTitle}>{t('mealPlan.copyWeek')}</Text>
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
                onPress={() => chooseCopyMode('from')}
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
                  {t('mealPlan.copyHere')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  dynamicStyles.copyModeButton,
                  copyMode === 'to' && dynamicStyles.copyModeButtonActive,
                ]}
                onPress={() => chooseCopyMode('to')}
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
                  {t('mealPlan.copyElsewhere')}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={dynamicStyles.label}>
              {copyMode === 'from' ? t('mealPlan.sourceWeek') : t('mealPlan.destinationWeek')}
            </Text>
            
            <ScrollView style={{ maxHeight: 200 }}>
              {[-4, -3, -2, -1, 1, 2, 3, 4].map(delta => currentWeekOffset + delta).map(offset => (
                <TouchableOpacity
                  key={offset}
                  style={[
                    dynamicStyles.weekOption,
                    copyWeekOffset === offset && dynamicStyles.weekOptionSelected,
                  ]}
                  onPress={() => setCopyWeekOffset(offset)}
                >
                  <Text
                    style={[
                      dynamicStyles.weekOptionDate,
                      copyWeekOffset === offset && dynamicStyles.weekOptionTextSelected,
                    ]}
                  >
                    {formatWeekDate(getWeekStartDate(offset))}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity 
              style={dynamicStyles.saveButton} 
              onPress={handleCopyWeek}
            >
              <Text style={dynamicStyles.saveButtonText}>
                {copyMode === 'from' ? t('mealPlan.copyHere') : t('mealPlan.copyElsewhere')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </LocalizedModal>

      {/* Meal Selection Modal */}
      <MealSelectionModal
        visible={showMealSelectionModal}
        mealType={selectedMealTypeForSelection}
        onClose={() => setShowMealSelectionModal(false)}
        onSelectMeal={handleSelectMealFromTemplate}
        onManualEntry={() => openManualMeal(selectedDayForMeal, selectedMealTypeForSelection)}
      />
      <ShoppingListGenerator visible={showShopping} weekStartDate={weekStartDate} onClose={() => setShowShopping(false)} />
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
    headerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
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

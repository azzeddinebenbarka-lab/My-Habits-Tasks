import { lavenderAction, lavenderCard, lavenderTheme } from '../theme/lavender';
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
import Svg, { Circle } from 'react-native-svg';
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
  const { theme: appTheme, isDark } = useTheme();
  const theme = lavenderTheme(appTheme, isDark);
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
  const [visibleDay, setVisibleDay] = useState(() => (new Date().getDay() + 6) % 7);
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
      setVisibleDay((selected.getDay() + 6) % 7);
      selected.setDate(selected.getDate() - (selected.getDay() + 6) % 7);
      const origin = Date.parse(getWeekStartDate());
      const target = Date.parse(formatDate(selected));
      setCurrentWeekOffset(Math.round((target - origin) / (7 * 86400000)));
    }
    navigation.setParams({ date: undefined });
  }, [calendarDate, navigation]);

  const weekStartDate = getWeekStartDate(currentWeekOffset);
  const locale = t('common.locale');
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${weekStartDate}T12:00:00`);
    date.setDate(date.getDate() + index);
    return date;
  });
  const plannedDays = new Set(meals.map(meal => meal.day_of_week)).size;
  const ringLength = 2 * Math.PI * 31;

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
  const mealIcons = { breakfast: '🥐', lunch: '🥗', dinner: '🍲', snack: '🍎' };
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
    <SafeAreaView style={dynamicStyles.container} edges={['bottom']}>
      <View style={dynamicStyles.header}>
        <DrawerMenuButton />
        <View style={{ flex: 1 }}>
          <Text style={dynamicStyles.title}>{t('mealPlan.title')}</Text>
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
        <View style={dynamicStyles.weekNavigation}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.previous')}
            style={dynamicStyles.weekNavButton} onPress={() => setCurrentWeekOffset(value => value - 1)}>
            <DirectionalIcon name="chevron-back" size={22} color={theme.primary} />
          </TouchableOpacity>
          <View style={dynamicStyles.weekInfo}>
            <Ionicons name="calendar-outline" size={19} color={theme.primary} />
            <Text style={dynamicStyles.subtitle}>{t('mealPlan.weekOf', { date: formatWeekDate(weekStartDate) })}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.next')}
            style={dynamicStyles.weekNavButton} onPress={() => setCurrentWeekOffset(value => value + 1)}>
            <DirectionalIcon name="chevron-forward" size={22} color={theme.primary} />
          </TouchableOpacity>
        </View>
        <View style={dynamicStyles.weekSummary}>
          <View style={dynamicStyles.mealRing}>
            <Svg width={76} height={76} viewBox="0 0 76 76" style={StyleSheet.absoluteFill} accessible={false}>
              <Circle cx={38} cy={38} r={31} stroke={theme.border} strokeWidth={5} fill="none" />
              {plannedDays > 0 && <Circle cx={38} cy={38} r={31} stroke={theme.primary} strokeWidth={5}
                fill="none" strokeLinecap="round" rotation={-90} origin="38,38"
                strokeDasharray={[ringLength, ringLength]} strokeDashoffset={ringLength * (1 - plannedDays / 7)} />}
            </Svg>
            <Ionicons name="restaurant-outline" size={19} color={theme.primary} />
            <Text style={dynamicStyles.mealCount}>{meals.length.toLocaleString(locale)}</Text>
          </View>
          <View style={dynamicStyles.summaryDetails}>
            <Text style={dynamicStyles.dayName}>{t('mealPlan.plannedMeals')}</Text>
            <Text style={dynamicStyles.subtitle}>{t('mealPlan.plannedDays', { count: plannedDays.toLocaleString(locale) })}</Text>
          </View>
        </View>
        <View style={dynamicStyles.dayStrip}>
          {dates.map((date, index) => {
            const selected = index === visibleDay;
            return (
              <TouchableOpacity key={index} accessibilityRole="tab" accessibilityState={{ selected }}
                accessibilityLabel={date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                onPress={() => setVisibleDay(index)} style={[dynamicStyles.dayChip, selected && dynamicStyles.dayChipSelected]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[dynamicStyles.dayChipText, selected && dynamicStyles.dayChipTextSelected]}>
                  {date.toLocaleDateString(locale, { weekday: 'short' })}
                </Text>
                <Text style={[dynamicStyles.dayChipText, selected && dynamicStyles.dayChipTextSelected]}>
                  {date.getDate().toLocaleString(locale)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        {dayNames.map((dayName, dayIndex) => {
          if (dayIndex !== visibleDay) return null;
          const dayMeals = getMealsForDay(dayIndex);
          
          return (
            <View key={dayIndex} style={dynamicStyles.dayCard}>
              <View style={dynamicStyles.dayHeader}>
                <View style={dynamicStyles.weekInfo}>
                  <Ionicons name="calendar-outline" size={19} color={theme.primary} />
                  <Text style={dynamicStyles.dayName}>{dates[dayIndex].toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short' })}</Text>
                </View>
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
        <TouchableOpacity accessibilityRole="button" style={dynamicStyles.addDayMeal}
          onPress={() => handleQuickAddMeal(visibleDay)}>
          <Ionicons name="add" size={22} color={theme.primary} />
          <Text style={dynamicStyles.addMealText}>{t('mealPlan.addMeal')}</Text>
        </TouchableOpacity>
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
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingTop: 12,
      paddingBottom: 8,
      borderBottomWidth: 1,
      borderBottomColor: theme.border + '20',
    },
    weekNavigation: {
      ...lavenderCard,
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 13,
      marginTop: 6,
      gap: 5,
      backgroundColor: theme.cardBackground,
      borderRadius: 15,
    },
    weekNavButton: {
      padding: 11,
      borderRadius: 8,
      backgroundColor: theme.primary + '15',
    },
    weekInfo: {
      flex: 1,
      flexDirection: 'row',
      gap: 5,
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
      marginHorizontal: 13,
      marginVertical: 8,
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
      ...lavenderCard,
      marginBottom: 7,
      padding: 10,
      borderRadius: 14,
      backgroundColor: theme.cardBackground,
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
      fontWeight: '700',
    },
    weekSummary: {
      ...lavenderCard, marginHorizontal: 13, marginTop: 10, backgroundColor: theme.cardBackground,
      borderRadius: 17, padding: 11, flexDirection: 'row', alignItems: 'center', gap: 13,
    },
    mealRing: { width: 76, height: 76, alignItems: 'center', justifyContent: 'center', gap: 1 },
    mealCount: { color: theme.text, fontSize: 20, fontWeight: '800' },
    summaryDetails: { flex: 1, minWidth: 0 },
    dayStrip: { margin: 13, padding: 4, flexDirection: 'row', gap: 2, borderRadius: 15, backgroundColor: theme.cardBackground },
    dayChip: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 11, padding: 2 },
    dayChipSelected: { backgroundColor: lavenderAction },
    dayChipText: { color: theme.text, fontSize: 11, fontWeight: '700' },
    dayChipTextSelected: { color: '#FFF' },
    addDayMeal: {
      marginHorizontal: 13, marginBottom: 20, minHeight: 44, flexDirection: 'row',
      alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 18, backgroundColor: theme.border,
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

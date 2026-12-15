import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  Switch,

  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { typography } from '../theme';
import { createTask, getDb, getAllCategories, getSavedTaskTitles, createCategory, updateCategory, deleteCategory } from '../database';
import { generateId, formatDate, formatTime } from '../utils';
import { addTaskMonths, getTaskOccurrenceDates, localTaskDate, MAX_TASK_OCCURRENCES, type CustomTaskSchedule, type TaskInterval } from '../utils/taskSchedule';
import { RootStackParamList } from '../navigation';
import { Category } from '../types';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { taskCategoryLabel } from '../i18n/defaultLabels';

type RouteProps = RouteProp<RootStackParamList, 'NewTask'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'NewTask'>;

const DURATIONS = [15, 30, 45, 60, 90, 120];

export default function NewTaskScreen() {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavigationProp>();
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const WEEK_DAYS = [
    t('weekDaysShort.mon'),
    t('weekDaysShort.tue'),
    t('weekDaysShort.wed'),
    t('weekDaysShort.thu'),
    t('weekDaysShort.fri'),
    t('weekDaysShort.sat'),
    t('weekDaysShort.sun')
  ];
  const initialDate = localTaskDate(route.params?.date || formatDate(new Date()));
  const startDate = Number.isFinite(initialDate.getTime()) ? initialDate : new Date();

  const [title, setTitle] = useState('');
  const [showSavedTitles, setShowSavedTitles] = useState(false);
  const [savedTitles, setSavedTitles] = useState<string[]>([]);
  const [titleSearch, setTitleSearch] = useState('');
  const [date, setDate] = useState(startDate);
  const [time, setTime] = useState(new Date());
  const [duration, setDuration] = useState(45);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeatInterval, setRepeatInterval] = useState<TaskInterval>('daily');
  const [repeatEndDate, setRepeatEndDate] = useState(() => addTaskMonths(startDate, 3));
  const [showRepeatEndDatePicker, setShowRepeatEndDatePicker] = useState(false);
  const [repeat, setRepeat] = useState<CustomTaskSchedule>('none');
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const needsEndDate = isRepeating || repeat === 'daily' || repeat === 'weekly';
  const occurrenceDates = useMemo(() => getTaskOccurrenceDates(date, repeatEndDate, isRepeating
    ? { mode: 'interval', interval: repeatInterval }
    : { mode: 'custom', preset: repeat, days: selectedDays }),
    [date, repeatEndDate, isRepeating, repeatInterval, repeat, selectedDays]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState(() => new Date(time));
  const [reminderDayOffset, setReminderDayOffset] = useState(0);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const reminderLead = useRef<number | null>(0);
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showManageCategoriesModal, setShowManageCategoriesModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('📁');
  const [newCategoryColor, setNewCategoryColor] = useState('#3B82F6');

  const [categories, setCategories] = useState<any[]>([]);

  const CATEGORY_ICONS = [
    '📁', '💼', '🎯', '💡', '🏠', '🎨', '⚡', '🔥', '✨', '🌟',
    '🎓', '❤️', '🏃', '🍎', '💻', '🎵', '📚', '🌍', '🚀', '⭐',
    '💪', '🧘', '📝', '🏆', '💰', '🎁', '🔔', '📱', '☀️', '🌙',
    '🎮', '📷', '🎬', '🎪', '🧠', '💚', '🎉', '🔑', '📊', '🎤',
  ];
  const CATEGORY_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];

  useFocusEffect(
    useCallback(() => {
      setCategories(getAllCategories());
    }, [])
  );

  useEffect(() => {
    if (showManageCategoriesModal) {
      setCategories(getAllCategories());
    }
  }, [showManageCategoriesModal]);

  const openSavedTitles = () => {
    try {
      const titles = getSavedTaskTitles();
      setSavedTitles(titles.sort((a, b) => a.localeCompare(b, language)));
      setTitleSearch('');
      Keyboard.dismiss();
      setShowSavedTitles(true);
    } catch {
      Alert.alert(t('common.error'), t('newTask.savedTitlesError'));
    }
  };

  const handleCreateCategory = () => {
    if (!newCategoryName.trim()) {
      Alert.alert(t('common.error'), t('newTask.categoryNameRequired'));
      return;
    }

    const categoryId = generateId('cat_');
    try {
      createCategory({
        id: categoryId,
        name: newCategoryName.trim(),
        icon: newCategoryIcon,
        color: newCategoryColor,
      });
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }

    setCategories(getAllCategories());
    setSelectedCategory(categoryId);
    setShowCategoryModal(false);
    setNewCategoryName('');
    setNewCategoryIcon('📁');
    setNewCategoryColor('#3B82F6');
  };

  const handleEditCategory = (category: Category) => {
    setEditingCategory(category);
    setNewCategoryName(category.name);
    setNewCategoryIcon(category.icon);
    setNewCategoryColor(category.color);
    setShowManageCategoriesModal(false);
    setShowCategoryModal(true);
  };

  const handleUpdateCategory = () => {
    if (!editingCategory || !newCategoryName.trim()) {
      Alert.alert(t('common.error'), t('newTask.categoryNameRequired'));
      return;
    }

    try {
      updateCategory(editingCategory.id, {
        name: newCategoryName.trim(),
        icon: newCategoryIcon,
        color: newCategoryColor,
      });
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }

    setCategories(getAllCategories());
    setShowCategoryModal(false);
    setEditingCategory(null);
    setNewCategoryName('');
    setNewCategoryIcon('📁');
    setNewCategoryColor('#3B82F6');
  };

  const handleDeleteCategory = (categoryId: string) => {
    Alert.alert(
      t('common.confirm'),
      t('newTask.deleteCategoryConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteCategory(categoryId);
            setCategories(getAllCategories());
            if (selectedCategory === categoryId) {
              setSelectedCategory(null);
            }
          },
        },
      ]
    );
  };

  const toggleDay = (day: number) => {
    setRepeat('weekly');
    setSelectedDays(days => days.includes(day) ? days.filter(value => value !== day) : [...days, day]);
  };

  const updateReminderFromTime = (taskTime: Date, minutes: number) => {
    const reminder = new Date(taskTime);
    reminder.setMinutes(reminder.getMinutes() - minutes);
    setReminderTime(reminder);
    setReminderDayOffset(formatDate(reminder) === formatDate(taskTime) ? 0 : -1);
  };

  const setReminderMinutesBefore = (minutes: number) => {
    reminderLead.current = minutes;
    updateReminderFromTime(time, minutes);
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!title.trim()) {
      Alert.alert(t('common.error'), t('tasks.enterTitle'));
      return;
    }

    if (!selectedCategory) {
      Alert.alert(t('common.error'), t('tasks.selectCategory'));
      return;
    }

    if (!isRepeating && repeat === 'weekly' && selectedDays.length === 0) {
      Alert.alert(t('common.error'), t('newTask.selectWeekdays'));
      return;
    }
    if (occurrenceDates.length > MAX_TASK_OCCURRENCES) {
      Alert.alert(t('common.error'), t('newTask.tooManyOccurrences', { count: MAX_TASK_OCCURRENCES }));
      return;
    }
    const tasks: Parameters<typeof createTask>[0][] = occurrenceDates.map(due_date => ({
      id: generateId('task_'),
      title: title.trim(),
      due_date,
      due_time: formatTime(time),
      duration,
      priority: 0,
      status: 'pending',
      category_id: selectedCategory,
      repeat: isRepeating ? repeatInterval : repeat === 'weekly' || repeat === 'daily' ? repeat : 'none',
      repeat_days: !isRepeating && repeat === 'weekly'
        ? selectedDays.map(day => WEEK_DAYS[(day + 6) % 7]) : undefined,
      reminder_enabled: reminderEnabled,
      reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
      reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
    }));

    if (tasks.length === 0) {
      Alert.alert(t('common.error'), t('tasks.noOccurrences'));
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const seriesId = tasks.length > 1 ? generateId('series_') : undefined;
      getDb().withTransactionSync(() => {
        for (const task of tasks) createTask({ ...task, series_id: seriesId });
      });
    } catch (error) {
      savingRef.current = false;
      setSaving(false);
      Alert.alert(t('common.error'), String(error));
      return;
    }

    let reminderFailed = false;
    for (const task of tasks) {
      const reminder = getTaskReminderDate(task);
      if (reminder && reminder.getTime() > Date.now()) {
        const scheduled = await syncTaskReminder(task).catch(() => false);
        if (!scheduled) reminderFailed = true;
      }
    }
    if (reminderFailed) Alert.alert(t('tasks.reminder'), t('tasks.reminderSchedulingFailed'));
    navigation.goBack();
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <DrawerMenuButton disabled={saving} />
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: saving }}
          disabled={saving} onPress={() => navigation.goBack()}>
          <Text style={dynamicStyles.cancelButton}>{t('newTask.cancel')}</Text>
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>{t('newTask.title')}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: saving, busy: saving }}
          onPress={handleSave} disabled={saving}>
          <Text style={dynamicStyles.addButton}>{t(saving ? 'newTask.saving' : 'newTask.add')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Title Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.title_field')}</Text>
          <View style={dynamicStyles.titleInputContainer}>
            <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.titleInputIcon} />
            <TextInput
              accessibilityLabel={t('tasks.title_field')}
              style={dynamicStyles.titleInputField}
              placeholder={t('newTask.titlePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={title}
              onChangeText={setTitle}
            />
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: showSavedTitles }}
            style={dynamicStyles.savedTitlesButton} onPress={openSavedTitles}>
            <Ionicons name="list-outline" size={20} color={theme.primary} />
            <Text style={dynamicStyles.savedTitlesLabel}>{t('newTask.savedTitles')}</Text>
            <Ionicons name="chevron-down" size={18} color={theme.primary} />
          </TouchableOpacity>
        </View>

        {/* When Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.when')}</Text>

          {/* Time Picker */}
          <TouchableOpacity
            style={dynamicStyles.pickerButton}
            onPress={() => setShowTimePicker(true)}
          >
            <Ionicons name="time" size={24} color={theme.primary} />
            <Text style={dynamicStyles.pickerText}>
              {formatTime(time)} – {formatTime(new Date(time.getTime() + duration * 60000))}
            </Text>
          </TouchableOpacity>

          {showTimePicker && (
            <DateTimePicker
              value={time}
              mode="time"
              is24Hour
              onChange={(event, selectedTime) => {
                setShowTimePicker(Platform.OS === 'ios');
                if (selectedTime) {
                  setTime(selectedTime);
                  if (reminderLead.current !== null) updateReminderFromTime(selectedTime, reminderLead.current);
                }
              }}
            />
          )}

          {/* Date Picker */}
          <TouchableOpacity
            style={dynamicStyles.pickerButton}
            onPress={() => setShowDatePicker(true)}
          >
            <Ionicons name="calendar" size={24} color={theme.primary} />
            <Text style={dynamicStyles.pickerText}>
              {date.toLocaleDateString(language, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </TouchableOpacity>

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              onChange={(event, selectedDate) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (selectedDate) {
                  setDate(selectedDate);
                  if (formatDate(selectedDate) > formatDate(repeatEndDate)) {
                    setRepeatEndDate(addTaskMonths(selectedDate, 3));
                  }
                }
              }}
            />
          )}
        </View>

        {/* Duration Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.sectionHeader}>
            <Text style={dynamicStyles.sectionTitle}>{t('tasks.howLong')}</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={dynamicStyles.durationScrollContainer}
          >
            {DURATIONS.map(d => (
              <TouchableOpacity
                key={d}
                style={[dynamicStyles.durationButton, duration === d && dynamicStyles.durationButtonSelected]}
                onPress={() => setDuration(d)}
              >
                <Text
                  style={[dynamicStyles.durationText, duration === d && dynamicStyles.durationTextSelected]}
                >
                  {d}m
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Repeat Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.sectionHeader}>
            <Text style={dynamicStyles.sectionTitle}>{t('tasks.repeat')}</Text>
            <Switch
              value={isRepeating}
              accessibilityLabel={t('tasks.repeat')}
              onValueChange={setIsRepeating}
              trackColor={{ false: theme.border, true: theme.primary + '50' }}
              thumbColor={isRepeating ? theme.primary : theme.textSecondary}
            />
          </View>
          
          {isRepeating && (
            <View style={dynamicStyles.repeatIntervalContainer}>
              {([
                ['daily', 'newTask.everyDay', 'today-outline'],
                ['fifteenDays', 'newTask.everyFifteenDays', 'calendar-outline'],
                ['monthly', 'newTask.everyMonth', 'calendar'],
                ['threeMonths', 'newTask.everyThreeMonths', 'calendar-number-outline'],
              ] as const).map(([value, label, icon]) => {
                const selected = repeatInterval === value;
                return (
                  <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected }}
                    style={[dynamicStyles.repeatIntervalButton, selected && dynamicStyles.repeatIntervalButtonActive]}
                    onPress={() => setRepeatInterval(value)}>
                    <Ionicons name={icon} size={20} color={selected ? '#FFF' : theme.text} />
                    <Text style={[dynamicStyles.repeatIntervalText, selected && dynamicStyles.repeatIntervalTextActive]}>
                      {t(label)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {!isRepeating && (
          <View style={dynamicStyles.section}>
            <Text style={dynamicStyles.sectionTitle}>{t('newTask.customSchedule')}</Text>
            <View style={dynamicStyles.repeatOptions}>
              {([
                ['none', 'newTask.singleOccurrence'],
                ['thisWeek', 'tasks.thisWeek'],
                ['fifteenDays', 'tasks.fifteenDays'],
                ['oneMonth', 'tasks.oneMonth'],
                ['daily', 'tasks.allDays'],
              ] as const).map(([value, label]) => {
                const selected = repeat === value;
                return (
                  <TouchableOpacity key={value} accessibilityRole="button" accessibilityState={{ selected }}
                    style={[dynamicStyles.repeatOption, selected && dynamicStyles.repeatOptionActive]}
                    onPress={() => setRepeat(value)}>
                    <Text style={[dynamicStyles.repeatOptionText, selected && dynamicStyles.repeatOptionTextActive]}>
                      {t(label)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={dynamicStyles.scheduleHint}>{t('newTask.selectWeekdays')}</Text>
            <View style={dynamicStyles.daysContainer}>
              {WEEK_DAYS.map((day, index) => {
                const weekday = (index + 1) % 7;
                const checked = repeat === 'weekly' && selectedDays.includes(weekday);
                return (
                  <TouchableOpacity key={weekday} accessibilityRole="checkbox" accessibilityState={{ checked }}
                    style={[dynamicStyles.dayButton, checked && dynamicStyles.dayButtonSelected]}
                    onPress={() => toggleDay(weekday)}>
                    <Text style={[dynamicStyles.dayText, checked && dynamicStyles.dayTextSelected]}>{day}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {needsEndDate && (
          <View style={dynamicStyles.section}>
            <Text style={dynamicStyles.sectionTitle}>{t('newTask.repeatEndDate')}</Text>
            <TouchableOpacity accessibilityRole="button" style={dynamicStyles.pickerButton}
              onPress={() => setShowRepeatEndDatePicker(true)}>
              <Ionicons name="calendar-outline" size={22} color={theme.primary} />
              <Text style={dynamicStyles.pickerText}>
                {repeatEndDate.toLocaleDateString(language, { day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
            </TouchableOpacity>
            {showRepeatEndDatePicker && (
              <DateTimePicker value={repeatEndDate} mode="date" minimumDate={date}
                onChange={(_event, selectedDate) => {
                  setShowRepeatEndDatePicker(Platform.OS === 'ios');
                  if (selectedDate) setRepeatEndDate(selectedDate);
                }}
              />
            )}
          </View>
        )}

        {(isRepeating || repeat !== 'none') && (
          <Text style={dynamicStyles.scheduleSummary}>
            {occurrenceDates.length > MAX_TASK_OCCURRENCES
              ? t('newTask.tooManyOccurrences', { count: MAX_TASK_OCCURRENCES })
              : t('newTask.occurrenceCount', { count: occurrenceDates.length })}
          </Text>
        )}

        {/* Category Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.sectionHeader}>
            <Text style={[dynamicStyles.sectionTitle, { marginBottom: 0 }]}>{t('tasks.category')}</Text>
            <TouchableOpacity
              onPress={() => setShowManageCategoriesModal(true)}
              style={dynamicStyles.clearButton}
            >
              <Ionicons name="settings-outline" size={24} color={theme.primary} />
            </TouchableOpacity>
          </View>
          <ScrollView 
            showsVerticalScrollIndicator={false}
            style={dynamicStyles.categoryScrollView}
            nestedScrollEnabled={true}
          >
            <View style={dynamicStyles.categoryContainer}>
              {categories.map(cat => (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    dynamicStyles.categoryButton,
                    { borderColor: cat.color },
                    selectedCategory === cat.id && { backgroundColor: cat.color + '30' },
                  ]}
                  onPress={() => setSelectedCategory(cat.id)}
                >
                  <Text style={dynamicStyles.categoryIcon}>{cat.icon}</Text>
                  <Text style={dynamicStyles.categoryName}>{taskCategoryLabel(cat)}</Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                style={dynamicStyles.addCategoryButton}
                onPress={() => setShowCategoryModal(true)}
              >
                <Ionicons name="add" size={24} color={theme.primary} />
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>

        {/* Quick Add Category Modal */}
        <LocalizedModal
          visible={showCategoryModal}
          transparent
          animationType="fade"
          onRequestClose={() => {
            setShowCategoryModal(false);
            setEditingCategory(null);
            setNewCategoryName('');
            setNewCategoryIcon('📁');
            setNewCategoryColor('#3B82F6');
          }}
        >
          <View style={dynamicStyles.modalOverlay}>
            <View style={dynamicStyles.modalContent}>
              <Text style={dynamicStyles.modalTitle}>
                {t(editingCategory ? 'newTask.editCategory' : 'newTask.newCategory')}
              </Text>
              
              <View style={dynamicStyles.modalInputContainer}>
                <Ionicons name="folder-outline" size={20} color={theme.textSecondary} style={dynamicStyles.modalInputIcon} />
                <TextInput
                  style={dynamicStyles.modalInputField}
                  placeholder={t('newTask.categoryName')}
                  placeholderTextColor={theme.textSecondary}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                />
              </View>

              <Text style={dynamicStyles.modalLabel}>{t('newTask.categoryIcon')}</Text>
              <ScrollView 
                style={dynamicStyles.iconScrollView}
                showsVerticalScrollIndicator={false}
              >
                <View style={dynamicStyles.iconGrid}>
                  {CATEGORY_ICONS.map(icon => (
                    <TouchableOpacity
                      key={icon}
                      style={[
                        dynamicStyles.iconOption,
                        newCategoryIcon === icon && dynamicStyles.iconOptionSelected
                      ]}
                      onPress={() => setNewCategoryIcon(icon)}
                    >
                      <Text style={dynamicStyles.iconOptionText}>{icon}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={dynamicStyles.modalLabel}>{t('newTask.categoryColor')}</Text>
              <View style={dynamicStyles.colorGrid}>
                {CATEGORY_COLORS.map(color => (
                  <TouchableOpacity
                    key={color}
                    style={[
                      dynamicStyles.colorOption,
                      { backgroundColor: color },
                      newCategoryColor === color && dynamicStyles.colorOptionSelected
                    ]}
                    onPress={() => setNewCategoryColor(color)}
                  />
                ))}
              </View>

              <View style={dynamicStyles.modalButtons}>
                <TouchableOpacity
                  style={[dynamicStyles.modalButton, dynamicStyles.modalCancelButton]}
                  onPress={() => {
                    setShowCategoryModal(false);
                    setEditingCategory(null);
                    setNewCategoryName('');
                    setNewCategoryIcon('📁');
                    setNewCategoryColor('#3B82F6');
                  }}
                >
                  <Text style={dynamicStyles.modalCancelText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[dynamicStyles.modalButton, dynamicStyles.modalCreateButton]}
                  onPress={editingCategory ? handleUpdateCategory : handleCreateCategory}
                >
                  <Text style={dynamicStyles.modalCreateText}>
                    {editingCategory ? t('common.save') : t('common.add')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </LocalizedModal>

        {/* Manage Categories Modal */}
        <LocalizedModal
          visible={showManageCategoriesModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowManageCategoriesModal(false)}
        >
          <View style={[dynamicStyles.modalOverlay, { justifyContent: 'flex-end' }]}>
            <View style={[dynamicStyles.modalContent, { width: '100%', maxWidth: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxHeight: '90%', minHeight: '60%' }]}>
              <View style={dynamicStyles.modalHeader}>
                <Text style={dynamicStyles.modalTitle}>{t('newTask.manageCategories')}</Text>
                <TouchableOpacity onPress={() => setShowManageCategoriesModal(false)}>
                  <Ionicons name="close" size={28} color={theme.text} />
                </TouchableOpacity>
              </View>
              
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 10 }}>
                {categories.length === 0 ? (
                  <View style={dynamicStyles.emptyCategories}>
                    <Ionicons name="folder-open-outline" size={48} color={theme.textSecondary} />
                    <Text style={dynamicStyles.emptyCategoriesText}>{t('newTask.noCategories')}</Text>
                  </View>
                ) : (
                  categories.map(cat => (
                    <View key={cat.id} style={dynamicStyles.categoryListItem}>
                      <View style={[dynamicStyles.categoryListIcon, { backgroundColor: cat.color + '20' }]}>
                        <Text style={{ fontSize: 24 }}>{cat.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={dynamicStyles.categoryListName}>{taskCategoryLabel(cat)}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleEditCategory(cat)}
                        style={dynamicStyles.categoryActionButton}
                      >
                        <Ionicons name="pencil" size={20} color={theme.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleDeleteCategory(cat.id)}
                        style={dynamicStyles.categoryActionButton}
                      >
                        <Ionicons name="trash-outline" size={20} color={theme.error} />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </ScrollView>

              <TouchableOpacity
                style={dynamicStyles.addNewCategoryButton}
                onPress={() => {
                  setShowManageCategoriesModal(false);
                  setShowCategoryModal(true);
                }}
              >
                <Ionicons name="add-circle" size={24} color={theme.primary} />
                <Text style={dynamicStyles.addNewCategoryText}>{t('newTask.newCategory')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </LocalizedModal>

        {/* Reminder Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.reminderHeader}>
            <View style={dynamicStyles.reminderInfo}>
              <Ionicons name="notifications" size={24} color={theme.primary} />
              <Text style={[dynamicStyles.sectionTitle, { marginStart: 12 }]}>{t('tasks.reminder')}</Text>
            </View>
            <Switch
              value={reminderEnabled}
              accessibilityLabel={t('tasks.reminder')}
              onValueChange={setReminderEnabled}
              trackColor={{ false: theme.border, true: theme.primary + '50' }}
              thumbColor={reminderEnabled ? theme.primary : theme.textSecondary}
            />
          </View>

          {reminderEnabled && (
            <>
              <TouchableOpacity
                style={dynamicStyles.pickerButton}
                onPress={() => setShowReminderPicker(true)}
              >
                <Ionicons name="alarm" size={24} color={theme.primary} />
                <Text style={dynamicStyles.pickerText}>
                  {t('tasks.remindMeAt')} {formatTime(reminderTime)}{reminderDayOffset === -1 ? ` (${t('tasks.previousDay')})` : ''}
                </Text>
              </TouchableOpacity>
              
              <View style={dynamicStyles.reminderOptions}>
                <TouchableOpacity 
                  style={dynamicStyles.reminderOptionButton}
                  onPress={() => setReminderMinutesBefore(5)}
                >
                  <Text style={dynamicStyles.reminderOptionText}>5 {t('focus.minutes')}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={dynamicStyles.reminderOptionButton}
                  onPress={() => setReminderMinutesBefore(15)}
                >
                  <Text style={dynamicStyles.reminderOptionText}>15 {t('focus.minutes')}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={dynamicStyles.reminderOptionButton}
                  onPress={() => setReminderMinutesBefore(30)}
                >
                  <Text style={dynamicStyles.reminderOptionText}>30 {t('focus.minutes')}</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={dynamicStyles.reminderOptionButton}
                  onPress={() => setReminderMinutesBefore(60)}
                >
                  <Text style={dynamicStyles.reminderOptionText}>1h</Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {showReminderPicker && (
            <DateTimePicker
              value={reminderTime}
              mode="time"
              is24Hour
              onChange={(event, selectedTime) => {
                setShowReminderPicker(Platform.OS === 'ios');
                if (selectedTime) {
                  reminderLead.current = null;
                  setReminderTime(selectedTime);
                  setReminderDayOffset(0);
                }
              }}
            />
          )}
        </View>
      </ScrollView>
      <LocalizedModal visible={showSavedTitles} transparent animationType="slide"
        onRequestClose={() => setShowSavedTitles(false)}>
        <View style={dynamicStyles.modalOverlay}>
          <View accessibilityViewIsModal style={[dynamicStyles.modalContent, dynamicStyles.savedTitlesModal]}>
            <Text accessibilityRole="header" style={dynamicStyles.modalTitle}>{t('newTask.savedTitles')}</Text>
            <TextInput value={titleSearch} onChangeText={setTitleSearch}
              accessibilityLabel={t('newTask.searchSavedTitles')} placeholder={t('newTask.searchSavedTitles')}
              placeholderTextColor={theme.textSecondary} autoCorrect={false} style={dynamicStyles.titleInput} />
            <FlatList
              data={savedTitles.filter(value => value.toLocaleLowerCase(language).includes(titleSearch.trim().toLocaleLowerCase(language)))}
              keyExtractor={value => value}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={dynamicStyles.savedTitlesEmpty}>
                {t(savedTitles.length ? 'newTask.noMatchingTitles' : 'newTask.noSavedTitles')}
              </Text>}
              renderItem={({ item }) => (
                <TouchableOpacity accessibilityRole="button" style={dynamicStyles.savedTitleRow} onPress={() => {
                  setTitle(item);
                  setShowSavedTitles(false);
                }}>
                  <Text style={dynamicStyles.pickerText}>{item}</Text>
                </TouchableOpacity>
              )}
            />
            <TouchableOpacity accessibilityRole="button" style={dynamicStyles.savedTitlesButton}
              onPress={() => setShowSavedTitles(false)}>
              <Text style={dynamicStyles.savedTitlesLabel}>{t('common.cancel')}</Text>
            </TouchableOpacity>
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
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.border,
  },
  cancelButton: {
    ...typography.body,
    color: theme.primary,
  },
  headerTitle: {
    flexShrink: 1,
    textAlign: 'center',
    ...typography.h4,
    color: theme.text,
  },
  addButton: {
    ...typography.bodyBold,
    color: theme.primary,
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.border,
  },
  sectionTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 15,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  clearButton: {
    padding: 4,
  },
  titleInput: {
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 15,
    ...typography.body,
    color: theme.text,
  },
  titleInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 15,
  },
  titleInputIcon: {
    marginEnd: 10,
  },
  titleInputField: {
    flex: 1,
    padding: 15,
    ...typography.body,
    color: theme.text,
  },
  savedTitlesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    gap: 8,
  },
  savedTitlesLabel: {
    ...typography.body,
    color: theme.primary,
  },
  savedTitlesModal: { height: '75%', gap: 8 },
  savedTitleRow: {
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.border,
  },
  savedTitlesEmpty: { color: theme.textSecondary, paddingVertical: 16 },
  pickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 15,
    marginBottom: 12,
    gap: 10,
  },
  pickerText: {
    ...typography.body,
    color: theme.text,
  },
  durationContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  durationScrollContainer: {
    gap: 10,
    paddingEnd: 20,
  },
  durationButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
  },
  durationButtonSelected: {
    backgroundColor: theme.primary,
  },
  durationText: {
    ...typography.body,
    color: theme.text,
  },
  durationTextSelected: {
    color: theme.text,
  },
  repeatSelector: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
  },
  repeatText: {
    ...typography.body,
    color: theme.text,
  },
  scheduleHint: { color: theme.textSecondary, marginTop: 14, marginBottom: 8 },
  scheduleSummary: { color: theme.textSecondary, paddingHorizontal: 20, paddingVertical: 10 },
  repeatOptions: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 8,
    paddingEnd: 10,
  },
  repeatOption: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    minWidth: 90,
  },
  repeatOptionActive: {
    backgroundColor: theme.primary + '20',
    borderColor: theme.primary,
  },
  repeatOptionText: {
    ...typography.body,
    color: theme.text,
    fontSize: 12,
  },
  repeatOptionTextActive: {
    color: theme.primary,
    fontWeight: '600',
  },
  repeatIntervalContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 12,
    marginBottom: 15,
  },
  repeatIntervalButton: {
    flex: 1,
    minWidth: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: theme.cardBackground,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  repeatIntervalButtonActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  repeatIntervalText: {
    ...typography.body,
    color: theme.text,
    fontSize: 14,
  },
  repeatIntervalTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  daysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dayButton: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
  },
  dayButtonSelected: {
    backgroundColor: theme.primary,
  },
  dayText: {
    ...typography.body,
    color: theme.text,
  },
  dayTextSelected: {
    color: theme.text,
  },
  categoryScrollView: {
    maxHeight: 270,
    marginTop: 10,
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  addCategoryButton: {
    width: 90,
    height: 80,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.primary,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.primary + '10',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: theme.cardBackground,
    borderRadius: 20,
    padding: 24,
    width: '85%',
    maxWidth: 400,
  },
  modalTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 20,
    textAlign: 'center',
  },
  modalInput: {
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 15,
    ...typography.body,
    color: theme.text,
    marginBottom: 20,
  },
  modalInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.background,
    borderRadius: 12,
    paddingHorizontal: 15,
    marginBottom: 20,
  },
  modalInputIcon: {
    marginEnd: 10,
  },
  modalInputField: {
    flex: 1,
    padding: 15,
    ...typography.body,
    color: theme.text,
  },
  modalLabel: {
    ...typography.bodyBold,
    color: theme.text,
    marginBottom: 12,
  },
  iconScrollView: {
    maxHeight: 200,
    marginBottom: 20,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  iconOption: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  iconOptionSelected: {
    borderColor: theme.primary,
    backgroundColor: theme.primary + '20',
  },
  iconOptionText: {
    fontSize: 24,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
  },
  colorOption: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
    borderWidth: 3,
    borderColor: 'transparent',
  },
  colorOptionSelected: {
    borderColor: theme.text,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalCancelButton: {
    backgroundColor: theme.border,
  },
  modalCreateButton: {
    backgroundColor: theme.primary,
  },
  modalCancelText: {
    ...typography.bodyBold,
    color: theme.text,
  },
  modalCreateText: {
    ...typography.bodyBold,
    color: '#fff',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  categoryListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: theme.background,
    borderRadius: 12,
    marginBottom: 10,
    gap: 12,
  },
  categoryListIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  categoryListName: {
    ...typography.bodyBold,
    color: theme.text,
  },
  categoryActionButton: {
    padding: 8,
  },
  emptyCategories: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyCategoriesText: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: 12,
  },
  addNewCategoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: theme.primary + '20',
    borderRadius: 12,
    marginTop: 12,
    gap: 8,
  },
  addNewCategoryText: {
    ...typography.bodyBold,
    color: theme.primary,
  },
  reminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  reminderInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reminderOptions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  reminderOptionButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  reminderOptionText: {
    ...typography.caption,
    color: theme.text,
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 2,
    gap: 8,
  },
  categoryIcon: {
    fontSize: 20,
  },
  categoryName: {
    ...typography.body,
    color: theme.text,
  },
});

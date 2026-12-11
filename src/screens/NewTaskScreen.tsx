import React, { useState, useEffect, useCallback } from 'react';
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
  Modal,
  Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, typography } from '../theme';
import { createTask, getDb, getAllCategories, getSavedTaskTitles, createCategory, updateCategory, deleteCategory } from '../database';
import { generateId, formatDate, formatTime } from '../utils';
import { RootStackParamList } from '../navigation';
import { Category } from '../types';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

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
  const initialDate = route.params?.date || formatDate(new Date());

  const [title, setTitle] = useState('');
  const [showSavedTitles, setShowSavedTitles] = useState(false);
  const [savedTitles, setSavedTitles] = useState<string[]>([]);
  const [titleSearch, setTitleSearch] = useState('');
  const [date, setDate] = useState(new Date(initialDate));
  const [time, setTime] = useState(new Date());
  const [duration, setDuration] = useState(45);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeatInterval, setRepeatInterval] = useState<'daily' | 'fifteenDays' | 'monthly' | 'threeMonths'>('daily');
  const [isInfiniteRepeat, setIsInfiniteRepeat] = useState(false);
  const [repeatEndDate, setRepeatEndDate] = useState(() => {
    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + 3); // Par défaut 3 mois
    return endDate;
  });
  const [showRepeatEndDatePicker, setShowRepeatEndDatePicker] = useState(false);
  const [repeat, setRepeat] = useState('none');
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState(new Date());
  const [reminderDayOffset, setReminderDayOffset] = useState(0);
  const [saving, setSaving] = useState(false);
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

  // Synchroniser le reminder avec l'heure de la tâche
  useEffect(() => {
    if (reminderEnabled) {
      // Copier l'heure de la tâche pour le rappel
      const newReminderTime = new Date(time);
      setReminderTime(newReminderTime);
      setReminderDayOffset(0);
    }
  }, [time, reminderEnabled]);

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
      Alert.alert(t('common.error'), 'Veuillez entrer un nom de catégorie');
      return;
    }

    const categoryId = generateId('cat_');
    createCategory({
      id: categoryId,
      name: newCategoryName.trim(),
      icon: newCategoryIcon,
      color: newCategoryColor,
    });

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
      Alert.alert(t('common.error'), 'Veuillez entrer un nom de catégorie');
      return;
    }

    updateCategory(editingCategory.id, {
      name: newCategoryName.trim(),
      icon: newCategoryIcon,
      color: newCategoryColor,
    });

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
      'Voulez-vous vraiment supprimer cette catégorie ?',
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

  const toggleDay = (day: string) => {
    if (selectedDays.includes(day)) {
      setSelectedDays(selectedDays.filter(d => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  const setReminderMinutesBefore = (minutes: number) => {
    const reminder = new Date(time);
    reminder.setMinutes(reminder.getMinutes() - minutes);
    setReminderTime(reminder);
    setReminderDayOffset(formatDate(reminder) === formatDate(time) ? 0 : -1);
  };

  const handleSave = async () => {
    if (saving) return;
    if (!title.trim()) {
      Alert.alert(t('common.error'), t('tasks.enterTitle'));
      return;
    }

    if (!selectedCategory) {
      Alert.alert(t('common.error'), t('tasks.selectCategory'));
      return;
    }

    const tasks: Parameters<typeof createTask>[0][] = [];

    // Si le toggle de répétition est activé
    if (isRepeating) {
      let intervalDays = 1;

      switch (repeatInterval) {
        case 'daily':
          intervalDays = 1;
          break;
        case 'fifteenDays':
          intervalDays = 15;
          break;
        case 'monthly':
          intervalDays = 30;
          break;
        case 'threeMonths':
          intervalDays = 90;
          break;
      }

      // Déterminer la date de fin effective
      const effectiveEndDate = isInfiniteRepeat 
        ? (() => {
            const endDate = new Date(date);
            endDate.setFullYear(endDate.getFullYear() + 1); // 1 an pour mode infini
            return endDate;
          })()
        : repeatEndDate;

      // Créer les tâches répétées jusqu'à la date de fin
      let currentDate = new Date(date);
      let taskCount = 0;
      const maxTasks = 365; // Limite de sécurité pour éviter trop de tâches

      while (currentDate <= effectiveEndDate && taskCount < maxTasks) {
        const taskId = generateId('task_');
        const task = {
          id: taskId,
          title: title.trim(),
          due_date: formatDate(currentDate),
          due_time: formatTime(time),
          duration,
          priority: 0,
          status: 'pending' as const,
          category_id: selectedCategory,
          repeat: repeatInterval as any,
          repeat_days: undefined,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
          reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
        };
        tasks.push(task);


        // Passer à la prochaine occurrence
        currentDate = new Date(currentDate);
        currentDate.setDate(currentDate.getDate() + intervalDays);
        taskCount++;
      }
    }
    // Créer les tâches selon le mode de répétition classique
    else if (repeat === 'thisWeek') {
      // Créer une tâche pour chaque jour de cette semaine
      const today = new Date();
      const startOfWeek = new Date(today);
      const day = startOfWeek.getDay();
      const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
      startOfWeek.setDate(diff);

      for (let i = 0; i < 7; i++) {
        const taskDate = new Date(startOfWeek);
        taskDate.setDate(startOfWeek.getDate() + i);
        
        const taskId = generateId('task_');
        const task = {
          id: taskId,
          title: title.trim(),
          due_date: formatDate(taskDate),
          due_time: formatTime(time),
          duration,
          priority: 0,
          status: 'pending' as const,
          category_id: selectedCategory,
          repeat: 'none' as any,
          repeat_days: undefined,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
          reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
        };
        tasks.push(task);
      }
    } else if (repeat === 'fifteenDays') {
      // Créer une tâche pour chaque jour des 15 prochains jours
      for (let i = 0; i < 15; i++) {
        const taskDate = new Date(date);
        taskDate.setDate(date.getDate() + i);
        
        const taskId = generateId('task_');
        const task = {
          id: taskId,
          title: title.trim(),
          due_date: formatDate(taskDate),
          due_time: formatTime(time),
          duration,
          priority: 0,
          status: 'pending' as const,
          category_id: selectedCategory,
          repeat: 'none' as any,
          repeat_days: undefined,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
          reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
        };
        tasks.push(task);
      }
    } else if (repeat === 'oneMonth') {
      // Créer une tâche pour chaque jour du mois prochain
      const daysInMonth = 30;
      for (let i = 0; i < daysInMonth; i++) {
        const taskDate = new Date(date);
        taskDate.setDate(date.getDate() + i);
        
        const taskId = generateId('task_');
        const task = {
          id: taskId,
          title: title.trim(),
          due_date: formatDate(taskDate),
          due_time: formatTime(time),
          duration,
          priority: 0,
          status: 'pending' as const,
          category_id: selectedCategory,
          repeat: 'none' as any,
          repeat_days: undefined,
          reminder_enabled: reminderEnabled,
          reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
          reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
        };
        tasks.push(task);
      }
    } else {
      // Mode normal (daily, weekly, none)
      const taskId = generateId('task_');
      const task = {
        id: taskId,
        title: title.trim(),
        due_date: formatDate(date),
        due_time: formatTime(time),
        duration,
        priority: 0,
        status: 'pending' as const,
        category_id: selectedCategory,
        repeat: repeat as any,
        repeat_days: repeat === 'weekly' ? selectedDays : undefined,
        reminder_enabled: reminderEnabled,
        reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
        reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
      };
      tasks.push(task);
      
    }

    if (tasks.length === 0) {
      Alert.alert(t('common.error'), t('tasks.noOccurrences'));
      return;
    }

    setSaving(true);
    try {
      const seriesId = tasks.length > 1 ? generateId('series_') : undefined;
      getDb().withTransactionSync(() => {
        for (const task of tasks) createTask({ ...task, series_id: seriesId });
      });
    } catch (error) {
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
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={dynamicStyles.cancelButton}>{t('newTask.cancel')}</Text>
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>{t('newTask.title')}</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          <Text style={dynamicStyles.addButton}>{t('newTask.add')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Title Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.title_field')}</Text>
          <View style={dynamicStyles.titleInputContainer}>
            <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.titleInputIcon} />
            <TextInput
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
                if (selectedTime) setTime(selectedTime);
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
              {date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </Text>
          </TouchableOpacity>

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              onChange={(event, selectedDate) => {
                setShowDatePicker(Platform.OS === 'ios');
                if (selectedDate) setDate(selectedDate);
              }}
            />
          )}
        </View>

        {/* Duration Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.sectionHeader}>
            <Text style={dynamicStyles.sectionTitle}>{t('tasks.howLong')}</Text>
            <TouchableOpacity>
              <Text style={dynamicStyles.moreText}>{t('newTask.more')}</Text>
            </TouchableOpacity>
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
              onValueChange={(value) => {
                setIsRepeating(value);
                if (value) {
                  setReminderEnabled(true); // Auto-activer le rappel
                }
              }}
              trackColor={{ false: theme.border, true: theme.primary + '50' }}
              thumbColor={isRepeating ? theme.primary : theme.textSecondary}
            />
          </View>
          
          {isRepeating && (
            <>
              {/* Repeat Interval Options */}
              <View style={dynamicStyles.repeatIntervalContainer}>
                <TouchableOpacity
                  style={[
                    dynamicStyles.repeatIntervalButton,
                    repeatInterval === 'daily' && dynamicStyles.repeatIntervalButtonActive
                  ]}
                  onPress={() => setRepeatInterval('daily')}
                >
                  <Ionicons 
                    name="today-outline" 
                    size={20} 
                    color={repeatInterval === 'daily' ? '#FFFFFF' : theme.text} 
                  />
                  <Text style={[
                    dynamicStyles.repeatIntervalText,
                    repeatInterval === 'daily' && dynamicStyles.repeatIntervalTextActive
                  ]}>
                    Chaque jour
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    dynamicStyles.repeatIntervalButton,
                    repeatInterval === 'fifteenDays' && dynamicStyles.repeatIntervalButtonActive
                  ]}
                  onPress={() => setRepeatInterval('fifteenDays')}
                >
                  <Ionicons 
                    name="calendar-outline" 
                    size={20} 
                    color={repeatInterval === 'fifteenDays' ? '#FFFFFF' : theme.text} 
                  />
                  <Text style={[
                    dynamicStyles.repeatIntervalText,
                    repeatInterval === 'fifteenDays' && dynamicStyles.repeatIntervalTextActive
                  ]}>
                    15 jours
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    dynamicStyles.repeatIntervalButton,
                    repeatInterval === 'monthly' && dynamicStyles.repeatIntervalButtonActive
                  ]}
                  onPress={() => setRepeatInterval('monthly')}
                >
                  <Ionicons 
                    name="calendar" 
                    size={20} 
                    color={repeatInterval === 'monthly' ? '#FFFFFF' : theme.text} 
                  />
                  <Text style={[
                    dynamicStyles.repeatIntervalText,
                    repeatInterval === 'monthly' && dynamicStyles.repeatIntervalTextActive
                  ]}>
                    Mensuel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    dynamicStyles.repeatIntervalButton,
                    repeatInterval === 'threeMonths' && dynamicStyles.repeatIntervalButtonActive
                  ]}
                  onPress={() => setRepeatInterval('threeMonths')}
                >
                  <Ionicons 
                    name="calendar-number-outline" 
                    size={20} 
                    color={repeatInterval === 'threeMonths' ? '#FFFFFF' : theme.text} 
                  />
                  <Text style={[
                    dynamicStyles.repeatIntervalText,
                    repeatInterval === 'threeMonths' && dynamicStyles.repeatIntervalTextActive
                  ]}>
                    3 mois
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Infinite Repeat Toggle */}
              <View style={dynamicStyles.infiniteRepeatRow}>
                <View style={dynamicStyles.reminderInfo}>
                  <Ionicons name="infinite" size={20} color={theme.primary} />
                  <Text style={dynamicStyles.reminderLabel}>Répétition sans fin</Text>
                </View>
                <Switch
                  value={isInfiniteRepeat}
                  onValueChange={setIsInfiniteRepeat}
                  trackColor={{ false: theme.border, true: theme.primary + '50' }}
                  thumbColor={isInfiniteRepeat ? theme.primary : theme.textSecondary}
                />
              </View>

              {/* End Date Picker - Only show if not infinite */}
              {!isInfiniteRepeat && (
                <>
                  <View style={dynamicStyles.endDateSection}>
                    <Text style={dynamicStyles.endDateLabel}>Jusqu'au</Text>
                    <TouchableOpacity
                      style={dynamicStyles.endDateButton}
                      onPress={() => setShowRepeatEndDatePicker(true)}
                    >
                      <Ionicons name="calendar-outline" size={20} color={theme.primary} />
                      <Text style={dynamicStyles.endDateText}>
                        {repeatEndDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {showRepeatEndDatePicker && (
                    <DateTimePicker
                      value={repeatEndDate}
                      mode="date"
                      minimumDate={new Date()}
                      onChange={(event, selectedDate) => {
                        setShowRepeatEndDatePicker(Platform.OS === 'ios');
                        if (selectedDate) setRepeatEndDate(selectedDate);
                      }}
                    />
                  )}
                </>
              )}

              {isInfiniteRepeat && (
                <Text style={dynamicStyles.reminderSubtext}>
                  Les tâches seront créées pour 1 an, puis se prolongeront automatiquement
                </Text>
              )}

              {/* Reminder for repeating tasks */}
              <View style={dynamicStyles.reminderRow}>
                <View style={dynamicStyles.reminderInfo}>
                  <Ionicons name="notifications" size={20} color={theme.primary} />
                  <Text style={dynamicStyles.reminderLabel}>Rappel automatique</Text>
                </View>
                <Switch
                  value={reminderEnabled}
                  onValueChange={setReminderEnabled}
                  trackColor={{ false: theme.border, true: theme.primary + '50' }}
                  thumbColor={reminderEnabled ? theme.primary : theme.textSecondary}
                />
              </View>
              {reminderEnabled && (
                <Text style={dynamicStyles.reminderSubtext}>
                  Un rappel sera créé à l'heure de la tâche
                </Text>
              )}
            </>
          )}
        </View>

        {/* Old Repeat Section - Keep for non-repeating custom selection */}
        {!isRepeating && (
          <View style={dynamicStyles.section}>
            <Text style={dynamicStyles.sectionTitle}>Planification personnalisée</Text>
            
            {/* Repeat Options */}
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              style={dynamicStyles.repeatOptionsScroll}
              contentContainerStyle={dynamicStyles.repeatOptions}
            >
              <TouchableOpacity
                style={[dynamicStyles.repeatOption, repeat === 'thisWeek' && dynamicStyles.repeatOptionActive]}
                onPress={() => setRepeat('thisWeek')}
              >
                <Text style={[dynamicStyles.repeatOptionText, repeat === 'thisWeek' && dynamicStyles.repeatOptionTextActive]}>
                  {t('tasks.thisWeek')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.repeatOption, repeat === 'fifteenDays' && dynamicStyles.repeatOptionActive]}
                onPress={() => setRepeat('fifteenDays')}
              >
                <Text style={[dynamicStyles.repeatOptionText, repeat === 'fifteenDays' && dynamicStyles.repeatOptionTextActive]}>
                  {t('tasks.fifteenDays')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.repeatOption, repeat === 'oneMonth' && dynamicStyles.repeatOptionActive]}
                onPress={() => setRepeat('oneMonth')}
              >
                <Text style={[dynamicStyles.repeatOptionText, repeat === 'oneMonth' && dynamicStyles.repeatOptionTextActive]}>
                  {t('tasks.oneMonth')}
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {/* Days Selection */}
            <View style={dynamicStyles.daysContainer}>
              <TouchableOpacity
                style={[dynamicStyles.dayButton, repeat === 'daily' && dynamicStyles.dayButtonSelected]}
                onPress={() => setRepeat('daily')}
              >
                <Text style={[dynamicStyles.dayText, repeat === 'daily' && dynamicStyles.dayTextSelected]}>
                  {t('tasks.allDays')}
                </Text>
              </TouchableOpacity>
              {WEEK_DAYS.map(day => (
                <TouchableOpacity
                  key={day}
                  style={[
                    dynamicStyles.dayButton,
                    repeat === 'weekly' && selectedDays.includes(day) && dynamicStyles.dayButtonSelected,
                  ]}
                  onPress={() => {
                    setRepeat('weekly');
                    toggleDay(day);
                  }}
                >
                  <Text
                    style={[
                      dynamicStyles.dayText,
                      repeat === 'weekly' && selectedDays.includes(day) && dynamicStyles.dayTextSelected,
                    ]}
                  >
                    {day}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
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
                  <Text style={dynamicStyles.categoryName}>{cat.name}</Text>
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
        <Modal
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
                {editingCategory ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
              </Text>
              
              <View style={dynamicStyles.modalInputContainer}>
                <Ionicons name="folder-outline" size={20} color={theme.textSecondary} style={dynamicStyles.modalInputIcon} />
                <TextInput
                  style={dynamicStyles.modalInputField}
                  placeholder="Nom de la catégorie"
                  placeholderTextColor={theme.textSecondary}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                />
              </View>

              <Text style={dynamicStyles.modalLabel}>Icône</Text>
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

              <Text style={dynamicStyles.modalLabel}>Couleur</Text>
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
        </Modal>

        {/* Manage Categories Modal */}
        <Modal
          visible={showManageCategoriesModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowManageCategoriesModal(false)}
        >
          <View style={[dynamicStyles.modalOverlay, { justifyContent: 'flex-end' }]}>
            <View style={[dynamicStyles.modalContent, { width: '100%', maxWidth: '100%', borderBottomLeftRadius: 0, borderBottomRightRadius: 0, maxHeight: '90%', minHeight: '60%' }]}>
              <View style={dynamicStyles.modalHeader}>
                <Text style={dynamicStyles.modalTitle}>Gérer les catégories</Text>
                <TouchableOpacity onPress={() => setShowManageCategoriesModal(false)}>
                  <Ionicons name="close" size={28} color={theme.text} />
                </TouchableOpacity>
              </View>
              
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 10 }}>
                {categories.length === 0 ? (
                  <View style={dynamicStyles.emptyCategories}>
                    <Ionicons name="folder-open-outline" size={48} color={theme.textSecondary} />
                    <Text style={dynamicStyles.emptyCategoriesText}>Aucune catégorie</Text>
                  </View>
                ) : (
                  categories.map(cat => (
                    <View key={cat.id} style={dynamicStyles.categoryListItem}>
                      <View style={[dynamicStyles.categoryListIcon, { backgroundColor: cat.color + '20' }]}>
                        <Text style={{ fontSize: 24 }}>{cat.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={dynamicStyles.categoryListName}>{cat.name}</Text>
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
                <Text style={dynamicStyles.addNewCategoryText}>Ajouter une catégorie</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* Reminder Section */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.reminderHeader}>
            <View style={dynamicStyles.reminderInfo}>
              <Ionicons name="notifications" size={24} color={theme.primary} />
              <Text style={[dynamicStyles.sectionTitle, { marginLeft: 12 }]}>{t('tasks.reminder')}</Text>
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={(value) => {
                setReminderEnabled(value);
                if (value) {
                  // Initialiser le rappel avec l'heure de la tâche
                  setReminderTime(new Date(time));
                }
              }}
              trackColor={{ false: colors.border, true: colors.primary + '50' }}
              thumbColor={reminderEnabled ? colors.primary : colors.textSecondary}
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
                  setReminderTime(selectedTime);
                  setReminderDayOffset(0);
                }
              }}
            />
          )}
        </View>
      </ScrollView>
      <Modal visible={showSavedTitles} transparent animationType="slide"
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
      </Modal>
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
  moreText: {
    ...typography.body,
    color: theme.primary,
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
    marginRight: 10,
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
    paddingRight: 20,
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
  repeatOptionsScroll: {
    marginBottom: 15,
  },
  repeatOptions: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 10,
  },
  repeatOption: {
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
  infiniteRepeatRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
    marginTop: 15,
  },
  endDateSection: {
    marginTop: 15,
    marginBottom: 10,
  },
  endDateLabel: {
    ...typography.bodyBold,
    color: theme.text,
    marginBottom: 8,
  },
  endDateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  endDateText: {
    ...typography.body,
    color: theme.text,
    flex: 1,
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
  reminderLabel: {
    ...typography.body,
    color: theme.text,
  },
  reminderSubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 8,
    marginLeft: 12,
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
    marginRight: 10,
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

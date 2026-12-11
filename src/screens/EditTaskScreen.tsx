import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  Switch,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, typography } from '../theme';
import { getTaskById, getTaskScope, getDb, updateTask, getAllCategories, createCategory } from '../database';
import { formatDate, formatTime, generateId } from '../utils';
import { RootStackParamList } from '../navigation';
import { Category } from '../types';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

type RouteProps = RouteProp<RootStackParamList, 'EditTask'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditTask'>;

const DURATIONS = [15, 30, 45, 60, 90];

export default function EditTaskScreen() {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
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

  const [title, setTitle] = useState('');
  const [date, setDate] = useState(new Date());
  const [time, setTime] = useState(new Date());
  const [duration, setDuration] = useState(30);
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [allDays, setAllDays] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState(new Date());
  const [reminderDayOffset, setReminderDayOffset] = useState(0);
  const [showReminderPicker, setShowReminderPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('📁');
  const [newCategoryColor, setNewCategoryColor] = useState('#3B82F6');

  const CATEGORY_ICONS = [
    '📁', '💼', '🎯', '💡', '🏠', '🎨', '⚡', '🔥', '✨', '🌟',
    '📚', '🍎', '⚽', '🎵', '🎮', '💻', '📱', '✈️', '🚗', '🏋️',
    '🍕', '☕', '🎬', '📷', '🎸', '🏆', '💰', '🎓', '🏥', '🛒',
    '🌈', '🎁', '🔔', '📧', '🔑', '🌍', '🎪', '🎭', '⭐', '💎'
  ];
  const CATEGORY_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316'];

  useEffect(() => {
    loadTask();
    loadCategories();
  }, []);

  const loadTask = () => {
    const task = getTaskById(route.params.taskId);
    if (task) {
      setTitle(task.title);
      setDate(new Date(`${task.due_date}T00:00:00`));
      if (task.due_time) {
        const [hours, minutes] = task.due_time.split(':');
        const timeDate = new Date();
        timeDate.setHours(parseInt(hours), parseInt(minutes));
        setTime(timeDate);
      }
      setDuration(task.duration || 30);
      setSelectedCategory(task.category_id);
      setSelectedDays(task.repeat_days || []);
      setAllDays(!task.repeat_days || task.repeat_days.length === 0);
      const savedReminder = task.reminder_time ?? task.due_time;
      if (savedReminder) {
        const [hours, minutes] = savedReminder.split(':').map(Number);
        const reminder = new Date();
        reminder.setHours(hours, minutes, 0, 0);
        setReminderTime(reminder);
      }
      setReminderDayOffset(task.reminder_day_offset ?? 0);
      setReminderEnabled(Boolean(task.reminder_enabled));
    }
  };

  const loadCategories = () => {
    const cats = getAllCategories();
    setCategories(cats);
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

    loadCategories();
    setSelectedCategory(categoryId);
    setShowCategoryModal(false);
    setNewCategoryName('');
    setNewCategoryIcon('📁');
    setNewCategoryColor('#3B82F6');
  };

  const toggleDay = (day: string) => {
    if (selectedDays.includes(day)) {
      setSelectedDays(selectedDays.filter(d => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  const handleSave = () => {
    if (saving) return;
    if (!title.trim()) {
      Alert.alert(t('common.error'), t('tasks.enterTitle'));
      return;
    }

    if (!selectedCategory) {
      Alert.alert(t('common.error'), t('tasks.selectCategory'));
      return;
    }

    const taskData = {
      title: title.trim(),
      due_date: formatDate(date),
      due_time: formatTime(time),
      duration,
      category_id: selectedCategory,
      repeat_days: allDays ? undefined : selectedDays,
      reminder_enabled: reminderEnabled,
      reminder_time: reminderEnabled ? formatTime(reminderTime) : undefined,
      reminder_day_offset: reminderEnabled ? reminderDayOffset : 0,
    };

    const save = async (wholeSeries: boolean) => {
      setSaving(true);
      const updated: NonNullable<ReturnType<typeof getTaskById>>[] = [];
      try {
        getDb().withTransactionSync(() => {
          const task = getTaskById(route.params.taskId);
          if (!task) throw new Error(t('tasks.taskNotFound'));
          const dateKey = (value: string) => Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
          const shift = dateKey(taskData.due_date) - dateKey(task.due_date);
          for (const occurrence of getTaskScope(task, wholeSeries)) {
            const changes = occurrence.id === task.id ? taskData : {
              ...taskData,
              repeat_days: occurrence.repeat_days,
              due_date: shift === 0 ? occurrence.due_date :
                new Date(dateKey(occurrence.due_date) + shift).toISOString().slice(0, 10),
            };
            updateTask(occurrence.id, changes);
            updated.push({ ...occurrence, ...changes });
          }
        });
      } catch (error) {
        Alert.alert(t('common.error'), String(error));
        setSaving(false);
        return;
      }
      let reminderFailed = false;
      for (const task of updated) {
        try {
          const reminder = getTaskReminderDate(task);
          const scheduled = await syncTaskReminder(task);
          if (!scheduled && reminder && reminder.getTime() > Date.now()) reminderFailed = true;
        } catch {
          reminderFailed = true;
        }
      }
      if (reminderFailed) Alert.alert(t('tasks.reminder'), t('tasks.reminderSchedulingFailed'));
      navigation.goBack();
    };

    if (getTaskById(route.params.taskId)?.series_id) {
      Alert.alert(t('tasks.editScope'), t('tasks.editScopeHelp'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('tasks.onlyOccurrence'), onPress: () => void save(false) },
        { text: t('tasks.wholeSeries'), onPress: () => void save(true) },
      ]);
    } else {
      void save(false);
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={dynamicStyles.cancelButton}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>Modifier la tâche</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          <Text style={dynamicStyles.addButton}>{t('common.save')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {/* Title Input */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.title_field')}</Text>
          <View style={dynamicStyles.inputContainer}>
            <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
            <TextInput
              style={dynamicStyles.inputField}
              placeholder={t('tasks.placeholder')}
              placeholderTextColor={theme.textSecondary}
              value={title}
              onChangeText={setTitle}
            />
          </View>
        </View>

        {/* Date & Time */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.when')}</Text>
          <View style={dynamicStyles.dateTimeContainer}>
            <TouchableOpacity
              style={dynamicStyles.dateTimeButton}
              onPress={() => setShowDatePicker(true)}
            >
              <Ionicons name="calendar-outline" size={20} color={theme.primary} />
              <Text style={dynamicStyles.dateTimeText}>
                {date.toLocaleDateString(t('common.locale'))}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={dynamicStyles.dateTimeButton}
              onPress={() => setShowTimePicker(true)}
            >
              <Ionicons name="time-outline" size={20} color={theme.primary} />
              <Text style={dynamicStyles.dateTimeText}>{formatTime(time)}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Duration */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.howLong')}</Text>
          <View style={dynamicStyles.durationContainer}>
            {DURATIONS.map((dur) => (
              <TouchableOpacity
                key={dur}
                style={[
                  dynamicStyles.durationButton,
                  duration === dur && dynamicStyles.durationButtonActive,
                ]}
                onPress={() => setDuration(dur)}
              >
                <Text
                  style={[
                    dynamicStyles.durationText,
                    duration === dur && dynamicStyles.durationTextActive,
                  ]}
                >
                  {dur}m
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Category */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('tasks.category')}</Text>
          <View style={dynamicStyles.categoryContainer}>
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat.id}
                style={[
                  dynamicStyles.categoryChip,
                  { backgroundColor: cat.color + '30' },
                  selectedCategory === cat.id && {
                    backgroundColor: cat.color,
                  },
                ]}
                onPress={() => setSelectedCategory(cat.id)}
              >
                <Text
                  style={[
                    dynamicStyles.categoryChipText,
                    { color: cat.color },
                    selectedCategory === cat.id && {
                      color: '#FFFFFF',
                    },
                  ]}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={dynamicStyles.addCategoryButton}
              onPress={() => setShowCategoryModal(true)}
            >
              <Ionicons name="add" size={20} color={theme.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Add Category Modal */}
        <Modal
          visible={showCategoryModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowCategoryModal(false)}
        >
          <View style={dynamicStyles.modalOverlay}>
            <View style={dynamicStyles.modalContent}>
              <Text style={dynamicStyles.modalTitle}>Nouvelle catégorie</Text>
              
              <View style={dynamicStyles.modalInputContainer}>
                <Ionicons name="folder-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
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
                contentContainerStyle={dynamicStyles.iconGrid}
                showsVerticalScrollIndicator={false}
                nestedScrollEnabled={true}
              >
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
                  onPress={() => setShowCategoryModal(false)}
                >
                  <Text style={dynamicStyles.modalCancelText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[dynamicStyles.modalButton, dynamicStyles.modalCreateButton]}
                  onPress={handleCreateCategory}
                >
                  <Text style={dynamicStyles.modalCreateText}>{t('common.add')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Repeat Days */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.sectionHeader}>
            <Text style={dynamicStyles.sectionTitle}>{t('tasks.repeat')}</Text>
            <TouchableOpacity onPress={() => setAllDays(!allDays)}>
              <Text style={dynamicStyles.allDaysButton}>
                {allDays ? 'Jours spécifiques' : t('tasks.allDays')}
              </Text>
            </TouchableOpacity>
          </View>
          {!allDays && (
            <View style={dynamicStyles.daysContainer}>
              {WEEK_DAYS.map((day, index) => (
                <TouchableOpacity
                  key={day}
                  style={[
                    dynamicStyles.dayButton,
                    selectedDays.includes(day) && dynamicStyles.dayButtonActive,
                  ]}
                  onPress={() => toggleDay(day)}
                >
                  <Text
                    style={[
                      dynamicStyles.dayText,
                      selectedDays.includes(day) && dynamicStyles.dayTextActive,
                    ]}
                  >
                    {day}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Reminder */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.reminderRow}>
            <View>
              <Text style={dynamicStyles.sectionTitle}>{t('tasks.reminder')}</Text>
              {reminderEnabled && (
                <TouchableOpacity onPress={() => setShowReminderPicker(true)}>
                  <Text style={dynamicStyles.reminderSubtext}>
                    {t('tasks.remindMeAt')} {formatTime(reminderTime)}
                    {reminderDayOffset === -1 ? ` (${t('tasks.previousDay')})` : ''}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
            <Switch
              value={reminderEnabled}
              onValueChange={setReminderEnabled}
              trackColor={{ false: theme.border, true: theme.primary + '50' }}
              thumbColor={reminderEnabled ? theme.primary : theme.cardBackground}
            />
          </View>
        </View>
      </ScrollView>

      {showReminderPicker && reminderEnabled && (
        <DateTimePicker
          value={reminderTime}
          mode="time"
          is24Hour
          onChange={(_event, selectedTime) => {
            setShowReminderPicker(Platform.OS === 'ios');
            if (selectedTime) setReminderTime(selectedTime);
          }}
        />
      )}

      {/* Date Picker */}
      {showDatePicker && (
        <DateTimePicker
          value={date}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event, selectedDate) => {
            setShowDatePicker(Platform.OS === 'ios');
            if (selectedDate) setDate(selectedDate);
          }}
        />
      )}

      {/* Time Picker */}
      {showTimePicker && (
        <DateTimePicker
          value={time}
          mode="time"
          is24Hour={true}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event, selectedTime) => {
            setShowTimePicker(Platform.OS === 'ios');
            if (selectedTime) setTime(selectedTime);
          }}
        />
      )}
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
    color: theme.textSecondary,
  },
  headerTitle: {
    ...typography.h4,
    color: theme.text,
  },
  addButton: {
    ...typography.bodyBold,
    color: theme.primary,
  },
  content: {
    flex: 1,
  },
  section: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.border,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 15,
  },
  input: {
    ...typography.body,
    color: theme.text,
    backgroundColor: theme.cardBackground,
    padding: 15,
    borderRadius: 12,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 15,
  },
  inputIcon: {
    marginRight: 10,
  },
  inputField: {
    ...typography.body,
    color: theme.text,
    flex: 1,
    padding: 15,
  },
  dateTimeContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  dateTimeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.cardBackground,
    padding: 15,
    borderRadius: 12,
  },
  dateTimeText: {
    ...typography.body,
    color: theme.text,
  },
  durationContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  durationButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
  },
  durationButtonActive: {
    backgroundColor: theme.primary,
  },
  durationText: {
    ...typography.body,
    color: theme.text,
  },
  durationTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  categoryContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
  },
  categoryChipText: {
    ...typography.body,
    fontWeight: '600',
  },
  addCategoryButton: {
    width: 90,
    height: 80,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: theme.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    marginBottom: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    width: '85%',
    maxWidth: 400,
  },
  modalTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 15,
  },
  modalInput: {
    ...typography.body,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  modalInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
  },
  modalInputField: {
    flex: 1,
    ...typography.body,
    color: theme.text,
  },
  modalLabel: {
    ...typography.bodyBold,
    color: theme.text,
    marginBottom: 10,
  },
  iconScrollView: {
    maxHeight: 200,
    marginBottom: 15,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  iconOption: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.inputBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconOptionSelected: {
    backgroundColor: theme.primary + '30',
    borderWidth: 2,
    borderColor: theme.primary,
  },
  iconOptionText: {
    fontSize: 24,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  colorOption: {
    width: 45,
    height: 45,
    borderRadius: 23,
  },
  colorOptionSelected: {
    borderWidth: 3,
    borderColor: theme.text,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCancelButton: {
    backgroundColor: theme.inputBackground,
  },
  modalCreateButton: {
    backgroundColor: theme.primary,
  },
  modalCancelText: {
    ...typography.bodyBold,
    color: theme.textSecondary,
  },
  modalCreateText: {
    ...typography.bodyBold,
    color: '#FFFFFF',
  },
  daysContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dayButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
  },
  dayButtonActive: {
    backgroundColor: theme.primary,
  },
  dayText: {
    ...typography.body,
    color: theme.text,
  },
  dayTextActive: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  allDaysButton: {
    ...typography.body,
    color: theme.primary,
    fontWeight: '600',
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reminderSubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 5,
  },
});

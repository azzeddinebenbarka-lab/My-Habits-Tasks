import { DrawerMenuButton } from '../components/DrawerMenuButton';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { colors, typography, categoryColors } from '../theme';
import { getHabitById, updateHabit } from '../database';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getHabitWeekday } from '../utils/habitSchedule';
import { getHabitReminderPlan, notificationService } from '../services/notificationService';

type RouteProps = RouteProp<RootStackParamList, 'EditHabit'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditHabit'>;

const EMOJIS = [
  '📚', '💪', '🚶', '💧', '🧘', '🏃', '🎯', '✍️', '🎨', '🎵',
  '🍎', '💤', '⚡', '🔥', '💻', '📱', '🎮', '⚽', '🏋️', '🚴',
  '🏊', '⛹️', '🧗', '🤸', '🎳', '🎭', '🎪', '🎬', '📷', '🎸',
  '🎹', '🎤', '🎧', '📖', '✏️', '🖊️', '📝', '🗒️', '📋', '📌',
  '🌟', '⭐'
];

export default function EditHabitScreen() {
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
  const DAYS = [
    { value: 'monday', label: t('weekDaysShort.mon') },
    { value: 'tuesday', label: t('weekDaysShort.tue') },
    { value: 'wednesday', label: t('weekDaysShort.wed') },
    { value: 'thursday', label: t('weekDaysShort.thu') },
    { value: 'friday', label: t('weekDaysShort.fri') },
    { value: 'saturday', label: t('weekDaysShort.sat') },
    { value: 'sunday', label: t('weekDaysShort.sun') },
  ];
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [emoji, setEmoji] = useState('📚');
  const [selectedDays, setSelectedDays] = useState<string[]>([]);
  const [allDays, setAllDays] = useState(true);
  const [reminders, setReminders] = useState<string[]>([]);
  const [selectedColor, setSelectedColor] = useState(categoryColors[0].color);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [editingReminderIndex, setEditingReminderIndex] = useState<number | null>(null);
  const [tempTime, setTempTime] = useState(new Date());

  useEffect(() => {
    loadHabit();
  }, []);

  const loadHabit = () => {
    const habit = getHabitById(route.params.habitId);
    if (habit) {
      setTitle(habit.title);
      setEmoji(habit.emoji);
      setSelectedColor(habit.color);
      const weekdays = new Set(habit.repeat_days?.map(getHabitWeekday));
      setSelectedDays(DAYS.filter((_, index) => weekdays.has((index + 1) % 7)).map(day => day.value));
      setAllDays(!habit.repeat_days || habit.repeat_days.length === 0);
      // Charger les reminders
      if (habit.reminders && habit.reminders.length > 0) {
        setReminders([...new Set(habit.reminders.flatMap(time => {
          const plan = getHabitReminderPlan(time);
          return plan ? [plan.time] : [];
        }))].sort());
      }
    }
  };

  const toggleDay = (day: string) => {
    if (selectedDays.includes(day)) {
      const newDays = selectedDays.filter(d => d !== day);
      setSelectedDays(newDays);
      // Si on déselectionne tout manuellement
      if (newDays.length === 0) {
        setAllDays(false);
      }
    } else {
      const newDays = [...selectedDays, day];
      setSelectedDays(newDays);
      setAllDays(false);
      // Si on sélectionne tous les jours manuellement
      if (newDays.length === DAYS.length) {
        setAllDays(true);
        setSelectedDays([]);
      }
    }
  };

  const toggleAllDays = () => {
    if (allDays) {
      // Désélectionner tout
      setAllDays(false);
      setSelectedDays([]);
    } else {
      // Sélectionner tous les jours
      setAllDays(true);
      setSelectedDays([]);
    }
  };

  const addReminder = () => {
    const now = new Date();
    now.setHours(9, 0, 0, 0);
    setTempTime(now);
    setEditingReminderIndex(null);
    setShowTimePicker(true);
  };

  const editReminder = (index: number) => {
    const [hours, minutes] = reminders[index].split(':');
    const date = new Date();
    date.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    setTempTime(date);
    setEditingReminderIndex(index);
    setShowTimePicker(true);
  };

  const removeReminder = (index: number) => {
    setReminders(reminders.filter((_, i) => i !== index));
  };

  const confirmReminderTime = (selectedDate: Date) => {
    const hour = String(selectedDate.getHours()).padStart(2, '0');
    const minute = String(selectedDate.getMinutes()).padStart(2, '0');
    const newTime = `${hour}:${minute}`;
    setReminders(current => {
      const remaining = current.filter((_, index) => index !== editingReminderIndex);
      return [...new Set([...remaining, newTime])].sort();
    });
    setShowTimePicker(false);
    setEditingReminderIndex(null);
  };

  const handleTimeChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'ios') {
      if (selectedDate) setTempTime(selectedDate);
    } else if (event.type === 'set' && selectedDate) {
      confirmReminderTime(selectedDate);
    } else {
      setShowTimePicker(false);
      setEditingReminderIndex(null);
    }
  };

  const cancelTimePicker = () => {
    setShowTimePicker(false);
    setEditingReminderIndex(null);
  };

  const handleSave = async () => {
    if (savingRef.current) return;
    if (!title.trim()) {
      Alert.alert(t('common.error'), t('habits.enterName'));
      return;
    }

    if (!allDays && selectedDays.length === 0) {
      Alert.alert(t('common.error'), t('habits.selectDays'));
      return;
    }

    const habitId = route.params.habitId;
    const previous = getHabitById(habitId);
    if (!previous) {
      Alert.alert(t('common.error'), t('forms.habitUnavailable'));
      return;
    }
    const habitData = {
      title: title.trim(),
      emoji,
      color: selectedColor,
      frequency_type: allDays ? 'daily' as const : 'weekly' as const,
      repeat_days: allDays ? undefined : selectedDays,
      reminders: reminders.length > 0 ? reminders : undefined,
    };

    savingRef.current = true;
    setSaving(true);
    try {
      updateHabit(habitId, habitData);
    } catch {
      savingRef.current = false;
      setSaving(false);
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }

    let reminderFailed = false;

    for (const rawTime of previous.reminders ?? []) {
      const time = getHabitReminderPlan(rawTime)?.time ?? rawTime;
      if (reminders.includes(time)) continue;
      try {
        await notificationService.cancelNotification(`habit_${habitId}_${time}`);
      } catch {
        reminderFailed = true;
      }
    }

    for (const time of reminders) {
      const scheduled = await notificationService.scheduleHabitReminder(habitId, habitData.title, time, habitData.repeat_days)
        .catch(() => false);
      if (!scheduled) reminderFailed = true;
    }
    if (reminderFailed) Alert.alert(t('common.error'), t('forms.habitReminderFailed'));
    navigation.goBack();
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <DrawerMenuButton disabled={saving} />
        <TouchableOpacity onPress={() => navigation.goBack()} disabled={saving}>
          <Text style={dynamicStyles.cancelButton}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>{t('habits.editHabit')}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ busy: saving, disabled: saving }}
          onPress={handleSave} disabled={saving}>
          <Text style={dynamicStyles.addButton}>{t('common.save')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Name Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.name')}</Text>
          <View style={dynamicStyles.inputContainer}>
            <View style={dynamicStyles.emojiPicker}>
              <Text style={dynamicStyles.selectedEmoji}>{emoji}</Text>
            </View>
            <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
            <TextInput
              style={dynamicStyles.inputField}
              placeholder={t('newHabit.namePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={title}
              onChangeText={setTitle}
            />
          </View>
        </View>

        {/* Emoji Selection */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.icon')}</Text>
          <ScrollView 
            style={dynamicStyles.emojiScrollView}
            contentContainerStyle={dynamicStyles.emojiGrid}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled={true}
          >
            {EMOJIS.map((emojiOption) => (
              <TouchableOpacity
                key={emojiOption}
                style={[
                  dynamicStyles.emojiButton,
                  emoji === emojiOption && dynamicStyles.selectedEmojiButton
                ]}
                onPress={() => setEmoji(emojiOption)}
              >
                <Text style={dynamicStyles.emojiText}>{emojiOption}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Reminders Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.reminders')}</Text>
          <View style={dynamicStyles.remindersContainer}>
            {reminders.map((time, index) => (
              <TouchableOpacity
                key={`${time}-${index}`}
                style={dynamicStyles.reminderChip}
                onPress={() => editReminder(index)}
              >
                <Ionicons name="alarm" size={16} color={theme.primary} />
                <Text style={dynamicStyles.reminderTime}>{time}</Text>
                <TouchableOpacity onPress={() => removeReminder(index)}>
                  <Ionicons name="close-circle" size={20} color={theme.primary} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={dynamicStyles.addReminderButton}
              onPress={addReminder}
            >
              <Ionicons name="add" size={24} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={dynamicStyles.reminderNote}>
            💡 {t('habits.reminderNote')}
          </Text>
        </View>

        {/* Time Picker Modal */}
        {showTimePicker && (
          <View style={dynamicStyles.timePickerContainer}>
            <View style={dynamicStyles.timePickerModal}>
              <Text style={dynamicStyles.timePickerTitle}>
                {editingReminderIndex !== null ? t('habits.editReminder') : t('habits.addReminder')}
              </Text>
              <DateTimePicker
                value={tempTime}
                mode="time"
                is24Hour={true}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={handleTimeChange}
                style={dynamicStyles.timePicker}
              />
              {Platform.OS === 'ios' && (
                <View style={dynamicStyles.timePickerButtons}>
                  <TouchableOpacity
                    style={[dynamicStyles.timePickerButton, dynamicStyles.timePickerCancelButton]}
                    onPress={cancelTimePicker}
                  >
                    <Text style={dynamicStyles.cancelButtonText}>{t('common.cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[dynamicStyles.timePickerButton, dynamicStyles.confirmButton]}
                    onPress={() => confirmReminderTime(tempTime)}
                  >
                    <Text style={dynamicStyles.confirmButtonText}>{t('common.confirm')}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Days Selection */}
        <View style={dynamicStyles.section}>
          <View style={dynamicStyles.headerRow}>
            <Text style={dynamicStyles.sectionTitle}>{t('habits.selectDays')}</Text>
            <TouchableOpacity onPress={toggleAllDays}>
              <Text style={dynamicStyles.allDaysText}>
                {allDays ? t('habits.deselectAll') : t('habits.allDays')}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={dynamicStyles.daysContainer}>
            {DAYS.map((day) => (
              <TouchableOpacity
                key={day.value}
                style={[
                  dynamicStyles.dayButton,
                  (allDays || selectedDays.includes(day.value)) && dynamicStyles.dayButtonActive
                ]}
                onPress={() => toggleDay(day.value)}
              >
                <Text
                  style={[
                    dynamicStyles.dayText,
                    (allDays || selectedDays.includes(day.value)) && dynamicStyles.dayTextActive
                  ]}
                >
                  {day.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Color Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.color')}</Text>
          <View style={dynamicStyles.colorContainer}>
            {categoryColors.map(item => (
              <TouchableOpacity
                key={item.name}
                style={[
                  dynamicStyles.colorButton,
                  { backgroundColor: item.color },
                  selectedColor === item.color && dynamicStyles.colorButtonSelected,
                ]}
                onPress={() => setSelectedColor(item.color)}
              />
            ))}
          </View>
        </View>
      </ScrollView>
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
  },
  sectionTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 15,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  allDaysText: {
    ...typography.body,
    color: theme.primary,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
  },
  inputIcon: {
    marginStart: 60,
    marginEnd: 8,
  },
  inputField: {
    flex: 1,
    ...typography.body,
    color: theme.text,
  },
  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
  },
  emojiPicker: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 12,
  },
  selectedEmoji: {
    fontSize: 24,
  },
  nameInput: {
    flex: 1,
    ...typography.body,
    color: theme.text,
  },
  emojiScrollView: {
    maxHeight: 200,
    marginTop: 15,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingBottom: 10,
  },
  emojiButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiButtonSelected: {
    backgroundColor: theme.primary + '30',
    borderWidth: 2,
    borderColor: theme.primary,
  },
  selectedEmojiButton: {
    backgroundColor: theme.primary + '30',
    borderWidth: 2,
    borderColor: theme.primary,
  },
  emojiText: {
    fontSize: 24,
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
  dayButtonActive: {
    backgroundColor: theme.primary,
  },
  dayText: {
    ...typography.body,
    color: theme.text,
  },
  dayTextSelected: {
    color: theme.text,
  },
  dayTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  remindersContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  reminderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.primary + '30',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 8,
  },
  reminderTime: {
    ...typography.body,
    color: theme.primary,
  },
  reminderNote: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 12,
    fontStyle: 'italic',
  },
  addReminderButton: {
    width: 50,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 15,
  },
  colorButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  colorButtonSelected: {
    borderWidth: 3,
    borderColor: theme.text,
  },
  timePickerContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  timePickerModal: {
    backgroundColor: theme.cardBackground,
    borderRadius: 20,
    padding: 20,
    width: '85%',
    maxWidth: 350,
  },
  timePickerTitle: {
    ...typography.h4,
    color: theme.text,
    textAlign: 'center',
    marginBottom: 20,
  },
  timePicker: {
    width: '100%',
  },
  timePickerButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    gap: 12,
  },
  timePickerButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  timePickerCancelButton: {
    backgroundColor: theme.border,
  },
  confirmButton: {
    backgroundColor: theme.primary,
  },
  cancelButtonText: {
    ...typography.bodyBold,
    color: theme.text,
  },
  confirmButtonText: {
    ...typography.bodyBold,
    color: '#fff',
  },
});

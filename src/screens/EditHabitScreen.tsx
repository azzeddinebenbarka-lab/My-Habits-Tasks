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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, typography, categoryColors } from '../theme';
import { getHabitById, updateHabit } from '../database';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { notificationService } from '../services/notificationService';

type RouteProps = RouteProp<RootStackParamList, 'EditHabit'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'EditHabit'>;

const EMOJIS = ['📚', '💪', '🚶', '💧', '🧘', '🏃', '🎯', '✍️', '🎨', '🎵', '🍎', '💤'];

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
      setSelectedDays(habit.repeat_days || []);
      setAllDays(!habit.repeat_days || habit.repeat_days.length === 0);
      // TODO: Charger les reminders si stockés
    }
  };

  const toggleDay = (day: string) => {
    setAllDays(false);
    if (selectedDays.includes(day)) {
      setSelectedDays(selectedDays.filter(d => d !== day));
    } else {
      setSelectedDays([...selectedDays, day]);
    }
  };

  const toggleAllDays = () => {
    setAllDays(true);
    setSelectedDays([]);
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

  const handleTimeChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }

    if (selectedDate) {
      const hours = selectedDate.getHours().toString().padStart(2, '0');
      const minutes = selectedDate.getMinutes().toString().padStart(2, '0');
      const timeString = `${hours}:${minutes}`;

      if (editingReminderIndex !== null) {
        const newReminders = [...reminders];
        newReminders[editingReminderIndex] = timeString;
        setReminders(newReminders);
      } else {
        setReminders([...reminders, timeString]);
      }

      if (Platform.OS === 'ios') {
        setShowTimePicker(false);
      }
      setEditingReminderIndex(null);
    }
  };

  const cancelTimePicker = () => {
    setShowTimePicker(false);
    setEditingReminderIndex(null);
  };

  const handleSave = () => {
    if (!title.trim()) {
      Alert.alert(t('common.error'), t('habits.enterName'));
      return;
    }

    const habitData = {
      title: title.trim(),
      emoji,
      color: selectedColor,
      repeat_days: allDays ? undefined : selectedDays,
    };

    updateHabit(route.params.habitId, habitData);

    // Programmer les notifications si nécessaire
    if (reminders.length > 0) {
      reminders.forEach(time => {
        notificationService.scheduleHabitReminder(
          route.params.habitId,
          title.trim(),
          time
        );
      });
    }

    navigation.goBack();
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={dynamicStyles.cancelButton}>{t('common.cancel')}</Text>
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>Modifier l'habitude</Text>
        <TouchableOpacity onPress={handleSave}>
          <Text style={dynamicStyles.addButton}>{t('common.save')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Name Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.name')}</Text>
          <View style={dynamicStyles.nameContainer}>
            <TouchableOpacity style={dynamicStyles.emojiPicker}>
              <Text style={dynamicStyles.selectedEmoji}>{emoji}</Text>
            </TouchableOpacity>
            <TextInput
              style={dynamicStyles.nameInput}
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
          <View style={dynamicStyles.emojiGrid}>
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
          </View>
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
                    onPress={() => handleTimeChange({}, tempTime)}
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
                disabled={allDays}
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
    marginRight: 12,
  },
  selectedEmoji: {
    fontSize: 24,
  },
  nameInput: {
    flex: 1,
    ...typography.body,
    color: theme.text,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 15,
    gap: 10,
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

import { DrawerMenuButton } from '../components/DrawerMenuButton';
import React, { useState, useCallback } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { SimpleCalendar } from '../components/SimpleCalendar';
import { typography } from '../theme';
import { getAllHabits, getAllHabitLogs } from '../database';
import { calculateStreakFromDates, formatDate } from '../utils';
import { Habit } from '../types';
import { habitOccursOn } from '../utils/habitSchedule';
import { getHabitReminderPlan } from '../services/notificationService';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const earliestReminder = (habit: Habit): string | undefined =>
  habit.reminders?.reduce<string | undefined>((earliest, rawTime) => {
    const time = getHabitReminderPlan(rawTime)?.time;
    return time && (!earliest || time < earliest) ? time : earliest;
  }, undefined);

export default function HabitsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [completedDates, setCompletedDates] = useState(new Map<string, Set<string>>());
  const [today, setToday] = useState(() => formatDate(new Date()));
  const displayedDate = selectedDate ?? today;
  const visibleHabits = habits.filter(habit => habitOccursOn(habit, displayedDate));

  useFocusEffect(useCallback(() => {
    let midnightTimer: ReturnType<typeof setTimeout>;
    const refreshToday = () => {
      clearTimeout(midnightTimer);
      const now = new Date();
      setToday(formatDate(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      midnightTimer = setTimeout(refreshToday, midnight.getTime() - now.getTime());
    };
    refreshToday();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshToday();
    });
    return () => {
      clearTimeout(midnightTimer);
      subscription.remove();
    };
  }, []));

  useFocusEffect(useCallback(() => {
    const sortedHabits = getAllHabits()
      .map(habit => ({ habit, reminder: earliestReminder(habit) }))
      .sort((a, b) => (a.reminder ?? '24:00').localeCompare(b.reminder ?? '24:00'))
      .map(({ habit }) => habit);
    setHabits(sortedHabits);
    const dates = new Map<string, Set<string>>();
    for (const log of getAllHabitLogs()) {
      if (log.status !== 'done') continue;
      const habitDates = dates.get(log.habit_id) ?? new Set<string>();
      habitDates.add(log.date);
      dates.set(log.habit_id, habitDates);
    }
    setCompletedDates(dates);
  }, []));

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={dynamicStyles.title}>{t('habits.myHabits')}</Text>
            <Text style={dynamicStyles.subtitle}>{new Date().toLocaleDateString(t('common.locale'), { month: 'long', year: 'numeric' })}</Text>
          </View>
          <TouchableOpacity
            style={dynamicStyles.addButton}
            onPress={() => navigation.navigate('NewHabit')}
          >
            <Ionicons name="add" size={24} color="#FFF" />
          </TouchableOpacity>
        </View>

      </View>

      <ScrollView>
        {/* Calendar */}
        <SimpleCalendar
          onDayPress={(day) => setSelectedDate(day.dateString === today ? null : day.dateString)}
          selectedDate={displayedDate}
        />

        {/* Habits List */}
        <View style={dynamicStyles.habitsList}>
          {visibleHabits.length === 0 ? (
            <View style={dynamicStyles.emptyState}>
              <Ionicons name="infinite" size={60} color={theme.textSecondary} />
              <Text style={dynamicStyles.emptyText}>{t(habits.length > 0 ? 'habits.noHabitsForDay' : 'habits.noHabits')}</Text>
              {habits.length === 0 && <Text style={dynamicStyles.emptySubtext}>{t('habits.addHabitPrompt')}</Text>}
            </View>
          ) : (
            visibleHabits.map((habit) => (
              <HabitCard
                key={habit.id}
                habit={habit}
                theme={theme}
                onPress={() => navigation.navigate('HabitDetails', { habitId: habit.id })}
                streak={calculateStreakFromDates(habit, completedDates.get(habit.id) ?? new Set(), today)}
                isActive={completedDates.get(habit.id)?.has(displayedDate) ?? false}
                t={t}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface HabitCardProps {
  habit: Habit;
  theme: any;
  onPress: () => void;
  streak: number;
  isActive: boolean;
  t: any;
}

function HabitCard({ habit, theme, onPress, streak, isActive, t }: HabitCardProps) {
  const dynamicStyles = styles(theme);
  const reminder = earliestReminder(habit);

  return (
    <TouchableOpacity
      style={[
        dynamicStyles.habitCard,
        isActive && { borderColor: theme.yellow, borderWidth: 2 },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={[dynamicStyles.habitIcon, { backgroundColor: habit.color }]}>
        <Text style={dynamicStyles.habitEmoji}>{habit.emoji}</Text>
      </View>
      <View style={dynamicStyles.habitInfo}>
        <Text style={dynamicStyles.habitTitle}>{habit.title}</Text>
        {(habit.duration || reminder) && (
          <View style={dynamicStyles.habitMeta}>
            {habit.duration && (
              <View style={dynamicStyles.metaBadge}>
                <Ionicons name="time-outline" size={12} color={theme.primary} />
                <Text style={dynamicStyles.metaText}>{habit.duration} min</Text>
              </View>
            )}
            {reminder && (
              <View style={dynamicStyles.metaBadge}>
                <Ionicons name="notifications-outline" size={12} color={theme.primary} />
                <Text style={dynamicStyles.metaText}>{reminder}</Text>
              </View>
            )}
          </View>
        )}
      </View>
      {streak > 0 && (
        <View style={dynamicStyles.streakBadge}>
          <Ionicons name="flame" size={16} color={theme.streak} />
          <Text style={dynamicStyles.streakText}>{streak} {t('habits.days')}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerContainer: {
    paddingTop: 10,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: theme.border + '20',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 14,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  calendarContainer: {
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 16,
    overflow: 'hidden',
  },
  calendar: {
    borderRadius: 16,
  },
  habitsList: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 100,
  },
  habitCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 15,
  },
  habitIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  habitEmoji: {
    fontSize: 30,
  },
  habitInfo: {
    flex: 1,
    marginStart: 15,
  },
  habitTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 6,
  },
  habitMeta: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: theme.primary + '10',
    borderRadius: 6,
  },
  metaText: {
    ...typography.caption,
    fontSize: 11,
    color: theme.primary,
    fontWeight: '600',
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  streakText: {
    ...typography.captionBold,
    color: theme.streak,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    ...typography.h3,
    color: theme.text,
    marginTop: 20,
  },
  emptySubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
});

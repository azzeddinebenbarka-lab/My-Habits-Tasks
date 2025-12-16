import React, { useEffect, useState, useCallback } from 'react';
import {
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
import { colors, typography } from '../theme';
import { getAllHabits, getHabitLogs } from '../database';
import { calculateCurrentStreak, formatDate } from '../utils';
import { Habit } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function HabitsScreen() {
  console.log('🎯 HabitsScreen: Component rendering');
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));

  useFocusEffect(
    useCallback(() => {
      loadHabits();
    }, [])
  );

  const loadHabits = () => {
    const allHabits = getAllHabits();
    setHabits(allHabits);
  };

  const getHabitStreak = (habitId: string): number => {
    return calculateCurrentStreak(habitId);
  };

  const isHabitActiveToday = (habitId: string): boolean => {
    const logs = getHabitLogs(habitId);
    const today = formatDate(new Date());
    const todayLog = logs.find(log => log.date === today);
    return todayLog?.status === 'done';
  };

  const markedDates = React.useMemo(() => {
    const marked: any = {};
    habits.forEach(habit => {
      const logs = getHabitLogs(habit.id);
      logs.forEach(log => {
        if (log.status === 'done') {
          if (!marked[log.date]) {
            marked[log.date] = { dots: [] };
          }
          marked[log.date].dots.push({
            key: habit.id,
            color: habit.color,
          });
        }
      });
    });

    // Ajouter le jour sélectionné
    if (marked[selectedDate]) {
      marked[selectedDate] = {
        ...marked[selectedDate],
        selected: Boolean(true),
        selectedcolor: theme.primary,
      };
    } else {
      marked[selectedDate] = {
        selected: Boolean(true),
        selectedcolor: theme.primary,
      };
    }

    return marked;
  }, [habits, selectedDate]);

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <Text style={dynamicStyles.title}>{t('habits.myHabits')}</Text>
        <Text style={dynamicStyles.subtitle}>{new Date().toLocaleDateString(t('common.locale'), { month: 'long', year: 'numeric' })}</Text>
      </View>

      <ScrollView>
        {/* Calendar */}
        <SimpleCalendar
          onDayPress={(day) => setSelectedDate(day.dateString)}
          selectedDate={selectedDate}
        />

        {/* Habits List */}
        <View style={dynamicStyles.habitsList}>
          {habits.length === 0 ? (
            <View style={dynamicStyles.emptyState}>
              <Ionicons name="infinite" size={60} color={theme.textSecondary} />
              <Text style={dynamicStyles.emptyText}>{t('habits.noHabits')}</Text>
              <Text style={dynamicStyles.emptySubtext}>{t('habits.addHabitPrompt')}</Text>
            </View>
          ) : (
            habits.map(habit => {
              const streak = getHabitStreak(habit.id);
              const isActive = isHabitActiveToday(habit.id);

              const dynamicStyles = styles(theme);

  return (
                <TouchableOpacity
                  key={habit.id}
                  style={[
                    dynamicStyles.habitCard,
                    isActive && { borderColor: theme.yellow, borderWidth: 2 },
                  ]}
                  onPress={() => navigation.navigate('HabitDetails', { habitId: habit.id })}
                >
                  <View style={[dynamicStyles.habitIcon, { backgroundColor: habit.color }]}>
                    <Text style={dynamicStyles.habitEmoji}>{habit.emoji}</Text>
                  </View>
                  <View style={dynamicStyles.habitInfo}>
                    <Text style={dynamicStyles.habitTitle}>{habit.title}</Text>
                  </View>
                  {streak > 0 && (
                    <View style={dynamicStyles.streakBadge}>
                      <Ionicons name="flame" size={16} color={theme.streak} />
                      <Text style={dynamicStyles.streakText}>{streak} {t('habits.days')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Add Button */}
      <TouchableOpacity
        style={dynamicStyles.addButton}
        onPress={() => navigation.navigate('NewHabit')}
      >
        <Ionicons name="add" size={32} color={theme.text} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    marginBottom: 5,
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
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
    marginLeft: 15,
  },
  habitTitle: {
    ...typography.h4,
    color: theme.text,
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
  addButton: {
    position: 'absolute',
    bottom: 30,
    right: 30,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
});

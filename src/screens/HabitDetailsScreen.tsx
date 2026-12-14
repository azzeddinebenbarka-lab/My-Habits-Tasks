import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute, useNavigation, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { getHabitById, getHabitLogs, toggleHabitLog, deleteHabit } from '../database';
import { calculateStreakFromDates, formatDate, getWeekDays } from '../utils';
import { Habit, HabitLog } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getHabitReminderPlan, notificationService } from '../services/notificationService';
import { habitOccursOn } from '../utils/habitSchedule';

type RouteProps = RouteProp<RootStackParamList, 'HabitDetails'>;
type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'HabitDetails'>;

export default function HabitDetailsScreen() {
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavigationProp>();
  const { habitId } = route.params;

  const [habit, setHabit] = useState<Habit | null>(null);
  const [logs, setLogs] = useState<HabitLog[]>([]);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [totalCompletions, setTotalCompletions] = useState(0);

  const loadHabitData = useCallback(() => {
    const habitData = getHabitById(habitId);
    const habitLogs = getHabitLogs(habitId);

    setHabit(habitData);
    setLogs(habitLogs);
    const done = habitLogs.filter(log => log.status === 'done');
    setCurrentStreak(habitData
      ? calculateStreakFromDates(habitData, new Set(done.map(log => log.date)), formatDate(new Date()))
      : 0);
    setTotalCompletions(done.length);
  }, [habitId]);

  useFocusEffect(loadHabitData);

  const handleToggleDay = (date: string) => {
    try {
      toggleHabitLog(habitId, date);
      loadHabitData();
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    }
  };

  const handleEdit = () => {
    navigation.navigate('EditHabit', { habitId });
  };

  const handleDelete = () => {
    Alert.alert(
      t('common.delete'),
      t('habits.confirmDelete'),
      [
        {
          text: t('common.cancel'),
          style: 'cancel',
        },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              const times = getHabitById(habitId)?.reminders ?? [];
              deleteHabit(habitId);
              const ids = new Set(times.flatMap(time => [time, getHabitReminderPlan(time)?.time ?? time]));
              const results = await Promise.allSettled(
                [...ids].map(time => notificationService.cancelNotification(`habit_${habitId}_${time}`)),
              );
              if (results.some(result => result.status === 'rejected')) {
                Alert.alert(t('common.error'), t('habits.deleteReminderWarning'));
              }
              navigation.goBack();
            } catch (error) {
              Alert.alert(t('common.error'), String(error));
            }
          },
        },
      ]
    );
  };

  const isDayCompleted = (date: string): boolean => {
    return logs.some(log => log.date === date && log.status === 'done');
  };

  const weekDays = getWeekDays();

  // Générer les données pour le heatmap annuel
  const generateYearHeatmap = () => {
    const today = new Date();
    const months = [];

    // Créer un objet pour accès rapide aux logs
    const logsByDate: { [key: string]: boolean } = {};
    logs.forEach(log => {
      if (log.status === 'done') {
        logsByDate[log.date] = true;
      }
    });

    // Générer les mois avec les jours
    for (let month = 0; month < 12; month++) {
      const monthData = {
        name: new Date(today.getFullYear(), month, 1).toLocaleDateString(language, { month: 'short' }),
        weeks: [] as boolean[][],
      };

      const firstDay = new Date(today.getFullYear(), month, 1);
      const lastDay = new Date(today.getFullYear(), month + 1, 0);

      // Créer les semaines du mois
      let currentWeek: boolean[] = [];
      let currentDate = new Date(firstDay);

      // Ajouter des cases vides au début si nécessaire
      const startDayOfWeek = firstDay.getDay();
      for (let i = 0; i < (startDayOfWeek === 0 ? 6 : startDayOfWeek - 1); i++) {
        currentWeek.push(false);
      }

      while (currentDate <= lastDay) {
        const dateStr = formatDate(currentDate);
        const isCompleted = logsByDate[dateStr] || false;
        currentWeek.push(isCompleted);

        if (currentWeek.length === 7) {
          monthData.weeks.push([...currentWeek]);
          currentWeek = [];
        }

        currentDate.setDate(currentDate.getDate() + 1);
      }

      if (currentWeek.length > 0) {
        while (currentWeek.length < 7) {
          currentWeek.push(false);
        }
        monthData.weeks.push(currentWeek);
      }

      months.push(monthData);
    }

    return months;
  };

  const yearHeatmap = habit ? generateYearHeatmap() : [];

  if (!habit) {
    const dynamicStyles = styles(theme);

  return (
      <SafeAreaView style={dynamicStyles.container}>
        <Text style={dynamicStyles.emptyText}>{t('habits.notFound')}</Text>
      </SafeAreaView>
    );
  }

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <ScrollView>
        {/* Header */}
        <View style={dynamicStyles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={dynamicStyles.backButton}>
            <DirectionalIcon name="chevron-back" size={28} color={theme.text} />
            <Text style={dynamicStyles.backText}>{t('common.back')}</Text>
          </TouchableOpacity>
          <View style={dynamicStyles.headerButtons}>
            <TouchableOpacity
              style={dynamicStyles.iconButton}
              onPress={handleEdit}
            >
              <Ionicons name="create-outline" size={24} color={theme.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={dynamicStyles.iconButton}
              onPress={handleDelete}
            >
              <Ionicons name="trash-outline" size={24} color={theme.danger} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Habit Info */}
        <View style={dynamicStyles.habitHeader}>
          <View style={[dynamicStyles.habitIcon, { backgroundColor: habit.color }]}>
            <Text style={dynamicStyles.habitEmoji}>{habit.emoji}</Text>
          </View>
          <Text style={dynamicStyles.habitTitle}>{habit.title}</Text>
          <Text style={dynamicStyles.habitDate}>{t('habits.created')}: {new Date(habit.start_date + 'T12:00:00').toLocaleDateString(language)}</Text>
        </View>

        {/* Stats */}
        <View style={dynamicStyles.statsContainer}>
          <View style={dynamicStyles.statCard}>
            <Text style={dynamicStyles.statValue}>{currentStreak}</Text>
            <Text style={dynamicStyles.statLabel}>{t('habits.currentStreak')}</Text>
          </View>
          <View style={dynamicStyles.statCard}>
            <Text style={dynamicStyles.statValue}>{totalCompletions}</Text>
            <Text style={dynamicStyles.statLabel}>{t('habits.totalCompletions')}</Text>
          </View>
        </View>

        {/* This Week */}
        <View style={dynamicStyles.weekSection}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.thisWeek')}</Text>
          <View style={dynamicStyles.weekDays}>
            {weekDays.map((date, index) => {
              const dateStr = formatDate(date);
              const isCompleted = isDayCompleted(dateStr);
              const dayName = date.toLocaleDateString(language, { weekday: 'short' });
              const enabled = dateStr <= formatDate(new Date()) && (isCompleted || habitOccursOn(habit, dateStr));
              return (
                <TouchableOpacity
                  key={index}
                  accessibilityRole="checkbox"
                  accessibilityLabel={date.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}
                  accessibilityState={{ checked: isCompleted, disabled: !enabled }}
                  disabled={!enabled}
                  style={[dynamicStyles.weekDay, !enabled && { opacity: 0.45 }]}
                  onPress={() => handleToggleDay(dateStr)}
                >
                  <View
                    style={[
                      dynamicStyles.weekDayCircle,
                      isCompleted && { backgroundColor: habit.color },
                    ]}
                  >
                    {isCompleted && <Ionicons name="checkmark" size={20} color={theme.text} />}
                  </View>
                  <Text style={dynamicStyles.weekDayName}>{dayName}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Year Progress Heatmap */}
        <View style={dynamicStyles.heatmapSection}>
          <Text style={dynamicStyles.sectionTitle}>{t('habits.yearProgress')}</Text>
          <View style={dynamicStyles.heatmapContainer}>
            {/* Month labels */}
            <View style={dynamicStyles.monthLabels}>
              {yearHeatmap.map((month, index) => (
                <Text key={index} style={dynamicStyles.monthLabel}>
                  {month.name}
                </Text>
              ))}
            </View>

            {/* Days grid */}
            <View style={dynamicStyles.heatmapGrid}>
              {/* Day labels */}
              <View style={dynamicStyles.dayLabels}>
                <Text style={dynamicStyles.dayLabel}>{t('weekDaysShort.mon')}</Text>
                <Text style={dynamicStyles.dayLabel}>{t('weekDaysShort.wed')}</Text>
                <Text style={dynamicStyles.dayLabel}>{t('weekDaysShort.fri')}</Text>
              </View>

              {/* Heatmap */}
              <ScrollView horizontal>
                <View style={dynamicStyles.heatmap}>
                  {yearHeatmap.map((month, monthIndex) => (
                    <View key={monthIndex} style={dynamicStyles.monthColumn}>
                      {month.weeks.map((week, weekIndex) => (
                        <View key={weekIndex} style={dynamicStyles.weekColumn}>
                          {week.map((isCompleted, dayIndex) => (
                            <View
                              key={dayIndex}
                              style={[
                                dynamicStyles.heatmapCell,
                                isCompleted && { backgroundColor: habit.color },
                              ]}
                            />
                          ))}
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backText: {
    ...typography.body,
    color: theme.text,
    marginStart: 5,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 15,
  },
  iconButton: {
    padding: 5,
  },
  habitHeader: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  habitIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  habitEmoji: {
    fontSize: 50,
  },
  habitTitle: {
    ...typography.h1,
    color: theme.text,
    marginBottom: 10,
  },
  habitDate: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 20,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    ...typography.h1,
    color: theme.text,
    marginBottom: 5,
  },
  statLabel: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  weekSection: {
    paddingHorizontal: 20,
    marginTop: 40,
  },
  sectionTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 20,
  },
  weekDays: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekDay: {
    alignItems: 'center',
  },
  weekDayCircle: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  weekDayName: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  heatmapSection: {
    paddingHorizontal: 20,
    marginTop: 40,
    marginBottom: 40,
  },
  heatmapContainer: {
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 15,
  },
  monthLabels: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  monthLabel: {
    ...typography.tiny,
    color: theme.textSecondary,
    width: 40,
    textAlign: 'center',
  },
  heatmapGrid: {
    flexDirection: 'row',
  },
  dayLabels: {
    justifyContent: 'space-around',
    paddingEnd: 10,
    height: 70,
  },
  dayLabel: {
    ...typography.tiny,
    color: theme.textSecondary,
  },
  heatmap: {
    flexDirection: 'row',
    gap: 3,
  },
  monthColumn: {
    flexDirection: 'row',
    gap: 3,
  },
  weekColumn: {
    gap: 3,
  },
  heatmapCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
    backgroundColor: theme.border,
  },
  emptyText: {
    ...typography.h3,
    color: theme.text,
    textAlign: 'center',
    marginTop: 100,
  },
});

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getTasksInDateRange, getHabitLogsInDateRange, getMealsInWeekRange, getAllHabits } from '../database';
import { Task, Habit, HabitLog, Meal } from '../types';
import { formatDate } from '../utils';
import { habitOccursOn } from '../utils/habitSchedule';
import { DrawerMenu } from '../components/DrawerMenu';

interface DayData {
  date: Date;
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  meals: Meal[];
  shoppingLists: any[];
}

interface DayDetailsModalProps {
  visible: boolean;
  date: Date | null;
  data: DayData | null;
  onClose: () => void;
  onNavigate: (screen: string, params?: any) => void;
}

const DayDetailsModal: React.FC<DayDetailsModalProps> = ({ visible, date, data, onClose, onNavigate }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();

  if (!date || !data) return null;

  const formatDateHeader = (d: Date) => {
    const days = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    const months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={[styles.modalOverlay, { backgroundColor: 'rgba(0,0,0,0.5)' }]}>
        <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {formatDateHeader(date)}
            </Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody}>
            {/* Tâches */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="list" size={20} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('calendar.tasks')} ({data.tasks.length})
                </Text>
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: theme.primary }]}
                  onPress={() => {
                    onClose();
                    onNavigate('NewTask', { date: formatDate(date) });
                  }}
                >
                  <Ionicons name="add" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
              {data.tasks.length === 0 ? (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {t('calendar.noTasks')}
                </Text>
              ) : (
                data.tasks.map((task) => (
                  <TouchableOpacity
                    key={task.id}
                    style={[styles.itemCard, { backgroundColor: theme.cardBackground, borderLeftColor: task.status === 'completed' ? '#4caf50' : '#ff9800' }]}
                    onPress={() => {
                      onClose();
                      onNavigate('TaskDetails', { taskId: task.id });
                    }}
                  >
                    <View style={styles.itemRow}>
                      <Ionicons
                        name={task.status === 'completed' ? 'checkmark-circle' : 'radio-button-off'}
                        size={20}
                        color={task.status === 'completed' ? '#4caf50' : theme.textSecondary}
                      />
                      <View style={styles.itemContent}>
                        <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={1}>
                          {task.title}
                        </Text>
                        {task.due_time && (
                          <Text style={[styles.itemSubtext, { color: theme.textSecondary }]}>
                            {task.due_time}
                          </Text>
                        )}
                      </View>
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>

            {/* Habitudes */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="repeat" size={20} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('calendar.habits')} ({data.habits.length})
                </Text>
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: theme.primary }]}
                  onPress={() => {
                    onClose();
                    onNavigate('Habits');
                  }}
                >
                  <Ionicons name="add" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
              {data.habits.length === 0 ? (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {t('calendar.noHabits')}
                </Text>
              ) : (
                data.habits.map((habit) => {
                  const log = data.habitLogs.find(l => l.habit_id === habit.id);
                  return (
                    <TouchableOpacity
                      key={habit.id}
                      style={[styles.itemCard, { backgroundColor: theme.cardBackground, borderLeftColor: habit.color }]}
                      onPress={() => {
                        onClose();
                        onNavigate('HabitDetails', { habitId: habit.id });
                      }}
                    >
                      <View style={styles.itemRow}>
                        <Text style={styles.habitEmoji}>{habit.emoji}</Text>
                        <View style={styles.itemContent}>
                          <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={1}>
                            {habit.title}
                          </Text>
                        </View>
                        {log && log.status === 'done' && (
                          <Ionicons name="checkmark-circle" size={20} color="#4caf50" />
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>

            {/* Repas */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="restaurant" size={20} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('calendar.meals')} ({data.meals.length})
                </Text>
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: theme.primary }]}
                  onPress={() => {
                    onClose();
                    onNavigate('MealPlan', { date: formatDate(date) });
                  }}
                >
                  <Ionicons name="add" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
              {data.meals.length === 0 ? (
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {t('calendar.noMeals')}
                </Text>
              ) : (
                data.meals.map((meal) => (
                  <View
                    key={meal.id}
                    style={[styles.itemCard, { backgroundColor: theme.cardBackground, borderLeftColor: '#ff6f00' }]}
                  >
                    <View style={styles.itemRow}>
                      <Ionicons name="restaurant" size={20} color="#ff6f00" />
                      <View style={styles.itemContent}>
                        <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={1}>
                          {meal.title}
                        </Text>
                        <Text style={[styles.itemSubtext, { color: theme.textSecondary }]}>
                          {t(`mealPlan.${meal.meal_type}`)}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* Courses */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Ionicons name="cart" size={20} color={theme.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('calendar.shopping')}
                </Text>
                <TouchableOpacity
                  style={[styles.addButton, { backgroundColor: theme.primary }]}
                  onPress={() => {
                    onClose();
                    onNavigate('Shopping');
                  }}
                >
                  <Ionicons name="add" size={16} color="#fff" />
                </TouchableOpacity>
              </View>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {data.shoppingLists.length} {t('calendar.activeShoppingLists')}
              </Text>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const getMonday = (date: Date): Date => {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
};

export default function MonthlyCalendarScreen({ navigation }: any) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [monthData, setMonthData] = useState<Map<string, DayData>>(new Map());
  const dayData = selectedDate ? monthData.get(formatDate(selectedDate)) ?? null : null;

  const loadMonthData = useCallback(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const start = formatDate(firstDay);
    const end = formatDate(lastDay);

    const allTasks = getTasksInDateRange(start, end);
    const allLogs = getHabitLogsInDateRange(start, end);
    const allHabits = getAllHabits();
    const firstWeek = formatDate(getMonday(firstDay));
    const lastWeek = formatDate(getMonday(lastDay));
    const allMeals = getMealsInWeekRange(firstWeek, lastWeek);
    const newMonthData = new Map<string, DayData>();

    for (let day = new Date(firstDay); day <= lastDay; day.setDate(day.getDate() + 1)) {
      const date = formatDate(day);
      const week = formatDate(getMonday(day));
      const dayOfWeek = (day.getDay() + 6) % 7;
      newMonthData.set(date, {
        date: new Date(day),
        tasks: allTasks.filter(task => task.due_date.slice(0, 10) === date),
        habits: allHabits.filter(habit => habitOccursOn(habit, date)),
        habitLogs: allLogs.filter(log => log.date === date),
        meals: allMeals.filter(meal => meal.week_start_date === week && meal.day_of_week === dayOfWeek),
        shoppingLists: [],
      });
    }

    setMonthData(newMonthData);
  }, [currentDate]);

  useFocusEffect(
    useCallback(() => {
      loadMonthData();
    }, [loadMonthData])
  );

  const getDaysInMonth = (date: Date): Date[] => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const days: Date[] = [];

    // Ajouter les jours vides au début
    const firstDayOfWeek = firstDay.getDay();
    const startOffset = firstDayOfWeek === 0 ? 6 : firstDayOfWeek - 1;

    for (let i = 0; i < startOffset; i++) {
      const d = new Date(firstDay);
      d.setDate(d.getDate() - (startOffset - i));
      days.push(d);
    }

    // Ajouter les jours du mois
    for (let i = 1; i <= lastDay.getDate(); i++) {
      days.push(new Date(year, month, i));
    }

    // Ajouter les jours vides à la fin pour compléter la grille
    const remainingDays = 42 - days.length;
    for (let i = 1; i <= remainingDays; i++) {
      const d = new Date(lastDay);
      d.setDate(d.getDate() + i);
      days.push(d);
    }

    return days;
  };

  const moveMonth = (offset: number) => {
    setCurrentDate(date => new Date(date.getFullYear(), date.getMonth() + offset, 1));
  };

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(date => (
      date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth()
        ? date
        : new Date(today.getFullYear(), today.getMonth(), 1)
    ));
    setSelectedDate(today);
  };

  const getDayIndicators = (date: Date) => {
    const dateStr = formatDate(date);
    const data = monthData.get(dateStr);

    if (!data) return null;

    const indicators = [];

    // Tâches
    if (data.tasks.length > 0) {
      const completedTasks = data.tasks.filter(t => t.status === 'completed').length;
      const color = completedTasks === data.tasks.length ? '#4caf50' : '#ff9800';
      indicators.push(<View key="tasks" style={[styles.indicator, { backgroundColor: color }]} />);
    }

    // Habitudes
    if (data.habits.length > 0) {
      const completedHabits = new Set(data.habitLogs.filter(log => log.status === 'done').map(log => log.habit_id));
      const color = data.habits.every(habit => completedHabits.has(habit.id)) ? '#4caf50' : '#2196f3';
      indicators.push(<View key="habits" style={[styles.indicator, { backgroundColor: color }]} />);
    }

    // Repas
    if (data.meals.length > 0) {
      indicators.push(<View key="meals" style={[styles.indicator, { backgroundColor: '#ff6f00' }]} />);
    }

    return indicators.length > 0 ? (
      <View style={styles.indicatorContainer}>{indicators}</View>
    ) : null;
  };

  const isToday = (date: Date): boolean => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const isCurrentMonth = (date: Date): boolean => {
    return date.getMonth() === currentDate.getMonth();
  };

  const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const dayNames = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

  const days = getDaysInMonth(currentDate);

  const handleNavigate = (screen: string, params?: any) => {
    if (screen === 'MealPlan') {
      navigation.navigate('MealPlan', params);
    } else if (screen === 'Tasks' || screen === 'Habits' || screen === 'Shopping') {
      navigation.navigate(screen);
    } else {
      navigation.navigate(screen, params);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('calendar.openMenu')}
          accessibilityState={{ expanded: drawerVisible }} style={styles.headerButton}
          onPress={() => setDrawerVisible(true)}>
          <Ionicons name="menu" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: theme.text }]}>
          {t('calendar.title')}
        </Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('calendar.openToday')}
          style={styles.headerButton} onPress={handleToday}>
          <Ionicons name="today" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView>
        {/* Sélecteur de mois */}
        <View style={styles.monthSelector}>
          <TouchableOpacity onPress={() => moveMonth(-1)} style={styles.monthButton}>
            <Ionicons name="chevron-back" size={24} color={theme.primary} />
          </TouchableOpacity>
          <Text style={[styles.monthText, { color: theme.text }]}>
            {monthNames[currentDate.getMonth()]} {currentDate.getFullYear()}
          </Text>
          <TouchableOpacity onPress={() => moveMonth(1)} style={styles.monthButton}>
            <Ionicons name="chevron-forward" size={24} color={theme.primary} />
          </TouchableOpacity>
        </View>

        {/* Légende */}
        <View style={styles.legend}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#ff9800' }]} />
            <Text style={[styles.legendText, { color: theme.textSecondary }]}>{t('calendar.tasks')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#2196f3' }]} />
            <Text style={[styles.legendText, { color: theme.textSecondary }]}>{t('calendar.habits')}</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#ff6f00' }]} />
            <Text style={[styles.legendText, { color: theme.textSecondary }]}>{t('calendar.meals')}</Text>
          </View>
        </View>

        {/* Jours de la semaine */}
        <View style={styles.weekDays}>
          {dayNames.map((day, index) => (
            <View key={index} style={styles.weekDayCell}>
              <Text style={[styles.weekDayText, { color: theme.textSecondary }]}>{day}</Text>
            </View>
          ))}
        </View>

        {/* Grille du calendrier */}
        <View style={styles.calendar}>
          {days.map((date, index) => {
            const today = isToday(date);
            const currentMonth = isCurrentMonth(date);

            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.dayCell,
                  today && styles.todayCell,
                  { borderColor: theme.border },
                ]}
                onPress={() => setSelectedDate(date)}
                disabled={!currentMonth}
              >
                <Text
                  style={[
                    styles.dayText,
                    { color: currentMonth ? theme.text : theme.textSecondary },
                    today && styles.todayText,
                  ]}
                >
                  {date.getDate()}
                </Text>
                {currentMonth && getDayIndicators(date)}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Statistiques du mois */}
        <View style={[styles.statsContainer, { backgroundColor: theme.cardBackground }]}>
          <Text style={[styles.statsTitle, { color: theme.text }]}>{t('calendar.monthStats')}</Text>
          <View style={styles.statsGrid}>
            <View style={styles.statItem}>
              <Ionicons name="list" size={24} color="#ff9800" />
              <Text style={[styles.statValue, { color: theme.text }]}>
                {Array.from(monthData.values()).reduce((sum, d) => sum + d.tasks.filter(t => t.status === 'completed').length, 0)}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{t('calendar.completedTasks')}</Text>
            </View>
            <View style={styles.statItem}>
              <Ionicons name="repeat" size={24} color="#2196f3" />
              <Text style={[styles.statValue, { color: theme.text }]}>
                {Array.from(monthData.values()).reduce((sum, d) => sum + d.habitLogs.filter(l => l.status === 'done').length, 0)}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{t('calendar.completedHabits')}</Text>
            </View>
            <View style={styles.statItem}>
              <Ionicons name="restaurant" size={24} color="#ff6f00" />
              <Text style={[styles.statValue, { color: theme.text }]}>
                {Array.from(monthData.values()).reduce((sum, d) => sum + d.meals.length, 0)}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{t('calendar.plannedMeals')}</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <DayDetailsModal
        visible={dayData !== null}
        date={selectedDate}
        data={dayData}
        onClose={() => setSelectedDate(null)}
        onNavigate={handleNavigate}
      />
      <DrawerMenu visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700' as const,
  },
  headerButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  monthSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  monthButton: {
    padding: 8,
  },
  monthText: {
    fontSize: 18,
    fontWeight: '700' as const,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 20,
    paddingBottom: 15,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
  },
  weekDays: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 10,
  },
  weekDayCell: {
    flex: 1,
    alignItems: 'center',
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  calendar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    padding: 4,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayCell: {
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
  },
  dayText: {
    fontSize: 14,
  },
  todayText: {
    fontWeight: '700' as const,
    color: '#2196f3',
  },
  indicatorContainer: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  indicator: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  statsContainer: {
    margin: 20,
    padding: 20,
    borderRadius: 12,
  },
  statsTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    marginBottom: 15,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
    gap: 8,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700' as const,
  },
  statLabel: {
    fontSize: 11,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalContent: {
    maxHeight: '85%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700' as const,
  },
  modalBody: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600' as const,
    flex: 1,
  },
  addButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  itemCard: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderLeftWidth: 3,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '500' as const,
  },
  itemSubtext: {
    fontSize: 12,
    marginTop: 2,
  },
  habitEmoji: {
    fontSize: 20,
  },
});

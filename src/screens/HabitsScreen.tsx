import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView, PanGestureHandler, State } from 'react-native-gesture-handler';
import { SimpleCalendar } from '../components/SimpleCalendar';
import { colors, typography } from '../theme';
import { getAllHabits, getHabitLogs, updateHabitsOrder } from '../database';
import { calculateCurrentStreak, formatDate } from '../utils';
import { Habit } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type SortOption = 'manual' | 'reminderTime';

export default function HabitsScreen() {
  console.log('🎯 HabitsScreen: Component rendering');
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [habits, setHabits] = useState<Habit[]>([]);
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
  const [sortBy, setSortBy] = useState<SortOption>('manual');
  const [draggedItemId, setDraggedItemId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadHabits();
    }, [])
  );

  const loadHabits = () => {
    const allHabits = getAllHabits();
    setHabits(allHabits);
  };

  const getSortedHabits = () => {
    if (sortBy === 'reminderTime') {
      return [...habits].sort((a, b) => {
        const aTime = a.reminders && a.reminders.length > 0 ? a.reminders[0] : '99:99';
        const bTime = b.reminders && b.reminders.length > 0 ? b.reminders[0] : '99:99';
        return aTime.localeCompare(bTime);
      });
    }
    return habits; // Ordre manuel (sort_order)
  };

  const handleDragEnd = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || sortBy !== 'manual') return;

    const newHabits = [...habits];
    const [movedHabit] = newHabits.splice(fromIndex, 1);
    newHabits.splice(toIndex, 0, movedHabit);

    // Mettre à jour l'ordre dans la base de données
    const updatedOrders = newHabits.map((habit, index) => ({
      id: habit.id,
      sort_order: index,
    }));
    updateHabitsOrder(updatedOrders);

    setHabits(newHabits);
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

  const sortedHabits = getSortedHabits();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaView style={dynamicStyles.container}>
        <View style={dynamicStyles.headerContainer}>
          <View style={dynamicStyles.header}>
            <View>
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

          {/* Options de tri */}
          <View style={dynamicStyles.sortContainer}>
            <TouchableOpacity
              style={[
                dynamicStyles.sortButton,
                sortBy === 'manual' && dynamicStyles.sortButtonActive,
              ]}
              onPress={() => setSortBy('manual')}
            >
              <Ionicons 
                name="reorder-four" 
                size={16} 
                color={sortBy === 'manual' ? theme.primary : theme.textSecondary} 
              />
              <Text style={[
                dynamicStyles.sortButtonText,
                sortBy === 'manual' && dynamicStyles.sortButtonTextActive,
              ]}>
                Manuel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                dynamicStyles.sortButton,
                sortBy === 'reminderTime' && dynamicStyles.sortButtonActive,
              ]}
              onPress={() => setSortBy('reminderTime')}
            >
              <Ionicons 
                name="time-outline" 
                size={16} 
                color={sortBy === 'reminderTime' ? theme.primary : theme.textSecondary} 
              />
              <Text style={[
                dynamicStyles.sortButtonText,
                sortBy === 'reminderTime' && dynamicStyles.sortButtonTextActive,
              ]}>
                Par heure
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView>
          {/* Calendar */}
          <SimpleCalendar
            onDayPress={(day) => setSelectedDate(day.dateString)}
            selectedDate={selectedDate}
          />

          {/* Habits List */}
          <View style={dynamicStyles.habitsList}>
            {sortedHabits.length === 0 ? (
              <View style={dynamicStyles.emptyState}>
                <Ionicons name="infinite" size={60} color={theme.textSecondary} />
                <Text style={dynamicStyles.emptyText}>{t('habits.noHabits')}</Text>
                <Text style={dynamicStyles.emptySubtext}>{t('habits.addHabitPrompt')}</Text>
              </View>
            ) : (
              sortedHabits.map((habit, index) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  index={index}
                  onDragEnd={handleDragEnd}
                  isManualSort={sortBy === 'manual'}
                  theme={theme}
                  onPress={() => navigation.navigate('HabitDetails', { habitId: habit.id })}
                  streak={getHabitStreak(habit.id)}
                  isActive={isHabitActiveToday(habit.id)}
                  t={t}
                />
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

// Composant HabitCard avec drag-and-drop
interface HabitCardProps {
  habit: Habit;
  index: number;
  onDragEnd: (fromIndex: number, toIndex: number) => void;
  isManualSort: boolean;
  theme: any;
  onPress: () => void;
  streak: number;
  isActive: boolean;
  t: any;
}

function HabitCard({ habit, index, onDragEnd, isManualSort, theme, onPress, streak, isActive, t }: HabitCardProps) {
  const translateY = new Animated.Value(0);
  const [isDragging, setIsDragging] = useState(false);

  const onGestureEvent = Animated.event(
    [{ nativeEvent: { translationY: translateY } }],
    { useNativeDriver: true }
  );

  const onHandlerStateChange = (event: any) => {
    if (!isManualSort) return;

    if (event.nativeEvent.state === State.BEGAN) {
      setIsDragging(true);
    } else if (event.nativeEvent.state === State.END) {
      setIsDragging(false);
      const { translationY } = event.nativeEvent;
      
      // Calculer le nouvel index basé sur le déplacement
      const itemHeight = 95; // Hauteur approximative d'une carte
      const offset = Math.round(translationY / itemHeight);
      const newIndex = Math.max(0, index + offset);
      
      onDragEnd(index, newIndex);
      
      // Réinitialiser la position
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <PanGestureHandler
      onGestureEvent={onGestureEvent}
      onHandlerStateChange={onHandlerStateChange}
      enabled={isManualSort}
    >
      <Animated.View
        style={[
          {
            transform: [{ translateY }],
            zIndex: isDragging ? 1000 : 1,
          },
        ]}
      >
        <TouchableOpacity
          style={[
            dynamicStyles.habitCard,
            isActive && { borderColor: theme.yellow, borderWidth: 2 },
            isDragging && dynamicStyles.habitCardDragging,
          ]}
          onPress={onPress}
          activeOpacity={0.7}
        >
          {isManualSort && (
            <View style={dynamicStyles.dragHandle}>
              <Ionicons name="reorder-two" size={20} color={theme.textSecondary} />
            </View>
          )}
          <View style={[dynamicStyles.habitIcon, { backgroundColor: habit.color }]}>
            <Text style={dynamicStyles.habitEmoji}>{habit.emoji}</Text>
          </View>
          <View style={dynamicStyles.habitInfo}>
            <Text style={dynamicStyles.habitTitle}>{habit.title}</Text>
            {(habit.duration || (habit.reminders && habit.reminders.length > 0)) && (
              <View style={dynamicStyles.habitMeta}>
                {habit.duration && (
                  <View style={dynamicStyles.metaBadge}>
                    <Ionicons name="time-outline" size={12} color={theme.primary} />
                    <Text style={dynamicStyles.metaText}>{habit.duration} min</Text>
                  </View>
                )}
                {habit.reminders && habit.reminders.length > 0 && (
                  <View style={dynamicStyles.metaBadge}>
                    <Ionicons name="notifications-outline" size={12} color={theme.primary} />
                    <Text style={dynamicStyles.metaText}>{habit.reminders[0]}</Text>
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
      </Animated.View>
    </PanGestureHandler>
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
  sortContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 10,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border + '30',
  },
  sortButtonActive: {
    backgroundColor: theme.primary + '15',
    borderColor: theme.primary,
  },
  sortButtonText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  sortButtonTextActive: {
    color: theme.primary,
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
  habitCardDragging: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    opacity: 0.9,
  },
  dragHandle: {
    marginRight: 10,
    padding: 5,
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

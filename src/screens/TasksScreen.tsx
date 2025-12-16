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
import { getAllTasks, getTasksByDate, getAllCategories, toggleTaskStatus } from '../database';
import { formatDate, formatTime } from '../utils';
import { Task, Category } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function TasksScreen() {
  console.log('📋 TasksScreen: Component rendering');
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [selectedDate])
  );

  const loadData = () => {
    const cats = getAllCategories();
    setCategories(cats);

    const dayTasks = getTasksByDate(selectedDate);
    setTasks(dayTasks);
  };

  const handleToggleTask = (taskId: string) => {
    toggleTaskStatus(taskId);
    loadData();
  };

  const getCategoryById = (categoryId: string): Category | undefined => {
    return categories.find(c => c.id === categoryId);
  };

  const markedDates = React.useMemo(() => {
    const allTasks = getAllTasks();
    const marked: Record<string, any> = {};

    allTasks.forEach(task => {
      if (!marked[task.due_date]) {
        marked[task.due_date] = { marked: Boolean(true), dotcolor: theme.primary };
      }
    });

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
  }, [selectedDate]);

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <Text style={dynamicStyles.title}>{t('tasks.title')}</Text>
        <Text style={dynamicStyles.subtitle}>{new Date().toLocaleDateString(t('common.cancel') === 'Cancel' ? 'en-US' : 'fr-FR', { month: 'long', year: 'numeric' })}</Text>
      </View>

      <ScrollView>
        {/* Calendar */}
        <SimpleCalendar
          onDayPress={(day) => setSelectedDate(day.dateString)}
          selectedDate={selectedDate}
        />

        {/* Timeline */}
        <View style={dynamicStyles.timeline}>
          {tasks.length === 0 ? (
            <View style={dynamicStyles.emptyState}>
              <Ionicons name="calendar-outline" size={60} color={theme.textSecondary} />
              <Text style={dynamicStyles.emptyText}>{t('tasks.noTasksForDay')}</Text>
              <Text style={dynamicStyles.emptySubtext}>{t('tasks.addTaskPrompt')}</Text>
            </View>
          ) : (
            tasks.map((task, index) => {
              const category = getCategoryById(task.category_id);
              const isCompleted = task.status === 'completed';

              const dynamicStyles = styles(theme);

  return (
                <View key={task.id} style={dynamicStyles.taskRow}>
                  {/* Time */}
                  <View style={dynamicStyles.timeContainer}>
                    <Text style={dynamicStyles.timeText}>{task.due_time || '00:00'}</Text>
                    <Text style={dynamicStyles.durationText}>{task.duration || 30}m</Text>
                  </View>

                  {/* Timeline Line */}
                  <View style={dynamicStyles.timelineContainer}>
                    <TouchableOpacity
                      onPress={() => handleToggleTask(task.id)}
                      style={[
                        dynamicStyles.timelineDot,
                        isCompleted && dynamicStyles.timelineDotCompleted,
                      ]}
                    >
                      {isCompleted && <Ionicons name="checkmark" size={16} color={theme.text} />}
                    </TouchableOpacity>
                    {index < tasks.length - 1 && <View style={dynamicStyles.timelineLine} />}
                  </View>

                  {/* Task Card */}
                  <TouchableOpacity
                    style={[
                      dynamicStyles.taskCard,
                      { borderLeftColor: category?.color || colors.primary },
                      isCompleted && dynamicStyles.taskCardCompleted,
                    ]}
                    onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}
                  >
                    <Text style={[dynamicStyles.taskTitle, isCompleted && dynamicStyles.taskTitleCompleted]}>
                      {task.title}
                    </Text>
                    {category && (
                      <View style={[dynamicStyles.categoryBadge, { backgroundColor: category.color }]}>
                        <Text style={dynamicStyles.categoryText}>{category.name}</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      {/* Add Button */}
      <TouchableOpacity
        style={dynamicStyles.addButton}
        onPress={() => navigation.navigate('NewTask', { date: selectedDate })}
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
    paddingHorizontal: 20,
    marginTop: 20,
  },
  calendar: {
    backgroundColor: theme.background,
  },
  timeline: {
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: 100,
  },
  taskRow: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  timeContainer: {
    width: 60,
    paddingTop: 5,
  },
  timeText: {
    ...typography.bodyBold,
    color: theme.text,
  },
  durationText: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 2,
  },
  timelineContainer: {
    width: 40,
    alignItems: 'center',
  },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  timelineDotCompleted: {
    backgroundColor: theme.success,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: theme.border,
    marginTop: -5,
  },
  taskCard: {
    flex: 1,
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
  },
  taskCardCompleted: {
    opacity: 0.6,
  },
  taskTitle: {
    ...typography.body,
    color: theme.text,
    marginBottom: 8,
  },
  taskTitleCompleted: {
    textDecorationLine: 'line-through',
    color: theme.textSecondary,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  categoryText: {
    ...typography.captionBold,
    color: theme.text,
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

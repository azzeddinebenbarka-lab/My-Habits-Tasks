import { DrawerMenuButton } from '../components/DrawerMenuButton';
import React, { useState, useCallback } from 'react';
import {
  Alert,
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
import { getTasksByDate, getAllCategories, getTaskById, toggleTaskStatus } from '../database';
import { notificationService } from '../services/notificationService';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { formatDate } from '../utils';
import { Task, Category } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { taskCategoryLabel } from '../i18n/defaultLabels';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function TasksScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);

  const loadData = useCallback(() => {
    const allCategories = getAllCategories();
    setCategories(allCategories);
    const activeFilter = allCategories.some(category => category.id === selectedCategoryFilter) ? selectedCategoryFilter : null;
    if (activeFilter !== selectedCategoryFilter) setSelectedCategoryFilter(null);
    const dayTasks = getTasksByDate(selectedDate);
    setTasks(activeFilter ? dayTasks.filter(task => task.category_id === activeFilter) : dayTasks);
  }, [selectedDate, selectedCategoryFilter]);

  useFocusEffect(loadData);

  const handleToggleTask = async (taskId: string) => {
    try {
      toggleTaskStatus(taskId);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    loadData();
    const task = getTaskById(taskId);
    if (!task) return;
    try {
      const date = getTaskReminderDate(task);
      const scheduled = await syncTaskReminder(task);
      if (!scheduled && date && date.getTime() > Date.now() && notificationService.areRemindersEnabled()) {
        Alert.alert(t('tasks.reminder'), t('tasks.reminderSchedulingFailed'));
      }
    } catch {
      Alert.alert(t('tasks.reminder'), t('tasks.reminderUpdateFailed'));
    }
  };

  const getCategoryById = (categoryId: string): Category | undefined => {
    return categories.find(c => c.id === categoryId);
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={dynamicStyles.title}>{t('tasks.title')}</Text>
            <Text style={dynamicStyles.subtitle}>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString(language, { month: 'long', year: 'numeric' })}</Text>
          </View>
          <TouchableOpacity
            style={dynamicStyles.addButton}
            onPress={() => navigation.navigate('NewTask', { date: selectedDate })}
          >
            <Ionicons name="add" size={24} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView>
        {/* Calendar */}
        <SimpleCalendar
          onDayPress={(day) => setSelectedDate(day.dateString)}
          selectedDate={selectedDate}
        />

        {/* Category Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={dynamicStyles.categoryFilterContainer}
          contentContainerStyle={dynamicStyles.categoryFilterContent}
        >
          <TouchableOpacity
            style={[
              dynamicStyles.categoryFilterButton,
              !selectedCategoryFilter && dynamicStyles.categoryFilterButtonActive,
            ]}
            onPress={() => setSelectedCategoryFilter(null)}
          >
            <Text
              style={[
                dynamicStyles.categoryFilterText,
                !selectedCategoryFilter && dynamicStyles.categoryFilterTextActive,
              ]}
            >
              {t('tasks.all')}
            </Text>
          </TouchableOpacity>
          {categories.map(category => (
            <TouchableOpacity
              key={category.id}
              style={[
                dynamicStyles.categoryFilterButton,
                selectedCategoryFilter === category.id && dynamicStyles.categoryFilterButtonActive,
                { borderColor: category.color },
              ]}
              onPress={() => setSelectedCategoryFilter(category.id)}
            >
              <Text style={dynamicStyles.categoryFilterIcon}>{category.icon}</Text>
              <Text
                style={[
                  dynamicStyles.categoryFilterText,
                  selectedCategoryFilter === category.id && dynamicStyles.categoryFilterTextActive,
                ]}
              >
                {taskCategoryLabel(category)}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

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

              const cancelled = task.status === 'cancelled';
              return (
                <View key={task.id} style={dynamicStyles.taskRow}>
                  {/* Time */}
                  <View style={dynamicStyles.timeContainer}>
                    <Text style={dynamicStyles.timeText}>{task.due_time || '\u2014'}</Text>
                    {task.duration != null && <Text style={dynamicStyles.durationText}>{task.duration}m</Text>}
                  </View>

                  {/* Timeline Line */}
                  <View style={dynamicStyles.timelineContainer}>
                    <TouchableOpacity
                      accessibilityRole="checkbox"
                      accessibilityLabel={task.title}
                      accessibilityState={{ checked: isCompleted, disabled: cancelled }}
                      disabled={cancelled}
                      onPress={() => void handleToggleTask(task.id)}
                      style={[
                        dynamicStyles.timelineDot,
                        isCompleted && dynamicStyles.timelineDotCompleted,
                      ]}
                    >
                      {isCompleted && <Ionicons name="checkmark" size={16} color={theme.text} />}
                      {cancelled && <Ionicons name="close" size={16} color={theme.textSecondary} />}
                    </TouchableOpacity>
                    {index < tasks.length - 1 && <View style={dynamicStyles.timelineLine} />}
                  </View>

                  {/* Task Card */}
                  <TouchableOpacity
                    style={[
                      dynamicStyles.taskCard,
                      { borderStartColor: category?.color || colors.primary },
                      isCompleted && dynamicStyles.taskCardCompleted,
                    ]}
                    onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}
                  >
                    <Text style={[dynamicStyles.taskTitle, isCompleted && dynamicStyles.taskTitleCompleted]}>
                      {task.title}
                    </Text>
                    {category && (
                      <View style={[dynamicStyles.categoryBadge, { backgroundColor: category.color }]}>
                        <Text style={dynamicStyles.categoryText}>{taskCategoryLabel(category)}</Text>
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
        style={dynamicStyles.addButtonFloating}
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
    borderStartWidth: 4,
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
  categoryFilterContainer: {
    marginTop: 20,
    marginBottom: 10,
  },
  categoryFilterContent: {
    paddingHorizontal: 20,
    gap: 10,
  },
  categoryFilterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    borderWidth: 2,
    borderColor: 'transparent',
    gap: 6,
  },
  categoryFilterButtonActive: {
    backgroundColor: theme.primary,
  },
  categoryFilterIcon: {
    fontSize: 16,
  },
  categoryFilterText: {
    ...typography.body,
    color: theme.text,
    fontSize: 14,
  },
  categoryFilterTextActive: {
    color: theme.text,
    fontWeight: '600',
  },
  addButtonFloating: {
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

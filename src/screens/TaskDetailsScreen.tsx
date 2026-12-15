import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { getTaskById, getTaskScope, getDb, deleteTask, getAllCategories } from '../database';
import { Task, Category } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { localTaskDate } from '../utils/taskSchedule';
import { taskCategoryLabel } from '../i18n/defaultLabels';

type NavigationProp = NativeStackNavigationProp<RootStackParamList, 'TaskDetails'>;
type RouteProps = RouteProp<RootStackParamList, 'TaskDetails'>;

export default function TaskDetailsScreen() {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProps>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [task, setTask] = useState<Task | null>(null);
  const [category, setCategory] = useState<Category | null>(null);

  useFocusEffect(useCallback(() => {
    const taskData = getTaskById(route.params.taskId);
    setTask(taskData);

    if (taskData) {
      const categories = getAllCategories();
      const cat = categories.find(c => c.id === taskData.category_id);
      setCategory(cat || null);
    }
  }, [route.params.taskId]));

  const handleDelete = () => {
    if (!task) return;
    const remove = async (wholeSeries: boolean) => {
      let occurrences: Task[] = [];
      try {
        getDb().withTransactionSync(() => {
          const current = getTaskById(task.id);
          if (!current) return;
          occurrences = getTaskScope(current, wholeSeries);
          for (const occurrence of occurrences) deleteTask(occurrence.id);
        });
      } catch (error) {
        Alert.alert(t('common.error'), String(error));
        return;
      }
      const results = await Promise.allSettled(
        occurrences.map(occurrence => syncTaskReminder({ ...occurrence, status: 'cancelled' })),
      );
      if (results.some(result => result.status === 'rejected')) {
        Alert.alert(t('tasks.reminder'), t('tasks.reminderCancellationFailed'));
      }
      navigation.goBack();
    };

    Alert.alert(
      t('common.delete'),
      t(task.series_id ? 'tasks.deleteScope' : 'tasks.deleteTaskConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t(task.series_id ? 'tasks.onlyOccurrence' : 'common.delete'), style: 'destructive', onPress: () => void remove(false) },
        ...(task.series_id
          ? [{ text: t('tasks.wholeSeries'), style: 'destructive' as const, onPress: () => void remove(true) }]
          : []),
      ]
    );
  };

  const handleEdit = () => {
    if (task) {
      navigation.navigate('EditTask', { taskId: task.id });
    }
  };

  const dynamicStyles = styles(theme);

  if (!task) {
    return (
      <SafeAreaView style={dynamicStyles.container}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
        </View>
        <View style={dynamicStyles.emptyState}>
          <Text style={dynamicStyles.emptyText}>{t('tasks.taskNotFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const reminderDate = getTaskReminderDate(task);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <DrawerMenuButton />
        <TouchableOpacity
          style={dynamicStyles.backButton}
          onPress={() => navigation.goBack()}
        >
          <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={dynamicStyles.headerTitle}>{t('tasks.details')}</Text>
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

      <ScrollView style={dynamicStyles.content}>
        {/* Task Title */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.taskTitle}>{task.title}</Text>
          {task.status === 'completed' && (
            <View style={dynamicStyles.completedBadge}>
              <Ionicons name="checkmark-circle" size={20} color={theme.success} />
              <Text style={dynamicStyles.completedText}>{t('tasks.completed')}</Text>
            </View>
          )}
        </View>

        {/* Category */}
        {category && (
          <View style={dynamicStyles.infoRow}>
            <View style={dynamicStyles.infoIcon}>
              <Ionicons name="pricetag-outline" size={24} color={theme.textSecondary} />
            </View>
            <View style={dynamicStyles.infoContent}>
              <Text style={dynamicStyles.infoLabel}>{t('tasks.category')}</Text>
              <View style={[dynamicStyles.categoryBadge, { backgroundColor: category.color }]}>
                <Text style={dynamicStyles.categoryText}>{taskCategoryLabel(category)}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Date */}
        <View style={dynamicStyles.infoRow}>
          <View style={dynamicStyles.infoIcon}>
            <Ionicons name="calendar-outline" size={24} color={theme.textSecondary} />
          </View>
          <View style={dynamicStyles.infoContent}>
            <Text style={dynamicStyles.infoLabel}>{t('tasks.date')}</Text>
            <Text style={dynamicStyles.infoValue}>
              {localTaskDate(task.due_date).toLocaleDateString(t('common.locale'), {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
              })}
            </Text>
          </View>
        </View>

        {/* Time */}
        {task.due_time && (
          <View style={dynamicStyles.infoRow}>
            <View style={dynamicStyles.infoIcon}>
              <Ionicons name="time-outline" size={24} color={theme.textSecondary} />
            </View>
            <View style={dynamicStyles.infoContent}>
              <Text style={dynamicStyles.infoLabel}>{t('tasks.time')}</Text>
              <Text style={dynamicStyles.infoValue}>{task.due_time}</Text>
            </View>
          </View>
        )}

        {reminderDate && (
          <View style={dynamicStyles.infoRow}>
            <View style={dynamicStyles.infoIcon}>
              <Ionicons name="notifications-outline" size={24} color={theme.textSecondary} />
            </View>
            <View style={dynamicStyles.infoContent}>
              <Text style={dynamicStyles.infoLabel}>{t('tasks.reminder')}</Text>
              <Text style={dynamicStyles.infoValue}>
                {reminderDate.toLocaleString(t('common.locale'), {
                  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
                })}
              </Text>
            </View>
          </View>
        )}

        {/* Duration */}
        {task.duration && (
          <View style={dynamicStyles.infoRow}>
            <View style={dynamicStyles.infoIcon}>
              <Ionicons name="hourglass-outline" size={24} color={theme.textSecondary} />
            </View>
            <View style={dynamicStyles.infoContent}>
              <Text style={dynamicStyles.infoLabel}>{t('tasks.duration')}</Text>
              <Text style={dynamicStyles.infoValue}>{task.duration} {t('tasks.minutes')}</Text>
            </View>
          </View>
        )}

        {/* Repeat */}
        {task.repeat_days && task.repeat_days.length > 0 && (
          <View style={dynamicStyles.infoRow}>
            <View style={dynamicStyles.infoIcon}>
              <Ionicons name="repeat-outline" size={24} color={theme.textSecondary} />
            </View>
            <View style={dynamicStyles.infoContent}>
              <Text style={dynamicStyles.infoLabel}>{t('tasks.recurrence')}</Text>
              <Text style={dynamicStyles.infoValue}>{task.repeat_days.join(', ')}</Text>
            </View>
          </View>
        )}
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
  backButton: {
    padding: 5,
  },
  headerTitle: {
    ...typography.h4,
    color: theme.text,
    flex: 1,
    marginStart: 15,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 15,
  },
  iconButton: {
    padding: 5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    paddingVertical: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.border,
  },
  taskTitle: {
    ...typography.h2,
    color: theme.text,
    marginBottom: 10,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
  },
  completedText: {
    ...typography.body,
    color: theme.success,
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    paddingVertical: 20,
    borderBottomWidth: 0.5,
    borderBottomColor: theme.border,
  },
  infoIcon: {
    width: 40,
    alignItems: 'center',
    marginEnd: 15,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    ...typography.caption,
    color: theme.textSecondary,
    marginBottom: 5,
  },
  infoValue: {
    ...typography.body,
    color: theme.text,
  },
  categoryBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  categoryText: {
    ...typography.caption,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  emptyText: {
    ...typography.h4,
    color: theme.textSecondary,
    marginTop: 20,
  },
});

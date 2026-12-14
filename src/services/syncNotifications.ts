import { getAllTasks, getAllHabits } from '../database';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { getHabitReminderPlan, habitReminderSignature, notificationService } from './notificationService';
import { syncTaskReminder } from './taskReminders';
import { syncTasbihReminders } from './tasbihReminders';

let habitSync: Promise<number> | undefined;

export const syncHabitReminders = (force = false): Promise<number> => {
  if (habitSync) return habitSync;
  habitSync = reconcileHabitReminders(force).finally(() => { habitSync = undefined; });
  return habitSync;
};

async function reconcileHabitReminders(force: boolean): Promise<number> {
  if (Platform.OS === 'web' || !notificationService.areRemindersEnabled()
    || (await Notifications.getPermissionsAsync()).status !== 'granted') return 0;
  const habits = getAllHabits({ throwOnError: true });
  const scheduled = await notificationService.getScheduledNotifications();
  const reminders = new Map<string, typeof scheduled>();
  for (const notification of scheduled) {
    const data = notification.content.data;
    if (data?.type !== 'habit' || typeof data.originalId !== 'string') continue;
    const group = reminders.get(data.originalId) ?? [];
    group.push(notification);
    reminders.set(data.originalId, group);
  }

  let count = 0;
  for (const habit of habits) {
    const handledTimes = new Set<string>();
    for (const time of habit.reminders ?? []) {
      const plan = getHabitReminderPlan(time, habit.repeat_days);
      if (!plan || handledTimes.has(plan.time)) continue;
      handledTimes.add(plan.time);
      const id = `habit_${habit.id}_${plan.time}`;
      const existing = reminders.get(id) ?? [];
      reminders.delete(id);
      const signature = habitReminderSignature(habit.title, plan);
      const valid = existing.length === (plan.weekdays.length || 1)
        && existing.every(notification => notification.content.data?.reminderSignature === signature);
      if (!force && valid) {
        count++;
      } else if (await notificationService.scheduleHabitReminder(habit.id, habit.title, plan.time, habit.repeat_days)) {
        count++;
      }
    }
  }
  for (const id of reminders.keys()) await notificationService.cancelNotification(id);
  return count;
}

/**
 * Resynchronise toutes les notifications pour les tâches et habitudes existantes
 * Utile après installation d'un nouveau build avec permissions
 */
export const syncAllNotifications = async () => {
  if (!notificationService.areRemindersEnabled()) return { tasksCount: 0, habitsCount: 0 };
  console.log('🔄 Starting notification sync...');
  
  let tasksCount = 0;
  
  try {
    const tasks = getAllTasks({ throwOnError: true });
    const scheduled = await notificationService.getScheduledNotifications();
    const scheduledTaskIds = new Set<string>();
    for (const notification of scheduled) {
      const data = notification.content.data;
      if (data?.type === 'task' && typeof data.taskId === 'string') {
        scheduledTaskIds.add(data.taskId);
      }
    }

    for (const task of tasks) {
      const hasScheduledReminder = scheduledTaskIds.delete(task.id);
      if (!task.reminder_enabled && !hasScheduledReminder) continue;
      try {
        if (await syncTaskReminder(task)) tasksCount++;
      } catch (error) {
        console.error('Task reminder sync failed:', error);
      }
    }

    for (const taskId of scheduledTaskIds) {
      await notificationService.cancelNotification(`task_${taskId}`);
    }

    if (await notificationService.requestPermissions()) {
      const habitsCount = await syncHabitReminders(true);
      await syncTasbihReminders();
      return { tasksCount, habitsCount };
    }
    return { tasksCount, habitsCount: 0 };
  } catch (error) {
    console.error('❌ Error during notification sync:', error);
    throw error;
  }
};

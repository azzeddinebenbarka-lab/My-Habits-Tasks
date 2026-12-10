import { getAllTasks, getAllHabits } from '../database';
import { notificationService } from './notificationService';
import { syncTaskReminder } from './taskReminders';

/**
 * Resynchronise toutes les notifications pour les tâches et habitudes existantes
 * Utile après installation d'un nouveau build avec permissions
 */
export const syncAllNotifications = async () => {
  console.log('🔄 Starting notification sync...');
  
  let tasksCount = 0;
  let habitsCount = 0;
  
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
        console.error(`Task reminder sync failed for ${task.id}:`, error);
      }
    }

    for (const taskId of scheduledTaskIds) {
      await notificationService.cancelNotification(`task_${taskId}`);
    }

    // 2. Synchroniser les notifications d'habitudes
    const habits = getAllHabits();
    console.log(`🎯 Found ${habits.length} habits`);
    
    for (const habit of habits) {
      if (habit.reminders && habit.reminders.length > 0) {
        try {
          for (const time of habit.reminders) {
            const scheduled = await notificationService.scheduleHabitReminder(
              habit.id,
              habit.title,
              time,
              habit.repeat_days
            );
            if (scheduled) habitsCount++;
          }
        } catch (error) {
          console.error(`❌ Error creating habit reminder for ${habit.title}:`, error);
        }
      }
    }
    
    console.log(`✅ Sync complete! Created ${tasksCount} task reminders and ${habitsCount} habit reminders`);
    return { tasksCount, habitsCount };
  } catch (error) {
    console.error('❌ Error during notification sync:', error);
    throw error;
  }
};

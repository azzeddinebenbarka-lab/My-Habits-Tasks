import type { Task } from '../types';
import { notificationService } from './notificationService';

type ReminderTask = Pick<Task, 'id' | 'title' | 'status' | 'due_date' | 'reminder_enabled'
  | 'reminder_time' | 'reminder_day_offset'>;

const pending = new Map<string, Promise<boolean>>();

export const getTaskReminderDate = (task: ReminderTask): Date | undefined => {
  if (task.status !== 'pending' || !task.reminder_enabled || !task.reminder_time) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(task.due_date)
    || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(task.reminder_time)) return;

  const date = new Date(`${task.due_date}T00:00:00`);
  if (!Number.isFinite(date.getTime())) return;
  if (task.reminder_day_offset === -1) date.setDate(date.getDate() - 1);
  const [hours, minutes] = task.reminder_time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

export const syncTaskReminder = (task: ReminderTask): Promise<boolean> => {
  const previous = pending.get(task.id) ?? Promise.resolve(false);
  const next = previous.catch(() => false).then(async () => {
    const date = getTaskReminderDate(task);
    if (date && date.getTime() > Date.now()) {
      return notificationService.scheduleTaskReminder(task.id, task.title, date);
    }
    await notificationService.cancelNotification(`task_${task.id}`);
    return false;
  });
  pending.set(task.id, next);
  return next.finally(() => {
    if (pending.get(task.id) === next) pending.delete(task.id);
  });
};

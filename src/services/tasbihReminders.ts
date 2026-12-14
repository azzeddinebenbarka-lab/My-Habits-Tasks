import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { i18n } from '../i18n';
import { getHabitReminderPlan, notificationService } from './notificationService';
import { tasbihCounters } from './tasbihCounters';

let queue = Promise.resolve();

export function syncTasbihReminders(): Promise<void> {
  const operation = queue.then(async () => {
    if (Platform.OS === 'web' || !notificationService.areRemindersEnabled()
      || (await Notifications.getPermissionsAsync()).status !== 'granted') return;

    await tasbihCounters.load();
    const scheduled = await notificationService.getScheduledNotifications();
    const existing = new Map<string, Notifications.NotificationRequest[]>();
    for (const request of scheduled) {
      const data = request.content.data;
      if (data?.type !== 'tasbih' || typeof data.originalId !== 'string') continue;
      const group = existing.get(data.originalId) ?? [];
      group.push(request);
      existing.set(data.originalId, group);
    }

    const title = i18n.t('tasbih.reminderTitle');
    let failed = false;
    for (const counter of tasbihCounters.getSnapshot().counters) {
      const plan = counter.reminderTime && getHabitReminderPlan(counter.reminderTime);
      if (!plan) continue;

      const id = counter.id;
      const signature = JSON.stringify([title, counter.name, plan.time]);
      const current = existing.get(id);
      existing.delete(id);
      if (current?.length === 1 && current[0].content.data?.signature === signature) continue;
      const scheduledNow = await notificationService.scheduleNotification({
        id, title, body: counter.name, hour: plan.hour, minute: plan.minute,
        data: { type: 'tasbih', counterId: id, signature },
      });
      if (!scheduledNow) failed = true;
    }
    for (const id of existing.keys()) await notificationService.cancelNotification(id);
    if (failed) throw new Error('Unable to sync Tasbih reminders');
  });
  queue = operation.catch(() => {});
  return operation;
}

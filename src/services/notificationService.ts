import { i18n } from '../i18n';
import { getHabitWeekday } from '../utils/habitSchedule';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Configuration des notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export interface NotificationConfig {
  id: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
  days?: number[]; // 0 = dimanche, 1 = lundi, etc.
  data?: any;
  channelId?: string;
  sound?: string;
}

const HABIT_SOUND = 'no_problem_notification_sound.mp3';
const [major, minor, patch] = (Updates.runtimeVersion ?? '').split('.').map(Number);
const customHabitSound = Platform.OS === 'android'
  && (major > 1 || (major === 1 && (minor > 2 || (minor === 2 && patch >= 1))));
const HABIT_CHANNEL = customHabitSound ? 'habit_reminders_sound_v1' : 'habit_reminders_v1';

export const getHabitReminderPlan = (time: string, days?: string[]) => {
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(time.trim());
  if (!match || Number(match[1]) > 23) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const weekdays = [...new Set(days?.map(getHabitWeekday).filter(day => day >= 0))].sort((a, b) => a - b);
  if (days?.length && !weekdays.length) return null;
  return { hour, minute, weekdays, time: `${String(hour).padStart(2, '0')}:${match[2]}` };
};

export const habitReminderSignature = (title: string, plan: NonNullable<ReturnType<typeof getHabitReminderPlan>>) =>
  JSON.stringify([HABIT_CHANNEL, title, plan.hour, plan.minute, plan.weekdays]);

const NOTIFICATION_IDS_KEY = '@notification_ids';
const REMINDER_PREFERENCE_KEY = 'notificationsEnabled';

class NotificationService {
  private notificationIds: Map<string, string[]> = new Map();
  private remindersEnabled = true;

  areRemindersEnabled(): boolean {
    return this.remindersEnabled;
  }

  async setRemindersEnabled(enabled: boolean): Promise<void> {
    await AsyncStorage.setItem(REMINDER_PREFERENCE_KEY, String(enabled));
    this.remindersEnabled = enabled;
    if (!enabled) await this.cancelAllNotifications();
  }

  async initialize() {
    try {
      this.remindersEnabled = (await AsyncStorage.getItem(REMINDER_PREFERENCE_KEY)) !== 'false';
      const saved = await AsyncStorage.getItem(NOTIFICATION_IDS_KEY);
      if (saved) this.notificationIds = new Map(JSON.parse(saved));
    } catch (error) {
      console.error('Error loading notification preferences:', error);
    }
    if (!this.remindersEnabled) await this.cancelAllNotifications();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: i18n.t('notifications.channelDefault'),
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
      await Notifications.setNotificationChannelAsync(HABIT_CHANNEL, {
        name: i18n.t('notifications.channelHabits'),
        importance: Notifications.AndroidImportance.HIGH,
        sound: customHabitSound ? HABIT_SOUND : 'default',
        vibrationPattern: [0, 250, 250, 250],
      });
    }

  }

  async requestPermissions(): Promise<boolean> {
    if (Platform.OS === 'web') return false;

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Failed to get notification permissions');
      return false;
    }

    return true;
  }

  async scheduleNotification(config: NotificationConfig): Promise<boolean> {
    if (!this.remindersEnabled) return false;
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      console.log('❌ No notification permission');
      return false;
    }

    const notificationIds: string[] = [];
    try {
      await this.cancelNotification(config.id);
      const times = config.days?.length ? config.days : [undefined];
      for (const day of times) {
        if (!this.remindersEnabled) throw new Error('Reminders disabled');
        const clock = { hour: config.hour, minute: config.minute, channelId: config.channelId ?? 'default' };
        const trigger = day === undefined
          ? { type: SchedulableTriggerInputTypes.DAILY as const, ...clock }
          : { type: SchedulableTriggerInputTypes.WEEKLY as const, weekday: day + 1, ...clock };
        notificationIds.push(await Notifications.scheduleNotificationAsync({
          content: {
            title: config.title,
            body: config.body,
            data: { ...config.data, originalId: config.id },
            sound: config.sound ?? true,
          },
          trigger,
        }));
      }
      if (!this.remindersEnabled) throw new Error('Reminders disabled');
      this.notificationIds.set(config.id, notificationIds);
      await this.saveNotificationIds();
      return true;
    } catch (error) {
      await Promise.allSettled(notificationIds.map(id => Notifications.cancelScheduledNotificationAsync(id)));
      console.error('Error scheduling notification:', error);
      return false;
    }
  }

  async cancelNotification(id: string): Promise<void> {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const storedIds = this.notificationIds.get(id) ?? [];
    const registered = scheduled.filter(notification => {
      const data = notification.content.data;
      return storedIds.includes(notification.identifier)
        || data?.originalId === id
        || (data?.type === 'task' && `task_${data.taskId}` === id);
    });
    for (const notification of registered) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
    if (this.notificationIds.has(id)) {
      this.notificationIds.delete(id);
      await this.saveNotificationIds();
    }
  }

  async cancelAllNotifications(): Promise<void> {
    await Notifications.cancelAllScheduledNotificationsAsync();
    this.notificationIds.clear();
    await this.saveNotificationIds();
    console.log('❌ Cancelled all notifications');
  }

  async getScheduledNotifications() {
    return await Notifications.getAllScheduledNotificationsAsync();
  }

  async sendImmediateNotification(title: string, body: string, data?: any) {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data,
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        channelId: 'default',
        seconds: 1,
      },
    });
  }

  private async saveNotificationIds() {
    try {
      const data = JSON.stringify(Array.from(this.notificationIds.entries()));
      await AsyncStorage.setItem(NOTIFICATION_IDS_KEY, data);
    } catch (error) {
      console.error('Error saving notification IDs:', error);
    }
  }

  // Méthodes spécifiques pour les habitudes
  async scheduleHabitReminder(habitId: string, habitName: string, time: string, days?: string[]) {
    const plan = getHabitReminderPlan(time, days);
    if (!plan) return false;
    return this.scheduleNotification({
      id: `habit_${habitId}_${plan.time}`,
      title: i18n.t('notifications.habitReminderTitle'),
      body: habitName,
      hour: plan.hour,
      minute: plan.minute,
      days: plan.weekdays,
      channelId: HABIT_CHANNEL,
      sound: customHabitSound ? HABIT_SOUND : undefined,
      data: { type: 'habit', habitId, reminderSignature: habitReminderSignature(habitName, plan) },
    });
  }

  async testHabitReminder(): Promise<boolean> {
    if (!(await this.requestPermissions())) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: i18n.t('notifications.habitReminderTitle'), body: 'Test', sound: customHabitSound ? HABIT_SOUND : true },
      trigger: { type: SchedulableTriggerInputTypes.TIME_INTERVAL, channelId: HABIT_CHANNEL, seconds: 5 },
    });
    return true;
  }

  async scheduleTaskReminder(taskId: string, taskTitle: string, date: Date) {
    try {
      // Annuler l'ancienne notification si elle existe
      await this.cancelNotification(`task_${taskId}`);
      if (!this.remindersEnabled || !(await this.requestPermissions()) || !this.remindersEnabled) return false;

      // Calculer les secondes jusqu'à la date cible
      const now = new Date();
      const secondsUntilReminder = Math.floor((date.getTime() - now.getTime()) / 1000);
      
      console.log(`📋 Scheduling task reminder: ${taskTitle}`);
      console.log(`   Target date: ${date.toLocaleString()}`);
      console.log(`   Seconds until reminder: ${secondsUntilReminder}`);
      
      if (secondsUntilReminder <= 0) {
        console.log('   ⚠️ Task reminder is in the past, skipping');
        return false;
      }

      // Planifier une notification unique
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: i18n.t('notifications.taskReminderTitle'),
          body: taskTitle,
          data: { type: 'task', taskId },
          sound: true,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date,
        },
      });

      if (!this.remindersEnabled) {
        await Notifications.cancelScheduledNotificationAsync(notificationId);
        return false;
      }
      // Sauvegarder l'ID
      this.notificationIds.set(`task_${taskId}`, [notificationId]);
      await this.saveNotificationIds();

      console.log(`✅ Scheduled task reminder for ${taskId} at ${date.toLocaleString()}`);
      console.log(`   Notification ID: ${notificationId}`);
      return true;
    } catch (error) {
      console.error('Error scheduling task reminder:', error);
      return false;
    }
  }

  async scheduleFocusReminder(time: string) {
    const [hour, minute] = time.split(':').map(Number);
    
    return await this.scheduleNotification({
      id: `focus_${time}`,
      title: i18n.t('notifications.focusReminderTitle'),
      body: i18n.t('notifications.focusReminderBody'),
      hour,
      minute,
      data: { type: 'focus' },
    });
  }
}

export const notificationService = new NotificationService();

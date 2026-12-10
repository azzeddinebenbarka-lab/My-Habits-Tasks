import { getHabitWeekday } from '../utils/habitSchedule';
import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import * as Device from 'expo-device';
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
}

const NOTIFICATION_IDS_KEY = '@notification_ids';

class NotificationService {
  private notificationIds: Map<string, string[]> = new Map();

  async initialize() {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    // Charger les IDs de notifications sauvegardés
    try {
      const saved = await AsyncStorage.getItem(NOTIFICATION_IDS_KEY);
      if (saved) {
        this.notificationIds = new Map(JSON.parse(saved));
      }
    } catch (error) {
      console.error('Error loading notification IDs:', error);
    }
  }

  async requestPermissions(): Promise<boolean> {
    if (!Device.isDevice) {
      console.log('Notifications only work on physical devices');
      return false;
    }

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
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      console.log('❌ No notification permission');
      return false;
    }

    try {
      // Annuler les notifications existantes pour cet ID
      await this.cancelNotification(config.id);

      const notificationIds: string[] = [];

      if (config.days && config.days.length > 0) {
        // Notification récurrente pour des jours spécifiques
        console.log(`📅 Scheduling recurring notifications for days:`, config.days);
        for (const day of config.days) {
          const weekday = day === 0 ? 1 : day + 1; // Expo utilise 1-7 (1=dimanche, 2=lundi, etc.)
          console.log(`  Creating notification for day ${day} (weekday ${weekday}) at ${config.hour}:${config.minute}`);
          
          const notificationId = await Notifications.scheduleNotificationAsync({
            content: {
              title: config.title,
              body: config.body,
              data: { ...config.data, originalId: config.id },
              sound: true,
            },
            trigger: {
              type: SchedulableTriggerInputTypes.WEEKLY,
              weekday,
              hour: config.hour,
              minute: config.minute,
            },
          });
          console.log(`    ✅ Notification ID: ${notificationId}`);
          notificationIds.push(notificationId);
        }
      } else {
        // Notification quotidienne
        console.log(`📅 Scheduling daily notification at ${config.hour}:${config.minute}`);
        const notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: config.title,
            body: config.body,
            data: { ...config.data, originalId: config.id },
            sound: true,
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DAILY,
            hour: config.hour,
            minute: config.minute,
          },
        });
        console.log(`  ✅ Notification ID: ${notificationId}`);
        notificationIds.push(notificationId);
      }

      // Sauvegarder les IDs
      this.notificationIds.set(config.id, notificationIds);
      await this.saveNotificationIds();

      console.log(`✅ Scheduled ${notificationIds.length} notification(s) for ${config.id}`);
      return true;
    } catch (error) {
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
    const [hour, minute] = time.split(':').map(Number);
    
    console.log(`🔔 Scheduling habit reminder: ${habitName} at ${time}, days:`, days);
    console.log(`   Hour: ${hour}, Minute: ${minute}`);
    
    const dayNumbers = [...new Set(days?.map(getHabitWeekday).filter(day => day >= 0))];
    if (days?.length && dayNumbers.length === 0) return false;

    const result = await this.scheduleNotification({
      id: `habit_${habitId}_${time}`,
      title: '⏰ Rappel d\'habitude',
      body: habitName,
      hour,
      minute,
      days: dayNumbers,
      data: { type: 'habit', habitId },
    });
    
    console.log(`  Result: ${result ? '✅ SUCCESS' : '❌ FAILED'}`);
    
    return result;
  }

  async scheduleTaskReminder(taskId: string, taskTitle: string, date: Date) {
    try {
      // Annuler l'ancienne notification si elle existe
      await this.cancelNotification(`task_${taskId}`);
      if (!(await this.requestPermissions())) return false;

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
          title: '📋 Rappel de tâche',
          body: taskTitle,
          data: { type: 'task', taskId },
          sound: true,
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date,
        },
      });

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
      title: '🎯 Focus Time',
      body: 'Time for a focus session!',
      hour,
      minute,
      data: { type: 'focus' },
    });
  }
}

export const notificationService = new NotificationService();

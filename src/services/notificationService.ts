import * as Notifications from 'expo-notifications';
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
    if (!hasPermission) return false;

    try {
      // Annuler les notifications existantes pour cet ID
      await this.cancelNotification(config.id);

      const notificationIds: string[] = [];

      if (config.days && config.days.length > 0) {
        // Notification récurrente pour des jours spécifiques
        for (const day of config.days) {
          const notificationId = await Notifications.scheduleNotificationAsync({
            content: {
              title: config.title,
              body: config.body,
              data: { ...config.data, originalId: config.id },
              sound: true,
            },
            trigger: {
              channelId: 'default',
              weekday: day === 0 ? 1 : day + 1, // Expo utilise 1-7 au lieu de 0-6
              hour: config.hour,
              minute: config.minute,
              repeats: true,
            },
          });
          notificationIds.push(notificationId);
        }
      } else {
        // Notification quotidienne
        const notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: config.title,
            body: config.body,
            data: { ...config.data, originalId: config.id },
            sound: true,
          },
          trigger: {
            channelId: 'default',
            hour: config.hour,
            minute: config.minute,
            repeats: true,
          },
        });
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
    const notificationIds = this.notificationIds.get(id);
    if (notificationIds) {
      for (const notifId of notificationIds) {
        await Notifications.cancelScheduledNotificationAsync(notifId);
      }
      this.notificationIds.delete(id);
      await this.saveNotificationIds();
      console.log(`❌ Cancelled notification(s) for ${id}`);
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
    
    const dayNumbers = days?.map(day => {
      const dayMap: { [key: string]: number } = {
        'Mon': 1, 'Tue': 2, 'Wed': 3, 'Thu': 4,
        'Fri': 5, 'Sat': 6, 'Sun': 0
      };
      return dayMap[day];
    });

    return await this.scheduleNotification({
      id: `habit_${habitId}_${time}`,
      title: '⏰ Habit Reminder',
      body: `Time to complete: ${habitName}`,
      hour,
      minute,
      days: dayNumbers,
      data: { type: 'habit', habitId },
    });
  }

  async scheduleTaskReminder(taskId: string, taskTitle: string, date: Date) {
    return await this.scheduleNotification({
      id: `task_${taskId}`,
      title: '📋 Task Reminder',
      body: taskTitle,
      hour: date.getHours(),
      minute: date.getMinutes(),
      data: { type: 'task', taskId },
    });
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

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { notificationService } from '../services/notificationService';
import * as Notifications from 'expo-notifications';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  date: Date;
  read: boolean;
  type: 'task' | 'habit' | 'system';
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    // Get all scheduled notifications
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    
    const items: NotificationItem[] = scheduled.map(notif => ({
      id: notif.identifier,
      title: notif.content.title || '',
      body: notif.content.body || '',
      date: notif.trigger && 'date' in notif.trigger ? new Date(notif.trigger.date) : new Date(),
      read: false,
      type: 'task',
    }));

    setNotifications(items.sort((a, b) => b.date.getTime() - a.date.getTime()));
  };

  const markAsRead = (id: string) => {
    setNotifications(prev =>
      prev.map(n => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const deleteNotification = async (id: string) => {
    await Notifications.cancelScheduledNotificationAsync(id);
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const clearAll = async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    setNotifications([]);
  };

  const formatDate = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return t('notifications.justNow');
    if (minutes < 60) return t('notifications.minutesAgo', { count: minutes });
    if (hours < 24) return t('notifications.hoursAgo', { count: hours });
    if (days < 7) return t('notifications.daysAgo', { count: days });
    
    return date.toLocaleDateString();
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'task':
        return 'checkbox-outline';
      case 'habit':
        return 'repeat-outline';
      default:
        return 'information-circle-outline';
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={dynamicStyles.title}>{t('notifications.title')}</Text>
        {notifications.length > 0 && (
          <TouchableOpacity onPress={clearAll}>
            <Text style={dynamicStyles.clearButton}>{t('notifications.clearAll')}</Text>
          </TouchableOpacity>
        )}
        {notifications.length === 0 && <View style={{ width: 60 }} />}
      </View>

      <ScrollView style={dynamicStyles.content}>
        {notifications.length === 0 ? (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="notifications-off-outline" size={64} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyTitle}>{t('notifications.noNotifications')}</Text>
            <Text style={dynamicStyles.emptySubtitle}>{t('notifications.noNotificationsDesc')}</Text>
          </View>
        ) : (
          notifications.map((notification) => (
            <View
              key={notification.id}
              style={[
                dynamicStyles.notificationCard,
                !notification.read && dynamicStyles.unreadCard,
              ]}
            >
              <View style={dynamicStyles.iconContainer}>
                <Ionicons
                  name={getIcon(notification.type) as any}
                  size={24}
                  color={notification.read ? theme.textSecondary : theme.primary}
                />
              </View>
              <TouchableOpacity
                style={dynamicStyles.notificationContent}
                onPress={() => markAsRead(notification.id)}
              >
                <Text style={dynamicStyles.notificationTitle}>{notification.title}</Text>
                <Text style={dynamicStyles.notificationBody}>{notification.body}</Text>
                <Text style={dynamicStyles.notificationDate}>{formatDate(notification.date)}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={dynamicStyles.deleteButton}
                onPress={() => deleteNotification(notification.id)}
              >
                <Ionicons name="close" size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          ))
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
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  title: {
    ...typography.h2,
    color: theme.text,
  },
  clearButton: {
    ...typography.body,
    color: theme.primary,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    ...typography.h3,
    color: theme.text,
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: theme.cardBackground,
    marginHorizontal: 20,
    marginTop: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  unreadCard: {
    borderColor: theme.primary,
    backgroundColor: theme.primary + '10',
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  notificationContent: {
    flex: 1,
  },
  notificationTitle: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  notificationBody: {
    ...typography.body,
    color: theme.textSecondary,
    marginBottom: 8,
  },
  notificationDate: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  deleteButton: {
    padding: 4,
    marginLeft: 8,
  },
});

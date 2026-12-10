import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { notificationService } from '../services/notificationService';
import { syncAllNotifications } from '../services/syncNotifications';
import * as Notifications from 'expo-notifications';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  date: Date;
  read: boolean;
  type: 'task' | 'habit' | 'system' | 'upcoming';
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadNotifications();
    
    // Listen for new notifications
    const subscription = Notifications.addNotificationReceivedListener(notification => {
      loadNotifications();
    });
    
    return () => subscription.remove();
  }, []);

  const loadNotifications = async () => {
    try {
      console.log('📱 Loading notifications...');
      
      // Get all scheduled (upcoming) notifications
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      console.log(`✅ Found ${scheduled.length} scheduled notifications:`, scheduled);
      setUpcomingCount(scheduled.length);
      
      // Get notification history from presented notifications
      const presented = await Notifications.getPresentedNotificationsAsync();
      console.log(`📜 Found ${presented.length} presented notifications`);
      
      const items: NotificationItem[] = [
        // Add upcoming scheduled notifications
        ...scheduled.slice(0, 5).map(notif => {
          console.log('Scheduled notification:', {
            id: notif.identifier,
            title: notif.content.title,
            trigger: notif.trigger
          });
          return {
            id: notif.identifier,
            title: notif.content.title || t('notifications.reminder'),
            body: notif.content.body || '',
            date: notif.trigger && 'date' in notif.trigger ? new Date(notif.trigger.date) : new Date(),
            read: false,
            type: 'upcoming' as const,
          };
        }),
        // Add presented notifications
        ...presented.map(notif => ({
          id: notif.request.identifier,
          title: notif.request.content.title || '',
          body: notif.request.content.body || '',
          date: new Date(notif.date),
          read: true,
          type: (notif.request.content.data?.type || 'system') as 'task' | 'habit' | 'system',
        }))
      ];

      console.log(`📋 Total items to display: ${items.length}`);
      setNotifications(items.sort((a, b) => b.date.getTime() - a.date.getTime()));
    } catch (error) {
      console.error('❌ Error loading notifications:', error);
      setNotifications([]);
      setUpcomingCount(0);
    }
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

  const handleSync = async () => {
    setRefreshing(true);
    try {
      const result = await syncAllNotifications();
      console.log('Sync result:', result);
      await loadNotifications();
    } catch (error) {
      console.error('Sync error:', error);
    } finally {
      setRefreshing(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadNotifications();
    setRefreshing(false);
  };

  const formatDate = (date: Date) => {
    const now = new Date();
    const diff = date.getTime() - now.getTime();
    const diffPast = now.getTime() - date.getTime();
    
    // Future dates (upcoming notifications)
    if (diff > 0) {
      const minutes = Math.floor(diff / 60000);
      const hours = Math.floor(minutes / 60);
      const days = Math.floor(hours / 24);
      
      if (minutes < 60) return t('notifications.inMinutes', { count: minutes });
      if (hours < 24) return t('notifications.inHours', { count: hours });
      if (days < 7) return t('notifications.inDays', { count: days });
      return date.toLocaleDateString();
    }
    
    // Past dates
    const minutes = Math.floor(diffPast / 60000);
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
      case 'upcoming':
        return 'time-outline';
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
        <View>
          <Text style={dynamicStyles.title}>{t('notifications.title')}</Text>
          {upcomingCount > 0 && (
            <Text style={dynamicStyles.subtitle}>
              {t('notifications.upcomingCount', { count: upcomingCount })}
            </Text>
          )}
        </View>
        {notifications.length > 0 && (
          <TouchableOpacity onPress={clearAll}>
            <Text style={dynamicStyles.clearButton}>{t('notifications.clearAll')}</Text>
          </TouchableOpacity>
        )}
        {notifications.length === 0 && <View style={{ width: 60 }} />}
      </View>

      <ScrollView 
        style={dynamicStyles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        {notifications.length === 0 ? (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="notifications-off-outline" size={64} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyTitle}>{t('notifications.noNotifications')}</Text>
            <Text style={dynamicStyles.emptySubtitle}>
              {t('notifications.noNotificationsDesc')}
            </Text>
            <Text style={dynamicStyles.emptyHint}>
              {t('notifications.createRemindersHint')}
            </Text>
            
            {/* Bouton de synchronisation - icône seulement */}
            <TouchableOpacity
              style={dynamicStyles.syncButton}
              onPress={handleSync}
              disabled={refreshing}
            >
              <Ionicons 
                name="sync-outline"
                size={24} 
                color="#FFFFFF"
              />
            </TouchableOpacity>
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
    fontSize: typography.h2.fontSize,
    lineHeight: typography.h2.lineHeight,
    fontWeight: '700' as const,
    color: theme.text,
  },
  subtitle: {
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    color: theme.textSecondary,
    marginTop: 4,
  },
  clearButton: {
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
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
    fontSize: typography.h3.fontSize,
    lineHeight: typography.h3.lineHeight,
    fontWeight: '600' as const,
    color: theme.text,
    marginTop: 16,
    textAlign: 'center' as const,
  },
  emptySubtitle: {
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  emptyHint: {
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    color: theme.textSecondary,
    marginTop: 16,
    textAlign: 'center' as const,
    fontStyle: 'italic',
  },
  syncButton: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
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
    backgroundColor: `${theme.primary}10`,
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
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    color: theme.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  notificationBody: {
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    color: theme.textSecondary,
    marginBottom: 8,
  },
  notificationDate: {
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    color: theme.textSecondary,
  },
  deleteButton: {
    padding: 4,
    marginLeft: 8,
  },
});

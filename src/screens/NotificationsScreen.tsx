import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { notificationService } from '../services/notificationService';
import { syncAllNotifications } from '../services/syncNotifications';
import { getNextScheduledDate } from '../services/nextReminder';
import * as Notifications from 'expo-notifications';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  date: Date | null;
  type: 'task' | 'habit' | 'system' | 'upcoming';
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [showScheduled, setShowScheduled] = useState(false);
  const requestId = useRef(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadNotifications();
    
    // Listen for new notifications
    const subscription = Notifications.addNotificationReceivedListener(() => {
      loadNotifications();
    });
    
    return () => subscription.remove();
  }, []);

  const loadNotifications = async () => {
    const request = ++requestId.current;
    try {
      const [scheduled, presented] = await Promise.all([
        Notifications.getAllScheduledNotificationsAsync(),
        Notifications.getPresentedNotificationsAsync(),
      ]);
      const upcoming = await Promise.all(scheduled.map(async (notification): Promise<NotificationItem> => ({
        id: notification.identifier,
        title: notification.content.title || t('notifications.reminder'),
        body: notification.content.body || '',
        date: await getNextScheduledDate(notification.trigger).catch(() => null),
        type: 'upcoming',
      })));
      const received = presented.map((notification): NotificationItem => ({
        id: notification.request.identifier,
        title: notification.request.content.title || '',
        body: notification.request.content.body || '',
        date: new Date(notification.date),
        type: (notification.request.content.data?.type || 'system') as 'task' | 'habit' | 'system',
      }));

      if (request !== requestId.current) return;
      received.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0));
      upcoming.sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity));
      setNotifications([...received, ...upcoming]);
    } catch (error) {
      console.error('Error loading notifications:', error);
    }
  };

  const dismissReceived = async (id?: string) => {
    try {
      if (id) await Notifications.dismissNotificationAsync(id);
      else await Notifications.dismissAllNotificationsAsync();
      await loadNotifications();
    } catch {
      Alert.alert(t('common.error'), t('notifications.changeError'));
    }
  };

  const handleSync = async () => {
    setRefreshing(true);
    try {
      const result = await syncAllNotifications();
      console.log('Sync result:', result);
      await loadNotifications();
    } catch (error) {
      console.error('Sync error:', error);
      Alert.alert(t('common.error'), t('notifications.changeError'));
    } finally {
      setRefreshing(false);
    }
  };

  const handleTestSound = async () => {
    try {
      const scheduled = await notificationService.testHabitReminder();
      Alert.alert(t('notifications.title'), t(scheduled ? 'notifications.soundTestScheduled' : 'notifications.soundTestFailed'));
    } catch {
      Alert.alert(t('common.error'), t('notifications.soundTestFailed'));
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
  const received = notifications.filter(item => item.type !== 'upcoming');
  const upcoming = notifications.filter(item => item.type === 'upcoming');

  const renderNotification = (notification: NotificationItem) => {
    const scheduled = notification.type === 'upcoming';
    return (
      <View key={notification.id} style={[dynamicStyles.notificationCard, scheduled && dynamicStyles.unreadCard]}>
        <View style={dynamicStyles.iconContainer}>
          <Ionicons name={getIcon(notification.type)} size={24} color={scheduled ? theme.primary : theme.textSecondary} />
        </View>
        <View style={dynamicStyles.notificationContent}>
          <Text style={dynamicStyles.notificationTitle}>{notification.title}</Text>
          <Text style={dynamicStyles.notificationBody}>{notification.body}</Text>
          <Text style={dynamicStyles.notificationDate}>{notification.date
            ? scheduled
              ? notification.date.toLocaleString(language, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
              : formatDate(notification.date)
            : t('notifications.scheduledTimeUnavailable')}</Text>
        </View>
        {!scheduled && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('notifications.dismissReceived')}
            style={dynamicStyles.deleteButton} onPress={() => void dismissReceived(notification.id)}>
            <Ionicons name="close" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <View>
          <Text style={dynamicStyles.title}>{t('notifications.title')}</Text>
          {upcoming.length > 0 && (
            <Text style={dynamicStyles.subtitle}>
              {t('notifications.upcomingCount', { count: upcoming.length })}
            </Text>
          )}
        </View>
        {received.length > 0 && (
          <TouchableOpacity accessibilityRole="button" onPress={() => void dismissReceived()}>
            <Text style={dynamicStyles.clearButton}>{t('notifications.clearReceived')}</Text>
          </TouchableOpacity>
        )}
        {received.length === 0 && <View style={{ width: 60 }} />}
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
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 20, marginVertical: 12 }}>
          <TouchableOpacity accessibilityRole="button" onPress={handleSync} disabled={refreshing}>
            <Text style={{ color: theme.primary }}>{t('notifications.repairReminders')}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" onPress={handleTestSound}>
            <Text style={{ color: theme.primary }}>{t('notifications.testSound')}</Text>
          </TouchableOpacity>
        </View>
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
            
          </View>
        ) : (
          <>
            <Text accessibilityRole="header" style={dynamicStyles.groupTitle}>{t('notifications.received')}</Text>
            {received.length ? received.map(renderNotification) : (
              <Text style={dynamicStyles.emptyHint}>{t('notifications.noReceived')}</Text>
            )}
            {upcoming.length > 0 && (
              <>
                <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: showScheduled }}
                  style={dynamicStyles.scheduleHeading} onPress={() => setShowScheduled(value => !value)}>
                  <Text style={dynamicStyles.groupTitle}>{t('notifications.upcomingCount', { count: upcoming.length })}</Text>
                  <Ionicons name={showScheduled ? 'chevron-up' : 'chevron-down'} size={20} color={theme.primary} />
                </TouchableOpacity>
                {showScheduled && upcoming.map(renderNotification)}
              </>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  groupTitle: { color: theme.text, fontSize: 16, fontWeight: '700', paddingVertical: 8 },
  scheduleHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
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

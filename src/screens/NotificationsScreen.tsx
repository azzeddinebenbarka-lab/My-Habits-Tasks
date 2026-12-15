import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { Theme } from '../theme/themes';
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

function getReminderTitleKey(type: unknown): string | undefined {
  switch (type) {
    case 'task': return 'notifications.taskReminderTitle';
    case 'habit': return 'notifications.habitReminderTitle';
    case 'focus': return 'notifications.focusReminderTitle';
    case 'tasbih': return 'tasbih.reminderTitle';
    default: return undefined;
  }
}

export default function NotificationsScreen() {
  const navigation = useNavigation();
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeTab, setActiveTab] = useState<'received' | 'scheduled'>('received');
  const requestId = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadNotifications();
    
    // Listen for new notifications
    const subscription = Notifications.addNotificationReceivedListener(() => {
      loadNotifications();
    });
    
    return () => subscription.remove();
  }, [language]);

  const loadNotifications = async () => {
    const request = ++requestId.current;
    try {
      const [scheduled, presented] = await Promise.all([
        Notifications.getAllScheduledNotificationsAsync(),
        Notifications.getPresentedNotificationsAsync(),
      ]);
      const localizeTitle = (content: Notifications.NotificationContent) => {
        const key = getReminderTitleKey(content.data?.type);
        return key ? t(key) : content.title || t('notifications.reminder');
      };
      const upcoming = await Promise.all(scheduled.map(async (notification): Promise<NotificationItem> => ({
        id: notification.identifier,
        title: localizeTitle(notification.content),
        body: notification.content.body || '',
        date: await getNextScheduledDate(notification.trigger).catch(() => null),
        type: 'upcoming',
      })));
      const received = presented.map((notification): NotificationItem => ({
        id: notification.request.identifier,
        title: localizeTitle(notification.request.content),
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
    } finally {
      if (request === requestId.current) setLoading(false);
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
    const diffPast = Math.max(0, Date.now() - date.getTime());
    // Past dates
    const minutes = Math.floor(diffPast / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return t('notifications.justNow');
    if (minutes < 60) return t('notifications.minutesAgo', { count: minutes });
    if (hours < 24) return t('notifications.hoursAgo', { count: hours });
    if (days < 7) return t('notifications.daysAgo', { count: days });
    
    return date.toLocaleDateString(language);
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
  const scheduledTab = activeTab === 'scheduled';

  const renderNotification = (notification: NotificationItem) => {
    const scheduled = notification.type === 'upcoming';
    return (
      <View key={notification.id} style={[dynamicStyles.notificationCard, scheduled && dynamicStyles.scheduledCard]}>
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
        <DrawerMenuButton />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')}
          style={dynamicStyles.iconButton} onPress={() => navigation.goBack()}>
          <DirectionalIcon name="arrow-back" size={23} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={dynamicStyles.title}>{t('notifications.title')}</Text>
      </View>

      <View accessibilityRole="tablist" style={dynamicStyles.tabs}>
        {([
          ['received', 'notifications.receivedTab', received.length],
          ['scheduled', 'notifications.scheduledTab', upcoming.length],
        ] as const).map(([tab, label, count]) => {
          const selected = activeTab === tab;
          return (
            <TouchableOpacity key={tab} accessibilityRole="tab" accessibilityState={{ selected }}
              style={[dynamicStyles.tab, selected && dynamicStyles.selectedTab]} onPress={() => setActiveTab(tab)}>
              <Text style={[dynamicStyles.tabLabel, selected && dynamicStyles.selectedTabLabel]}>
                {t(label)}
              </Text>
              <Text style={[dynamicStyles.count, selected && dynamicStyles.selectedCount]}>{count}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {scheduledTab ? (
        <View style={dynamicStyles.toolbar}>
          <TouchableOpacity accessibilityRole="button" style={dynamicStyles.toolButton} onPress={handleSync} disabled={refreshing}>
            <Ionicons name="sync-outline" size={18} color={theme.primary} />
            <Text style={dynamicStyles.toolLabel}>{t('notifications.repairReminders')}</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={dynamicStyles.toolButton} onPress={handleTestSound}>
            <Ionicons name="volume-medium-outline" size={18} color={theme.primary} />
            <Text style={dynamicStyles.toolLabel}>{t('notifications.testSound')}</Text>
          </TouchableOpacity>
        </View>
      ) : received.length > 0 && (
        <View style={[dynamicStyles.toolbar, dynamicStyles.receivedToolbar]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('notifications.clearReceived')}
            style={dynamicStyles.toolButton} onPress={() => void dismissReceived()}>
            <Ionicons name="trash-outline" size={18} color={theme.primary} />
            <Text style={dynamicStyles.toolLabel}>{t('notifications.clearAll')}</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        key={activeTab}
        data={scheduledTab ? upcoming : received}
        keyExtractor={item => item.id}
        renderItem={({ item }) => renderNotification(item)}
        refreshing={refreshing || loading}
        onRefresh={onRefresh}
        contentContainerStyle={dynamicStyles.list}
        ListEmptyComponent={loading ? null : (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name={scheduledTab ? 'time-outline' : 'notifications-off-outline'} size={34} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyTitle}>
              {t(scheduledTab ? 'notifications.noScheduled' : 'notifications.noReceived')}
            </Text>
            {scheduledTab && <Text style={dynamicStyles.emptyHint}>{t('notifications.createRemindersHint')}</Text>}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = (theme: Theme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 14 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 26, fontWeight: '700', color: theme.text },
  tabs: { flexDirection: 'row', padding: 4, marginHorizontal: 16, borderRadius: 16, backgroundColor: theme.cardBackground, borderWidth: 1, borderColor: theme.border, gap: 4 },
  tab: { flex: 1, minHeight: 48, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 5 },
  selectedTab: { backgroundColor: theme.background },
  tabLabel: { flexShrink: 1, color: theme.textSecondary, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  selectedTabLabel: { color: theme.primary, fontWeight: '700' },
  count: { color: theme.textSecondary, backgroundColor: theme.background, borderRadius: 12, paddingHorizontal: 6, paddingVertical: 2, fontVariant: ['tabular-nums'], fontSize: 12 },
  selectedCount: { color: theme.primary, backgroundColor: theme.cardBackground },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  receivedToolbar: { justifyContent: 'flex-end' },
  toolButton: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 8, gap: 5 },
  toolLabel: { flexShrink: 1, color: theme.primary, fontSize: 13, fontWeight: '600' },
  list: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24 },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyTitle: { color: theme.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  emptyHint: { color: theme.textSecondary, textAlign: 'center', lineHeight: 20 },
  notificationCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: theme.cardBackground, borderColor: theme.border, borderWidth: 1, borderRadius: 16, padding: 12, marginBottom: 10 },
  scheduledCard: { borderColor: theme.primary + '65' },
  iconContainer: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.background, alignItems: 'center', justifyContent: 'center' },
  notificationContent: { flex: 1, gap: 4 },
  notificationTitle: { color: theme.text, fontSize: 16, fontWeight: '700' },
  notificationBody: { color: theme.textSecondary, fontSize: 14 },
  notificationDate: { color: theme.textSecondary, fontSize: 13 },
  deleteButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});

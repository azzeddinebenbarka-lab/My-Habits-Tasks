import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, TouchableOpacity, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors, typography } from '../theme';
import { getUserProfile, getAllHabits, getAllTasks, getHabitLogs } from '../database';
import { calculateCurrentStreak } from '../utils';
import { UserProfile, Stats } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { authService } from '../services/authService';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [stats, setStats] = useState<Stats>({
    tasks_done: 0,
    habits_done: 0,
    focus_sessions: 0,
    top_streak: 0,
    weekly_tasks: [0, 0, 0, 0, 0, 0, 0],
  });

  const currentUser = authService.getCurrentUser();

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const loadData = async () => {
    const profile = getUserProfile();
    setUser(profile);

    // Charger l'avatar depuis AsyncStorage
    try {
      const extraData = await AsyncStorage.getItem('userProfileExtra');
      if (extraData) {
        const extra = JSON.parse(extraData);
        setAvatarUri(extra.avatarUri || null);
      }
    } catch (error) {
      console.error('Error loading avatar:', error);
    }

    const tasks = getAllTasks();
    const habits = getAllHabits();

    const tasksDone = tasks.filter(t => t.status === 'completed').length;
    const habitsDone = habits.reduce((acc, habit) => {
      const logs = getHabitLogs(habit.id);
      return acc + logs.filter(l => l.status === 'done').length;
    }, 0);

    let topStreak = 0;
    habits.forEach(habit => {
      const streak = calculateCurrentStreak(habit.id);
      if (streak > topStreak) topStreak = streak;
    });

    // Calculate weekly tasks (last 7 days)
    const weeklyTasks: number[] = [];
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      const completedOnDay = tasks.filter(t => 
        t.status === 'completed' && t.due_date.startsWith(dateStr)
      ).length;
      weeklyTasks.push(completedOnDay);
    }

    setStats({
      tasks_done: tasksDone,
      habits_done: habitsDone,
      focus_sessions: 0, // TODO: Add focus sessions tracking
      top_streak: topStreak,
      weekly_tasks: weeklyTasks,
    });
  };

  const xpPercentage = user ? (user.xp / 200) * 100 : 0;

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <ScrollView 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
            colors={[theme.primary]}
          />
        }
      >
        {/* Header */}
        <View style={dynamicStyles.header}>
          <View>
            <Text style={dynamicStyles.title}>{t('home.title')}</Text>
            <Text style={dynamicStyles.subtitle}>{t('home.greeting')}, {currentUser?.name || 'User'}!</Text>
          </View>
          <View style={dynamicStyles.headerButtons}>
            <TouchableOpacity
              style={dynamicStyles.iconButton}
              onPress={() => navigation.navigate('Notifications' as never)}
            >
              <Ionicons name="notifications-outline" size={24} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity
              style={dynamicStyles.iconButton}
              onPress={() => navigation.navigate('Settings')}
            >
              <Ionicons name="settings-outline" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Card */}
        <TouchableOpacity 
          style={dynamicStyles.profileCard}
          onPress={() => navigation.navigate('Profile')}
          activeOpacity={0.7}
        >
          <View style={dynamicStyles.profileHeader}>
            <View style={dynamicStyles.avatarContainer}>
              {avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={dynamicStyles.avatarImage}
                />
              ) : (
                <Ionicons name="person" size={40} color="#FFFFFF" />
              )}
            </View>
            <View style={dynamicStyles.profileInfo}>
              <Text style={dynamicStyles.userName}>{currentUser?.name || user?.name || 'User'}</Text>
              <Text style={dynamicStyles.userLevel}>{t('home.level')} {user?.level || 1}</Text>
            </View>
            <View style={dynamicStyles.levelBadge}>
              <Ionicons name="trophy" size={24} color={theme.warning} />
            </View>
          </View>

          {/* XP Bar */}
          <View style={dynamicStyles.xpContainer}>
            <View style={dynamicStyles.xpHeader}>
              <Text style={dynamicStyles.xpText}>{t('home.xpProgress')}</Text>
              <Text style={dynamicStyles.xpValue}>{user?.xp || 0}/200</Text>
            </View>
            <View style={dynamicStyles.xpBar}>
              <View style={[dynamicStyles.xpFill, { width: `${xpPercentage}%` }]} />
            </View>
          </View>

          {/* Mini Stats */}
          <View style={dynamicStyles.miniStats}>
            <View style={dynamicStyles.miniStatItem}>
              <Text style={dynamicStyles.miniStatValue}>{stats.tasks_done}</Text>
              <Text style={dynamicStyles.miniStatLabel}>{t('home.tasks')}</Text>
            </View>
            <View style={dynamicStyles.miniStatDivider} />
            <View style={dynamicStyles.miniStatItem}>
              <Text style={dynamicStyles.miniStatValue}>{stats.habits_done}</Text>
              <Text style={dynamicStyles.miniStatLabel}>{t('home.habits')}</Text>
            </View>
            <View style={dynamicStyles.miniStatDivider} />
            <View style={dynamicStyles.miniStatItem}>
              <Text style={dynamicStyles.miniStatValue}>{stats.focus_sessions}</Text>
              <Text style={dynamicStyles.miniStatLabel}>{t('home.focus')}</Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Quick Stats */}
        <View style={dynamicStyles.quickStats}>
          <View style={dynamicStyles.quickStatCard}>
            <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.primary + '20' }]}>
              <Ionicons name="checkmark-circle" size={28} color={theme.primary} />
            </View>
            <Text style={dynamicStyles.quickStatValue}>{stats.tasks_done}</Text>
            <Text style={dynamicStyles.quickStatLabel}>{t('home.completedTasks')}</Text>
          </View>

          <View style={dynamicStyles.quickStatCard}>
            <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.success + '20' }]}>
              <Ionicons name="repeat" size={28} color={theme.success} />
            </View>
            <Text style={dynamicStyles.quickStatValue}>{stats.habits_done}</Text>
            <Text style={dynamicStyles.quickStatLabel}>{t('home.habitLogs')}</Text>
          </View>

          <View style={dynamicStyles.quickStatCard}>
            <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.warning + '20' }]}>
              <Ionicons name="trending-up" size={28} color={theme.warning} />
            </View>
            <Text style={dynamicStyles.quickStatValue}>{stats.top_streak}d</Text>
            <Text style={dynamicStyles.quickStatLabel}>{t('home.topStreak')}</Text>
          </View>
        </View>

        {/* Today's Progress */}
        <View style={dynamicStyles.sectionCard}>
          <View style={dynamicStyles.sectionHeader}>
            <Ionicons name="today" size={20} color={theme.primary} />
            <Text style={dynamicStyles.sectionTitle}>{t('home.todaysProgress')}</Text>
          </View>
          <TouchableOpacity 
            style={dynamicStyles.goalItem}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Tasks' })}
          >
            <Ionicons name="checkbox" size={20} color={theme.primary} />
            <Text style={dynamicStyles.goalText}>{t('home.tasks')}</Text>
            <View style={dynamicStyles.goalProgress}>
              <Text style={dynamicStyles.goalProgressText}>
                {getAllTasks().filter(t => t.status === 'completed' && t.due_date.startsWith(new Date().toISOString().split('T')[0])).length}/{getAllTasks().filter(t => t.due_date.startsWith(new Date().toISOString().split('T')[0])).length}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity 
            style={dynamicStyles.goalItem}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Habits' })}
          >
            <Ionicons name="repeat" size={20} color={theme.success} />
            <Text style={dynamicStyles.goalText}>{t('home.habits')}</Text>
            <View style={dynamicStyles.goalProgress}>
              <Text style={dynamicStyles.goalProgressText}>
                {getAllHabits().filter(h => {
                  const logs = getHabitLogs(h.id);
                  const today = new Date().toISOString().split('T')[0];
                  return logs.some(l => l.date === today && l.status === 'done');
                }).length}/{getAllHabits().length}
              </Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity 
            style={dynamicStyles.goalItem}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Notes' })}
          >
            <Ionicons name="document-text" size={20} color={theme.warning} />
            <Text style={dynamicStyles.goalText}>Notes</Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Motivational Quote */}
        <View style={dynamicStyles.quoteCard}>
          <Ionicons name="sparkles" size={24} color={theme.primary} style={dynamicStyles.quoteIcon} />
          <Text style={dynamicStyles.quoteText}>
            {t('home.quote')}
          </Text>
          <Text style={dynamicStyles.quoteAuthor}>{t('home.quoteAuthor')}</Text>
        </View>

        <View style={{ height: 20 }} />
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    marginBottom: 5,
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    backgroundColor: theme.cardBackground,
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  avatarContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: theme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  profileInfo: {
    flex: 1,
    marginLeft: 15,
  },
  userName: {
    ...typography.h3,
    color: theme.text,
    fontWeight: '700',
  },
  userLevel: {
    ...typography.caption,
    color: theme.primary,
    marginTop: 4,
    fontWeight: '600',
  },
  levelBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.warning + '20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpContainer: {
    marginBottom: 20,
  },
  xpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  xpText: {
    ...typography.body,
    color: theme.text,
  },
  xpValue: {
    ...typography.bodyBold,
    color: theme.primary,
  },
  xpBar: {
    height: 12,
    backgroundColor: theme.border,
    borderRadius: 6,
    overflow: 'hidden',
  },
  xpFill: {
    height: '100%',
    backgroundColor: theme.primary,
    borderRadius: 6,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  miniStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  miniStatItem: {
    alignItems: 'center',
  },
  miniStatValue: {
    ...typography.h3,
    color: theme.text,
  },
  miniStatLabel: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 4,
  },
  miniStatDivider: {
    width: 1,
    backgroundColor: theme.border,
  },
  quickStats: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginTop: 20,
    gap: 12,
  },
  quickStatCard: {
    flex: 1,
    backgroundColor: theme.cardBackground,
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  quickStatIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  quickStatValue: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 4,
  },
  quickStatLabel: {
    fontSize: 12,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: theme.cardBackground,
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    ...typography.h4,
    color: theme.text,
  },
  goalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  goalText: {
    ...typography.body,
    color: theme.text,
    flex: 1,
    marginLeft: 12,
  },
  goalProgress: {
    backgroundColor: theme.primary + '15',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  goalProgressText: {
    ...typography.caption,
    color: theme.primary,
  },
  quoteCard: {
    backgroundColor: theme.primary + '10',
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.primary + '20',
  },
  quoteIcon: {
    marginBottom: 12,
  },
  quoteText: {
    ...typography.body,
    color: theme.text,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  quoteAuthor: {
    ...typography.caption,
    color: theme.textSecondary,
  },
});

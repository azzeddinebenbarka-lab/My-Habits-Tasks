import React, { useEffect, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { Alert, AppState, View, Text, StyleSheet, ScrollView, Dimensions, TouchableOpacity, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { colors, typography } from '../theme';
import { getUserProfile, getAllHabits, getAllTasks, getHabitLogs, getAllNotes, getTaskById, toggleTaskStatus, toggleHabitLog } from '../database';
import { calculateCurrentStreak, formatDate } from '../utils';
import { habitOccursOn } from '../utils/habitSchedule';
import { UserProfile, Stats } from '../types';
import { RootStackParamList } from '../navigation';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { authService } from '../services/authService';
import { focusTimerService } from '../services/focusTimerService';
import { getNextAgendaReminder } from '../services/nextReminder';
import { getTaskReminderDate, postponeTaskUntilTomorrow, syncTaskReminder } from '../services/taskReminders';
import { getAgendaTasks } from '../utils/dailyAgenda';
import { getChallengeWeek, loadCustomChallenges, resolveChallenge, type CustomChallenge } from '../services/weeklyChallenges';
import { DrawerMenu } from '../components/DrawerMenu';
import { DailyAgenda } from '../components/DailyAgenda';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const { width } = Dimensions.get('window');

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [progressView, setProgressView] = useState<'today' | 'weekly' | 'overall'>('today');
  const [customChallenges, setCustomChallenges] = useState<CustomChallenge[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [nextReminder, setNextReminder] = useState<Awaited<ReturnType<typeof getNextAgendaReminder>>>(null);
  const reminderLoad = useRef(0);
  const [stats, setStats] = useState<Omit<Stats, 'focus_sessions'>>({
    tasks_done: 0,
    habits_done: 0,
    top_streak: 0,
    weekly_tasks: [0, 0, 0, 0, 0, 0, 0],
  });

  const focusSessions = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot).sessions;
  const currentUser = authService.getCurrentUser();

  useFocusEffect(
    useCallback(() => {
      loadData();
      const subscription = AppState.addEventListener('change', state => {
        if (state === 'active') loadData();
      });
      return () => subscription.remove();
    }, [])
  );

  useFocusEffect(useCallback(() => {
    let active = true;
    loadCustomChallenges().then(challenges => {
      if (active) setCustomChallenges(challenges);
    }).catch(error => console.error('Error loading custom challenges:', error));
    return () => { active = false; };
  }, []));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const loadData = async () => {
    // Charger les données de base immédiatement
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

    // Charger les stats de manière asynchrone pour ne pas bloquer
    setTimeout(() => {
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
        const dateStr = formatDate(date);
        const completedOnDay = tasks.filter(t => 
          t.status === 'completed' && t.due_date.startsWith(dateStr)
        ).length;
        weeklyTasks.push(completedOnDay);
      }

      setStats({
        tasks_done: tasksDone,
        habits_done: habitsDone,
        top_streak: topStreak,
        weekly_tasks: weeklyTasks,
      });
    }, 0);

    // Charger le nombre de notifications
    loadNotificationCount();
  };

  const loadNotificationCount = async () => {
    const request = ++reminderLoad.current;
    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      if (request !== reminderLoad.current) return;
      setNotificationCount(scheduled.length);
      const next = await getNextAgendaReminder(scheduled);
      if (request === reminderLoad.current) setNextReminder(next);
    } catch (error) {
      console.error('Error loading notification count:', error);
      if (request === reminderLoad.current) {
        setNotificationCount(0);
        setNextReminder(null);
      }
    }
  };

  const xpPercentage = user ? (user.xp / 200) * 100 : 0;

  const now = new Date();
  const { week: currentWeek } = getChallengeWeek(now);
  const currentChallenge = resolveChallenge(currentWeek, language, customChallenges);
  const today = formatDate(now);
  const habits = getAllHabits();
  const habitLogs = new Map(habits.map(habit => [habit.id, getHabitLogs(habit.id)]));
  const completedDates = new Map(habits.map(habit => [
    habit.id,
    new Set(habitLogs.get(habit.id)?.filter(log => log.status === 'done').map(log => log.date)),
  ]));
  const habitsToday = habits.filter(habit => habitOccursOn(habit, today));
  const completedHabitIds = new Set(habitsToday.filter(habit => completedDates.get(habit.id)?.has(today)).map(habit => habit.id));
  const completedToday = completedHabitIds.size;
  const allTasks = getAllTasks();
  const tasksToday = allTasks.filter(task => task.due_date.startsWith(today));
  const agendaTasks = getAgendaTasks(allTasks, today);

  const changeAgendaTask = async (change: () => ReturnType<typeof getTaskById>) => {
    try {
      const task = change();
      if (!task) return;
      void loadData();
      const reminder = getTaskReminderDate(task);
      const scheduled = await syncTaskReminder(task);
      if (!scheduled && reminder && reminder.getTime() > Date.now()) {
        Alert.alert(t('tasks.reminder'), t('tasks.reminderSchedulingFailed'));
      }
      await loadNotificationCount();
    } catch (error) {
      console.error('Error updating agenda task:', error);
      Alert.alert(t('common.error'), t('home.agendaActionError'));
    }
  };

  const postponeTask = (id: string) => {
    Alert.alert(t('home.agendaTomorrow'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('home.agendaPostpone'), onPress: () => void changeAgendaTask(() => postponeTaskUntilTomorrow(id)) },
    ]);
  };

  const logAgendaHabit = (id: string) => {
    const date = formatDate(new Date());
    const habit = habits.find(item => item.id === id);
    if (!habit || !habitOccursOn(habit, date)) return;
    try {
      toggleHabitLog(id, date);
      void loadData();
    } catch (error) {
      console.error('Error logging agenda habit:', error);
      Alert.alert(t('common.error'), t('home.agendaActionError'));
    }
  };
  let expected = habitsToday.length;
  let completed = completedToday;

  if (progressView === 'weekly') {
    expected = 0;
    completed = 0;
    for (let offset = 0; offset < 7; offset++) {
      const day = new Date(now);
      day.setDate(now.getDate() - offset);
      const date = formatDate(day);
      for (const habit of habits) {
        if (!habitOccursOn(habit, date)) continue;
        expected++;
        if (completedDates.get(habit.id)?.has(date)) completed++;
      }
    }
  } else if (progressView === 'overall') {
    expected = 0;
    completed = 0;
    for (const logs of habitLogs.values()) {
      expected += logs.length;
      completed += logs.filter(log => log.status === 'done').length;
    }
  }

  const progress = expected ? completed / expected : 0;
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
        <View style={dynamicStyles.headerContainer}>
          <View style={dynamicStyles.header}>
            <View style={dynamicStyles.headerLeft}>
              <TouchableOpacity
                style={dynamicStyles.menuButton}
                onPress={() => setDrawerVisible(true)}
              >
                <Ionicons name="menu" size={28} color={theme.text} />
              </TouchableOpacity>
              <View style={dynamicStyles.headerTextContainer}>
                <Text style={dynamicStyles.welcomeText}>{t('home.greeting')}</Text>
                <Text style={dynamicStyles.title}>{currentUser?.name || 'User'}</Text>
              </View>
            </View>
            <View style={dynamicStyles.headerButtons}>
              <TouchableOpacity
                style={dynamicStyles.iconButton}
                onPress={() => navigation.navigate('Notifications' as never)}
              >
                {notificationCount > 0 && (
                  <View style={dynamicStyles.notificationBadge}>
                    <Text style={dynamicStyles.notificationBadgeText}>
                      {notificationCount > 99 ? '99+' : notificationCount}
                    </Text>
                  </View>
                )}
                <Ionicons name="notifications-outline" size={22} color={theme.text} />
              </TouchableOpacity>
              <TouchableOpacity
                style={dynamicStyles.iconButton}
                onPress={() => navigation.navigate('Settings')}
              >
                <Ionicons name="settings-outline" size={22} color={theme.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <DailyAgenda
          today={today}
          tasks={agendaTasks}
          habits={habitsToday}
          completedHabits={completedHabitIds}
          nextReminder={nextReminder}
          onToggleTask={id => void changeAgendaTask(() => {
            toggleTaskStatus(id);
            return getTaskById(id);
          })}
          onToggleHabit={logAgendaHabit}
          onPostponeTask={postponeTask}
          onOpenTask={taskId => navigation.navigate('TaskDetails', { taskId })}
          onOpenHabit={habitId => navigation.navigate('HabitDetails', { habitId })}
          onOpenFocus={() => navigation.navigate('MainTabs', { screen: 'Focus' })}
          onOpenWeeklyReview={() => navigation.navigate('WeeklyReview')}
          onOpenNotifications={() => navigation.navigate('Notifications')}
        />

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
                <Image
                  source={require('../../assets/icon.png')}
                  style={dynamicStyles.avatarImage}
                  resizeMode="cover"
                />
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

          {/* XP Progress */}
          <View style={dynamicStyles.xpContainer}>
            <View style={dynamicStyles.xpHeader}>
              <Text style={dynamicStyles.xpText}>{t('profile.xp')}</Text>
              <Text style={dynamicStyles.xpValue}>{user?.xp || 0} / 200</Text>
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
              <Text style={dynamicStyles.miniStatValue}>{focusSessions}</Text>
              <Text style={dynamicStyles.miniStatLabel}>{t('home.focus')}</Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Weekly Challenge Card */}
        <TouchableOpacity 
          style={dynamicStyles.weeklyChallengeCard}
          onPress={() => navigation.navigate('WeeklyChallenges' as never)}
          activeOpacity={0.8}
        >
          <View style={dynamicStyles.challengeHeader}>
            <View style={dynamicStyles.challengeIconContainer}>
              <Ionicons name="flash" size={20} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={dynamicStyles.challengeTitle}>{t('weeklyChallenges.weeklyChallenge')}</Text>
              <Text style={dynamicStyles.challengeWeek}>{t('weeklyChallenges.week')} {currentWeek}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#fff" />
          </View>
          <View style={dynamicStyles.challengeContent}>
            <Text style={dynamicStyles.challengeText} numberOfLines={2}>
              {currentChallenge?.ar}
            </Text>
            <Text style={dynamicStyles.challengeTextSecondary} numberOfLines={1}>
              {currentChallenge?.text}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Quick Stats */}
        <View style={dynamicStyles.quickStats}>
            <View style={dynamicStyles.quickStatCard}>
              <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.primary + '20' }]}>
                <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
              </View>
              <Text style={dynamicStyles.quickStatValue}>{stats.tasks_done}</Text>
              <Text style={dynamicStyles.quickStatLabel}>{t('home.completedTasks')}</Text>
            </View>

            <View style={dynamicStyles.quickStatCard}>
              <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.success + '20' }]}>
                <Ionicons name="repeat" size={24} color={theme.success} />
              </View>
              <Text style={dynamicStyles.quickStatValue}>{stats.habits_done}</Text>
              <Text style={dynamicStyles.quickStatLabel}>{t('home.habitLogs')}</Text>
            </View>

            <View style={dynamicStyles.quickStatCard}>
              <View style={[dynamicStyles.quickStatIcon, { backgroundColor: theme.warning + '20' }]}>
                <Ionicons name="trending-up" size={24} color={theme.warning} />
              </View>
              <Text style={dynamicStyles.quickStatValue}>{stats.top_streak}d</Text>
              <Text style={dynamicStyles.quickStatLabel}>{t('home.topStreak')}</Text>
            </View>
          </View>

        {/* Today's Progress Circle */}
        <View style={dynamicStyles.sectionCard}>
          {/* Tabs */}
          <View style={dynamicStyles.progressTabs}>
            <TouchableOpacity 
              style={[dynamicStyles.progressTab, progressView === 'today' && dynamicStyles.progressTabActive]}
              onPress={() => setProgressView('today')}
            >
              <Text style={[dynamicStyles.progressTabText, progressView === 'today' && dynamicStyles.progressTabTextActive]}>{t('home.today')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[dynamicStyles.progressTab, progressView === 'weekly' && dynamicStyles.progressTabActive]}
              onPress={() => setProgressView('weekly')}
            >
              <Text style={[dynamicStyles.progressTabText, progressView === 'weekly' && dynamicStyles.progressTabTextActive]}>{t('home.weekly')}</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[dynamicStyles.progressTab, progressView === 'overall' && dynamicStyles.progressTabActive]}
              onPress={() => setProgressView('overall')}
            >
              <Text style={[dynamicStyles.progressTabText, progressView === 'overall' && dynamicStyles.progressTabTextActive]}>{t('home.overall')}</Text>
            </TouchableOpacity>
          </View>

          {/* Circular Progress */}
          <View style={dynamicStyles.circleProgressContainer}>
            {/* Center Circle */}
            <View style={dynamicStyles.centerCircle}>
              <Svg width="280" height="280" style={dynamicStyles.progressSvg}>
                <Circle
                  cx="140"
                  cy="140"
                  r="120"
                  stroke={theme.primary}
                  strokeWidth="12"
                  fill="none"
                  strokeDasharray={`${2 * Math.PI * 120}`}
                  strokeDashoffset={2 * Math.PI * 120 * (1 - progress)}
                  strokeLinecap="round"
                  rotation="-90"
                  origin="140, 140"
                />
              </Svg>
              <View style={dynamicStyles.centerContent}>
                <Text style={dynamicStyles.centerScore}>
                  {Math.round(progress * 100)}%
                </Text>
                <Text style={dynamicStyles.centerMessage}>
                  {t('home.completed')}
                </Text>
              </View>
            </View>

            {/* Habits around circle with duration-based width - Above circle */}
            {(() => {
              const habits = habitsToday.slice(0, 8);
              const totalDuration = habits.reduce((sum, h) => sum + (h.duration || 30), 0);
              let currentAngle = -90; // Start from top
              
              return habits.map((habit, index) => {
                const habitDuration = habit.duration || 30;
                const angleSpan = (habitDuration / totalDuration) * 360;
                const centerAngle = currentAngle + (angleSpan / 2);
                const angleRad = (centerAngle * Math.PI) / 180;
                
                const radius = 120;
                const x = Math.cos(angleRad) * radius;
                const y = Math.sin(angleRad) * radius;
                
                const isCompleted = completedDates.get(habit.id)?.has(today);

                const habitColors = ['#E8D5F2', '#D5E8D4', '#FFE5D9', '#FFF4CC', '#E8F4F8', '#FFD9E5', '#D5E8F2', '#F2E5D5'];
                
                // Calculate width based on angle (arc length formula)
                const arcLength = (angleSpan * Math.PI * radius) / 180;
                const rectWidth = Math.max(arcLength - 5, 40); // Min 40px width
                
                const result = (
                  <TouchableOpacity
                    key={habit.id}
                    style={[
                      dynamicStyles.habitOrb,
                      {
                        backgroundColor: habitColors[index % habitColors.length],
                        width: rectWidth,
                        left: '50%',
                        top: '50%',
                        transform: [
                          { translateX: x - (rectWidth / 2) },
                          { translateY: y - 20 },
                          { rotate: `${centerAngle + 90}deg` }
                        ]
                      }
                    ]}
                    onPress={() => navigation.navigate('HabitDetails', { habitId: habit.id })}
                  >
                    <Text style={dynamicStyles.habitOrbEmoji}>{habit.emoji || '⭐'}</Text>
                    {isCompleted && (
                      <View style={dynamicStyles.habitOrbCheck}>
                        <Ionicons name="checkmark-circle" size={16} color={theme.success} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
                
                currentAngle += angleSpan;
                return result;
              });
            })()}
          </View>
        </View>

        {/* Quick Actions */}
        <View style={dynamicStyles.quickActionsContainer}>
          <Text style={dynamicStyles.quickActionsTitle}>{t('home.quickActions')}</Text>
          <View style={dynamicStyles.quickActionsGrid}>
            <TouchableOpacity 
              style={dynamicStyles.quickActionCard}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Tasks' })}
            >
              <View style={[dynamicStyles.quickActionIcon, { backgroundColor: theme.primary + '20' }]}>
                <Ionicons name="checkbox" size={28} color={theme.primary} />
              </View>
              <Text style={dynamicStyles.quickActionLabel}>{t('home.tasks')}</Text>
              <Text style={dynamicStyles.quickActionValue}>
                {tasksToday.filter(task => task.status === 'completed').length}/{tasksToday.length}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.quickActionCard}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Habits' })}
            >
              <View style={[dynamicStyles.quickActionIcon, { backgroundColor: theme.success + '20' }]}>
                <Ionicons name="repeat" size={28} color={theme.success} />
              </View>
              <Text style={dynamicStyles.quickActionLabel}>{t('home.habits')}</Text>
              <Text style={dynamicStyles.quickActionValue}>
                {completedToday}/{habitsToday.length}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={dynamicStyles.quickActionCard}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Notes' })}
            >
              <View style={[dynamicStyles.quickActionIcon, { backgroundColor: theme.warning + '20' }]}>
                <Ionicons name="document-text" size={28} color={theme.warning} />
              </View>
              <Text style={dynamicStyles.quickActionLabel}>Notes</Text>
              <Text style={dynamicStyles.quickActionValue}>
                {getAllNotes().length}
              </Text>
            </TouchableOpacity>
          </View>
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

      {/* Drawer Menu */}
      <DrawerMenu 
        visible={drawerVisible} 
        onClose={() => setDrawerVisible(false)} 
      />
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerContainer: {
    paddingTop: 10,
    paddingBottom: 20,
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  menuButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  userIconContainer: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTextContainer: {
    flex: 1,
  },
  welcomeText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 13,
    marginBottom: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  notificationDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: theme.cardBackground,
    zIndex: 1,
  },
  notificationBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    borderWidth: 1.5,
    borderColor: theme.background,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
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
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  profileInfo: {
    flex: 1,
    marginLeft: 15,
  },
  userName: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    fontSize: 16,
  },
  userLevel: {
    ...typography.caption,
    color: theme.primary,
    marginTop: 2,
    fontWeight: '500',
    fontSize: 12,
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
  progressTabs: {
    flexDirection: 'row',
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 4,
    marginBottom: 30,
  },
  progressTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  progressTabActive: {
    backgroundColor: theme.text,
  },
  progressTabText: {
    ...typography.bodyBold,
    fontSize: 13,
    color: theme.textSecondary,
  },
  progressTabTextActive: {
    color: theme.background,
  },
  circleProgressContainer: {
    height: 350,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginVertical: 20,
  },
  habitOrb: {
    position: 'absolute',
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    zIndex: 10,
  },
  habitOrbEmoji: {
    fontSize: 20,
  },
  habitOrbCheck: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: theme.cardBackground,
    borderRadius: 10,
  },
  centerCircle: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSvg: {
    position: 'absolute',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 20,
  },
  centerScore: {
    fontSize: 48,
    fontWeight: '700',
    color: theme.text,
  },
  centerMessage: {
    ...typography.caption,
    fontSize: 11,
    color: theme.textSecondary,
    textAlign: 'center',
    maxWidth: 140,
    marginTop: 4,
  },
  editButton: {
    position: 'absolute',
    top: -10,
    right: -60,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  quickActionsContainer: {
    marginHorizontal: 20,
    marginTop: 20,
  },
  quickActionsTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 16,
    paddingLeft: 4,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  quickActionCard: {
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
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  quickActionLabel: {
    ...typography.body,
    fontSize: 13,
    color: theme.textSecondary,
    marginBottom: 4,
  },
  quickActionValue: {
    ...typography.bodyBold,
    fontSize: 16,
    color: theme.text,
  },
  notesTagsContainer: {
    marginTop: 8,
    gap: 4,
    width: '100%',
  },
  noteTagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: theme.background,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  noteTagText: {
    fontSize: 11,
    color: theme.textSecondary,
    flex: 1,
  },
  noteTagCount: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.warning,
    marginLeft: 4,
  },
  weeklyChallengeCard: {
    backgroundColor: theme.primary,
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 14,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 4,
  },
  challengeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  challengeIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
  challengeWeek: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 1,
  },
  challengeContent: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 10,
    padding: 10,
  },
  challengeText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
    lineHeight: 18,
    textAlign: 'center',
  },
  challengeTextSecondary: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.9)',
    marginTop: 4,
    lineHeight: 16,
    textAlign: 'center',
  },
  quickStats: {
    flexDirection: 'row',
    marginHorizontal: 20,
    marginTop: 12,
    gap: 10,
  },
  quickStatCard: {
    flex: 1,
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  quickStatIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickStatValue: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 4,
  },
  quickStatLabel: {
    fontSize: 11,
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

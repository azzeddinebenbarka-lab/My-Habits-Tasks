import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useMemo, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { Alert, AppState, View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { Theme } from '../theme';
import { getUserProfile, getAllHabits, getAllTasks, getAllHabitLogs, getTaskById, toggleTaskStatus, toggleHabitLog } from '../database';
import { calculateBestStreakFromDates, formatDate } from '../utils';
import { habitOccursOn } from '../utils/habitSchedule';
import type { UserProfile } from '../types';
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

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t, language } = useTranslation();
  const { theme, isDark } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [progressView, setProgressView] = useState<'today' | 'weekly' | 'overall'>('today');
  const [customChallenges, setCustomChallenges] = useState<CustomChallenge[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [nextReminder, setNextReminder] = useState<Awaited<ReturnType<typeof getNextAgendaReminder>>>(null);
  const reminderLoad = useRef(0);
  const [activity, setActivity] = useState({
    habits: [] as ReturnType<typeof getAllHabits>,
    tasks: [] as ReturnType<typeof getAllTasks>,
    logs: [] as ReturnType<typeof getAllHabitLogs>,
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
    setActivity({ habits: getAllHabits(), tasks: getAllTasks(), logs: getAllHabitLogs() });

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

  const xp = user?.xp ?? 0;
  const xpPerLevel = 200;
  const xpPercentage = Math.max(0, Math.min(100, (xp / xpPerLevel) * 100));

  const now = new Date();
  const { week: currentWeek } = getChallengeWeek(now);
  const currentChallenge = resolveChallenge(currentWeek, language, customChallenges);
  const today = formatDate(now);
  const { habits, tasks: allTasks, logs } = activity;
  const { completedDates, stats } = useMemo(() => {
    const completedDates = new Map(habits.map(habit => [habit.id, new Set<string>()]));
    let habitsDone = 0;
    for (const log of logs) {
      const dates = completedDates.get(log.habit_id);
      if (!dates || log.status !== 'done') continue;
      dates.add(log.date);
      habitsDone++;
    }

    let topStreak = 0;
    for (const habit of habits) {
      const dates = completedDates.get(habit.id);
      if (dates?.size) topStreak = Math.max(topStreak, calculateBestStreakFromDates(habit, dates));
    }

    const tasksDone = allTasks.filter(task => task.status === 'completed').length;
    return { completedDates, stats: { tasksDone, habitsDone, topStreak } };
  }, [habits, allTasks, logs]);
  const habitsToday = habits.filter(habit => habitOccursOn(habit, today));
  const completedHabitIds = new Set(habitsToday.filter(habit => completedDates.get(habit.id)?.has(today)).map(habit => habit.id));
  const completedToday = completedHabitIds.size;
  const tasksToday = getAgendaTasks(allTasks, today);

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
  let habitTotal = habitsToday.length;
  let habitsDone = completedToday;
  let periodTasks = tasksToday;
  if (progressView === 'weekly') {
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - 6);
    const start = formatDate(weekStart);
    periodTasks = allTasks.filter(task => {
      const due = task.due_date.slice(0, 10);
      return task.status !== 'cancelled' && due >= start && due <= today;
    });
    habitTotal = 0;
    habitsDone = 0;
    for (let offset = 0; offset < 7; offset++) {
      const day = new Date(now);
      day.setDate(now.getDate() - offset);
      const date = formatDate(day);
      for (const habit of habits) {
        if (!habitOccursOn(habit, date)) continue;
        habitTotal++;
        if (completedDates.get(habit.id)?.has(date)) habitsDone++;
      }
    }
  } else if (progressView === 'overall') {
    habitTotal = logs.filter(log => completedDates.has(log.habit_id)).length;
    habitsDone = stats.habitsDone;
    periodTasks = allTasks.filter(task => task.status !== 'cancelled');
  }

  const tasksDone = periodTasks.filter(task => task.status === 'completed').length;
  const expected = habitTotal + periodTasks.length;
  const progress = expected ? Math.min(1, (habitsDone + tasksDone) / expected) : 0;
  const locale = t('common.locale');
  const format = (value: number) => value.toLocaleString(locale);
  const percent = progress.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 });
  const dynamicStyles = styles(theme, isDark);
  const name = currentUser?.name || user?.name || t('drawer.profile');

  return (
    <SafeAreaView edges={['left', 'right']} style={dynamicStyles.container}>
      <GradientBackground from={isDark ? '#181C37' : '#DDE9FF'} to={isDark ? '#101322' : '#EEF0FF'} />
      <ScrollView
        contentContainerStyle={dynamicStyles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
      >
        <View style={dynamicStyles.header}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('calendar.openMenu')}
            style={dynamicStyles.iconButton}
            onPress={() => setDrawerVisible(true)}
          >
            <Ionicons name="menu" size={24} color={theme.text} />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('drawer.profile')}
            style={[dynamicStyles.iconButton, dynamicStyles.avatar]}
            onPress={() => navigation.navigate('Profile')}
          >
            {avatarUri
              ? <Image source={{ uri: avatarUri }} style={dynamicStyles.avatarImage} />
              : <Ionicons name="person" size={23} color={theme.text} />}
          </TouchableOpacity>
          <View style={dynamicStyles.headerName}>
            <Text style={dynamicStyles.greeting}>{t('home.greeting')}</Text>
            <Text numberOfLines={1} style={dynamicStyles.title}>{name}</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t('drawer.notifications')}
            style={dynamicStyles.iconButton}
            onPress={() => navigation.navigate('Notifications')}
          >
            <Ionicons name="notifications-outline" size={22} color={theme.text} />
            {notificationCount > 0 && (
              <View style={dynamicStyles.notificationBadge}>
                <Text style={dynamicStyles.notificationCount}>{notificationCount > 99 ? '99+' : format(notificationCount)}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('settings.title')}
            style={dynamicStyles.iconButton} onPress={() => navigation.navigate('Settings')}>
            <Ionicons name="settings-outline" size={22} color={theme.text} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity accessibilityRole="button" accessibilityHint={t('drawer.profile')}
          style={dynamicStyles.xpCard} onPress={() => navigation.navigate('Profile')} activeOpacity={0.88}>
          <GradientBackground from="#3D3BB4" to="#6945CD" />
          <View style={dynamicStyles.levelBadge}>
            <Ionicons name="shield" size={51} color="#F8CA68" />
            <Ionicons name="star" size={19} color="#6443B9" style={dynamicStyles.levelStar} />
          </View>
          <View style={dynamicStyles.xpContent}>
            <Text style={dynamicStyles.bannerTitle}>{t('home.level')} {format(user?.level ?? 1)}</Text>
            <Text style={dynamicStyles.bannerSecondary}>{format(xp)} / {format(xpPerLevel)} {t('profile.xp')}</Text>
            <View accessibilityRole="progressbar" accessibilityLabel={t('home.xpProgress')}
              accessibilityValue={{ min: 0, max: xpPerLevel, now: Math.min(xpPerLevel, Math.max(0, xp)) }} style={dynamicStyles.xpTrack}>
              <View style={[dynamicStyles.xpFill, { width: `${xpPercentage}%` }]} />
            </View>
          </View>
          <Image accessible={false} source={require('../../assets/home-trophy.png')} style={dynamicStyles.trophy} />
        </TouchableOpacity>

        <View style={dynamicStyles.quickStats}>
          {([
            { icon: 'checkmark', label: 'home.completedTasks', value: format(stats.tasksDone), tint: '#2B6EEB' },
            { icon: 'repeat', label: 'home.habitLogs', value: format(stats.habitsDone), tint: '#10845F' },
            { icon: 'trending-up', label: 'home.topStreak', value: t('home.streakDays', { count: format(stats.topStreak) }), tint: '#B75B11' },
          ] as const).map(item => (
            <View key={item.label} style={dynamicStyles.quickStatCard}>
              <View style={[dynamicStyles.statIcon, { backgroundColor: item.tint + '21' }]}>
                <Ionicons name={item.icon} size={19} color={isDark ? theme.text : item.tint} />
              </View>
              <Text style={dynamicStyles.statValue}>{item.value}</Text>
              <Text style={dynamicStyles.statLabel}>{t(item.label)}</Text>
            </View>
          ))}
        </View>

        <DailyAgenda
          tasks={tasksToday}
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
        />

        <TouchableOpacity accessibilityRole="button" style={dynamicStyles.challengeCard}
          onPress={() => navigation.navigate('WeeklyChallenges')} activeOpacity={0.88}>
          <GradientBackground from="#3E42B3" to="#6949C9" />
          <View style={dynamicStyles.challengeHeader}>
            <View style={dynamicStyles.challengeBadge}>
              <Ionicons name="flash" size={20} color="#FFE18D" />
            </View>
            <View style={dynamicStyles.flex}>
              <Text style={dynamicStyles.bannerTitle}>{t('weeklyChallenges.weeklyChallenge')}</Text>
              <Text style={dynamicStyles.bannerSecondary}>{t('weeklyChallenges.week')} {format(currentWeek)}</Text>
            </View>
            <DirectionalIcon name="chevron-forward" size={19} color="#FFFFFF" />
          </View>
          <View style={dynamicStyles.challengeBody}>
            <View style={dynamicStyles.challengeText}>
              <Ionicons name="locate-outline" size={21} color="#FFF" />
              <View style={dynamicStyles.flex}>
                <Text style={dynamicStyles.challengePrimary} numberOfLines={2}>{currentChallenge?.ar}</Text>
                {language !== 'ar' && <Text style={dynamicStyles.bannerSecondary} numberOfLines={2}>{currentChallenge?.text}</Text>}
              </View>
            </View>
            <Image accessible={false} source={require('../../assets/home-target.png')} style={dynamicStyles.target} />
          </View>
        </TouchableOpacity>

        <View style={dynamicStyles.performance}>
          <View style={dynamicStyles.performanceHeader}>
            <Ionicons name="stats-chart" color={theme.primary} size={21} />
            <Text accessibilityRole="header" style={dynamicStyles.sectionTitle}>{t('home.performance')}</Text>
          </View>
          <View style={dynamicStyles.progressTabs}>
            {(['today', 'weekly', 'overall'] as const).map(period => (
              <TouchableOpacity key={period} accessibilityRole="tab" accessibilityState={{ selected: progressView === period }}
                style={[dynamicStyles.progressTab, progressView === period && dynamicStyles.progressTabActive]}
                onPress={() => setProgressView(period)}>
                <Text style={[dynamicStyles.progressTabText, progressView === period && dynamicStyles.progressTabTextActive]}>{t(`home.${period}`)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={dynamicStyles.performanceBody}>
            <View accessibilityRole="progressbar" accessibilityLabel={t('home.completed')}
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }} style={dynamicStyles.ring}>
              <Svg width="100%" height="100%" viewBox="0 0 104 104" style={StyleSheet.absoluteFill}>
                <Circle cx={52} cy={52} r={44} stroke={isDark ? '#424B65' : '#DCE5F3'} strokeWidth={7} fill="none" />
                {progress > 0 && (
                  <Circle cx={52} cy={52} r={44} stroke={isDark ? '#8EAAFF' : '#3271F1'} strokeWidth={7} fill="none"
                    strokeLinecap="round" rotation={-90} origin="52,52"
                    strokeDasharray={[2 * Math.PI * 44, 2 * Math.PI * 44]}
                    strokeDashoffset={2 * Math.PI * 44 * (1 - progress)} />
                )}
              </Svg>
              <Text numberOfLines={1} adjustsFontSizeToFit style={dynamicStyles.ringValue}>{percent}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={dynamicStyles.statLabel}>{t('home.completed')}</Text>
            </View>
            <View style={dynamicStyles.breakdown}>
              {([
                { icon: 'checkmark', label: 'home.completedTasks', value: tasksDone, tint: '#2B6EEB' },
                { icon: 'repeat', label: 'home.habitsDone', value: habitsDone, tint: '#10845F' },
                { icon: 'timer-outline', label: 'home.focusSessionsTotal', value: focusSessions, tint: '#7552D2' },
              ] as const).map(item => (
                <View key={item.label} style={dynamicStyles.breakdownRow}>
                  <View style={[dynamicStyles.breakdownIcon, { backgroundColor: item.tint + '21' }]}>
                    <Ionicons name={item.icon} size={15} color={isDark ? theme.text : item.tint} />
                  </View>
                  <Text style={dynamicStyles.breakdownValue}>{format(item.value)}</Text>
                  <Text style={dynamicStyles.breakdownLabel}>{t(item.label)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
      <DrawerMenu visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
    </SafeAreaView>
  );
}

function GradientBackground({ from, to }: { from: string; to: string }) {
  const gradientId = `homeGradient${React.useId().replace(/[^a-z0-9]/gi, '')}`;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={from} />
            <Stop offset="100%" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} fill={`url(#${gradientId})`} />
      </Svg>
    </View>
  );
}

const cardShadow = {
  shadowColor: '#324A84', shadowOpacity: 0.12, shadowRadius: 9,
  shadowOffset: { width: 0, height: 4 }, elevation: 2,
};

const styles = (theme: Theme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', padding: 14, paddingBottom: 20, gap: 11 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 53 },
  headerName: { flex: 1, minWidth: 0 },
  greeting: { fontSize: 11, fontWeight: '600', letterSpacing: 0.7, textTransform: 'uppercase', color: theme.textSecondary },
  title: { color: theme.text, fontSize: 23, fontWeight: '800' },
  iconButton: { ...cardShadow, width: 45, height: 45, borderRadius: 24, backgroundColor: theme.cardBackground, alignItems: 'center', justifyContent: 'center' },
  avatar: { overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  notificationBadge: {
    position: 'absolute', top: 0, end: 0, borderRadius: 10, backgroundColor: '#C53048',
    paddingHorizontal: 4, minWidth: 16, minHeight: 16, justifyContent: 'center', alignItems: 'center',
  },
  notificationCount: { color: '#FFF', fontWeight: '700', fontSize: 9 },
  xpCard: {
    minHeight: 102, borderRadius: 19, overflow: 'hidden', backgroundColor: '#4942BB',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 10, gap: 9,
  },
  levelBadge: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  levelStar: { position: 'absolute', top: 14 },
  xpContent: { flex: 1, minWidth: 0, gap: 3 },
  bannerTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  bannerSecondary: { color: '#F7F3FF', fontSize: 12 },
  xpTrack: { height: 8, marginTop: 5, borderRadius: 5, backgroundColor: '#FFFFFF52', overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 5, backgroundColor: '#FFE08A' },
  trophy: { width: 74, height: 79, resizeMode: 'contain' },
  quickStats: { flexDirection: 'row', gap: 8 },
  quickStatCard: {
    ...cardShadow, flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 5, alignItems: 'center',
    backgroundColor: theme.cardBackground, borderRadius: 17, borderWidth: 1, borderColor: theme.border, gap: 3,
  },
  statIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 18, fontWeight: '800', color: theme.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: theme.textSecondary, textAlign: 'center' },
  challengeCard: { borderRadius: 19, overflow: 'hidden', backgroundColor: '#5342BD', padding: 11, gap: 5 },
  challengeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  challengeBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF24', alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, minWidth: 0 },
  challengeBody: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  challengeText: {
    flex: 1, minWidth: 0, minHeight: 52, borderRadius: 12, backgroundColor: '#FFFFFF24',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 6, gap: 7,
  },
  challengePrimary: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  target: { width: 68, height: 64, resizeMode: 'contain' },
  performance: {
    ...cardShadow, padding: 12, backgroundColor: theme.cardBackground, borderRadius: 19,
    borderWidth: 1, borderColor: theme.border, gap: 9,
  },
  performanceHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { color: theme.text, fontWeight: '800', fontSize: 18 },
  progressTabs: { flexDirection: 'row', padding: 2, gap: 2, backgroundColor: isDark ? '#272D43' : '#EEF1FB', borderRadius: 12 },
  progressTab: { flex: 1, minWidth: 0, minHeight: 35, padding: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  progressTabActive: { backgroundColor: isDark ? '#54669B' : '#25334E' },
  progressTabText: { color: theme.text, fontSize: 11, textAlign: 'center' },
  progressTabTextActive: { color: '#FFF', fontWeight: '700' },
  performanceBody: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ring: { width: '39%', aspectRatio: 1, maxWidth: 132, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 9 },
  ringValue: { fontSize: 25, fontWeight: '800', color: theme.text, fontVariant: ['tabular-nums'], maxWidth: '100%' },
  breakdown: { flex: 1, minWidth: 0, borderStartWidth: StyleSheet.hairlineWidth, borderColor: theme.border, paddingStart: 8, gap: 5 },
  breakdownRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  breakdownIcon: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  breakdownValue: { color: theme.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  breakdownLabel: { flex: 1, color: theme.textSecondary, fontSize: 11 },
});

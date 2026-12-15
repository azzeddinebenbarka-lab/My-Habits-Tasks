import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useMemo, useRef, useState, useCallback, useSyncExternalStore } from 'react';
import { Alert, AppState, View, Text, TextInput, StyleSheet, ScrollView, TouchableOpacity, Image, RefreshControl, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Rect, Stop } from 'react-native-svg';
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
import { getChallengeWeek, getChallengeWeekCount, loadCompletedChallenges, loadCustomChallenges, resolveChallenge, type CustomChallenge } from '../services/weeklyChallenges';
import { navigateToMenuDestination, quickDestinations } from '../navigation/menuDestinations';
import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DailyAgenda } from '../components/DailyAgenda';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { t, language } = useTranslation();
  const { theme, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 730;
  const violet = isDark ? '#C3A0FF' : '#722BC0';
  const [user, setUser] = useState<UserProfile | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [progressView, setProgressView] = useState<'today' | 'weekly' | 'overall'>('today');
  const [customChallenges, setCustomChallenges] = useState<CustomChallenge[]>([]);
  const [challengeProgress, setChallengeProgress] = useState<{ year: number; count: number }>();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [notificationCount, setNotificationCount] = useState(0);
  const [nextReminder, setNextReminder] = useState<Awaited<ReturnType<typeof getNextAgendaReminder>>>(null);
  const reminderLoad = useRef(0);
  const scroll = useRef<ScrollView>(null);
  const performanceY = useRef(0);
  const [activity, setActivity] = useState({
    habits: [] as ReturnType<typeof getAllHabits>,
    tasks: [] as ReturnType<typeof getAllTasks>,
    logs: [] as ReturnType<typeof getAllHabitLogs>,
  });

  const focusSessions = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot).sessions;
  const currentUser = authService.getCurrentUser();
  const now = new Date();
  const { week: currentWeek, year: challengeYear } = getChallengeWeek(now);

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

  useFocusEffect(useCallback(() => {
    let active = true;
    loadCompletedChallenges(challengeYear).then(weeks => {
      if (active) setChallengeProgress({ year: challengeYear, count: weeks.length });
    }).catch(() => { if (active) setChallengeProgress(undefined); });
    return () => { active = false; };
  }, [challengeYear]));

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
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today + 'T12:00:00');
    date.setDate(date.getDate() - (6 - index));
    const key = formatDate(date);
    const scheduled = habits.filter(habit => habitOccursOn(habit, key));
    return { date, key, expected: scheduled.length, done: scheduled.filter(habit => completedDates.get(habit.id)?.has(key)).length };
  });
  const countedTasks = allTasks.filter(task => task.status !== 'cancelled');
  const loggedHabits = logs.filter(log => completedDates.has(log.habit_id));
  const overallExpected = loggedHabits.length + countedTasks.length;
  const overallProgress = overallExpected ? Math.min(1, (stats.habitsDone + stats.tasksDone) / overallExpected) : 0;
  const monthStart = new Date(today + 'T12:00:00');
  monthStart.setDate(monthStart.getDate() - 29);
  const cutoff = formatDate(monthStart);
  const monthTasks = countedTasks.filter(task => task.status === 'completed' &&
    task.due_date.slice(0, 10) >= cutoff && task.due_date.slice(0, 10) <= today);
  const monthHabits = loggedHabits.filter(log => log.status === 'done' && log.date >= cutoff && log.date <= today);
  const monthStreak = habits.reduce((best, habit) => {
    const dates = completedDates.get(habit.id) ?? [];
    return Math.max(best, calculateBestStreakFromDates(habit, new Set([...dates].filter(date => date >= cutoff && date <= today))));
  }, 0);
  const habitById = new Map(habits.map(habit => [habit.id, habit]));
  const recent = [
    ...loggedHabits.filter(log => log.status === 'done').map(log => ({
      kind: 'habit' as const, id: log.id, target: log.habit_id, date: log.created_at || log.date,
      title: habitById.get(log.habit_id)?.title ?? '',
    })),
    ...countedTasks.filter(task => task.status === 'completed').map(task => ({
      kind: 'task' as const, id: task.id, target: task.id, date: task.updated_at, title: task.title,
    })),
  ].filter(item => item.title && Number.isFinite(Date.parse(item.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 3);

  let habitTotal = habitsToday.length;
  let habitsDone = completedToday;
  let periodTasks = tasksToday;
  if (progressView === 'weekly') {
    periodTasks = countedTasks.filter(task => {
      const due = task.due_date.slice(0, 10);
      return due >= week[0].key && due <= today;
    });
    habitTotal = week.reduce((total, day) => total + day.expected, 0);
    habitsDone = week.reduce((total, day) => total + day.done, 0);
  } else if (progressView === 'overall') {
    habitTotal = loggedHabits.length;
    habitsDone = stats.habitsDone;
    periodTasks = countedTasks;
  }

  const tasksDone = periodTasks.filter(task => task.status === 'completed').length;
  const expected = habitTotal + periodTasks.length;
  const progress = expected ? Math.min(1, (habitsDone + tasksDone) / expected) : 0;
  const locale = t('common.locale');
  const format = (value: number) => value.toLocaleString(locale);
  const formatPercent = (value: number) => value.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 });
  const percent = formatPercent(progress);
  const dynamicStyles = styles(theme, isDark);
  const name = currentUser?.name || user?.name || t('drawer.profile');
  const searchResults = quickDestinations.filter(destination =>
    t(destination.label).toLocaleLowerCase(locale).includes(query.trim().toLocaleLowerCase(locale)),
  );
  const challengeCount = challengeProgress?.year === challengeYear ? challengeProgress.count : undefined;
  const challengeTotal = getChallengeWeekCount(challengeYear);

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={dynamicStyles.container}>
      <GradientBackground from={isDark ? '#211836' : '#E9DEFA'} to={isDark ? '#151021' : '#F7F2FF'} />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={dynamicStyles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} colors={[theme.primary]} />}
      >
        <View style={dynamicStyles.hero}>
          <Image source={require('../../assets/home-mountains.jpg')} accessible={false}
            resizeMode="stretch" style={dynamicStyles.heroImage} />
          <View style={dynamicStyles.header}>
            <DrawerMenuButton style={dynamicStyles.iconButton} />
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
            <View style={dynamicStyles.flex} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.searchPages')}
              accessibilityState={{ expanded: searchOpen }} style={dynamicStyles.iconButton}
              onPress={() => { setSearchOpen(value => !value); setQuery(''); }}>
              <Ionicons name={searchOpen ? 'close' : 'search-outline'} size={21} color={theme.text} />
            </TouchableOpacity>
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
          <View style={dynamicStyles.heroCopy}>
            <Text accessibilityRole="header" style={dynamicStyles.title}>
              {t('home.greeting')}{' '}<Text style={{ color: violet }}>{name}</Text>
            </Text>
            <Text style={dynamicStyles.heroSubtitle}>{t('home.heroSubtitle')}</Text>
            <View style={[dynamicStyles.heroRule, { backgroundColor: violet }]} />
          </View>
        </View>

        {searchOpen && (
          <View style={dynamicStyles.performance}>
            <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={t('home.searchPages')}
              accessibilityLabel={t('home.searchPages')} placeholderTextColor={theme.textSecondary} style={dynamicStyles.searchInput} />
            {searchResults.length === 0 && <Text style={dynamicStyles.breakdownLabel}>{t('home.noPages')}</Text>}
            {searchResults.slice(0, 6).map(destination => (
              <TouchableOpacity key={destination.route} accessibilityRole="button" style={dynamicStyles.searchResult}
                onPress={() => {
                  setSearchOpen(false);
                  setQuery('');
                  navigateToMenuDestination(navigation, destination);
                }}>
                <Ionicons name={destination.icon} size={20} color={violet} />
                <Text style={dynamicStyles.sectionTitle}>{t(destination.label)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.journey')}
          style={dynamicStyles.xpCard} onPress={() => navigation.navigate('Profile')} activeOpacity={0.88}>
          <View style={dynamicStyles.levelBadge}>
            <Ionicons name="shield" size={51} color="#F8CA68" />
            <Ionicons name="star" size={19} color="#6443B9" style={dynamicStyles.levelStar} />
          </View>
          <View style={dynamicStyles.xpContent}>
            <Text style={dynamicStyles.sectionTitle}>{t('home.level')} {format(user?.level ?? 1)}</Text>
            <Text style={dynamicStyles.breakdownLabel}>{format(xp)} / {format(xpPerLevel)} {t('profile.xp')}</Text>
            <View accessibilityRole="progressbar" accessibilityLabel={t('home.xpProgress')}
              accessibilityValue={{ min: 0, max: xpPerLevel, now: Math.min(xpPerLevel, Math.max(0, xp)) }} style={dynamicStyles.xpTrack}>
              <View style={[dynamicStyles.xpFill, { width: `${xpPercentage}%` }]} />
            </View>
          </View>
          <View style={dynamicStyles.journey}>
            <Image accessible={false} source={require('../../assets/home-trophy.png')} style={dynamicStyles.trophy} />
            {wide && <Text style={dynamicStyles.statLabel}>{t('home.journey')}</Text>}
            <DirectionalIcon name="chevron-forward" size={17} color={violet} />
          </View>
        </TouchableOpacity>

        <View style={dynamicStyles.quickStats}>
          {([
            { icon: 'checkmark', label: 'home.completedTasks', value: format(stats.tasksDone), tint: '#722BC0' },
            { icon: 'infinite', label: 'home.habitLogs', value: format(stats.habitsDone), tint: '#722BC0' },
            { icon: 'flame', label: 'home.topStreak', value: t('home.streakDays', { count: format(stats.topStreak) }), tint: '#B75B11' },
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

        <View style={wide ? dynamicStyles.columns : dynamicStyles.stack}>
          <View style={wide ? dynamicStyles.mainColumn : undefined}>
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
              onAddTask={() => navigation.navigate('NewTask', { date: today })}
              onAddHabit={() => navigation.navigate('NewHabit')}
            />
          </View>

          <View style={[dynamicStyles.stack, wide && dynamicStyles.sideColumn]}>
            <TouchableOpacity accessibilityRole="button" style={dynamicStyles.challengeCard}
              onPress={() => navigation.navigate('WeeklyChallenges')} activeOpacity={0.88}>
              <GradientBackground from="#522091" to="#812FCC" />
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
              {challengeCount !== undefined && (
                <View style={dynamicStyles.challengeMeter}>
                  <View accessibilityRole="progressbar" accessibilityLabel={t('weeklyChallenges.title')}
                    accessibilityValue={{ min: 0, max: challengeTotal, now: Math.min(challengeCount, challengeTotal) }}
                    style={[dynamicStyles.xpTrack, dynamicStyles.challengeTrack]}>
                    <View style={[dynamicStyles.xpFill, { width: `${Math.min(100, 100 * challengeCount / challengeTotal)}%`, backgroundColor: '#F9EDFF' }]} />
                  </View>
                  <Text style={dynamicStyles.bannerSecondary}>{format(challengeCount)} / {format(challengeTotal)}</Text>
                </View>
              )}
            </TouchableOpacity>

            <View style={dynamicStyles.performance}>
              <View style={dynamicStyles.performanceHeader}>
                <Ionicons name="grid-outline" color={violet} size={20} />
                <Text accessibilityRole="header" style={dynamicStyles.sectionTitle}>{t('home.quickAccess')}</Text>
              </View>
              <View style={dynamicStyles.quickGrid}>
                {quickDestinations.map(destination => (
                  <TouchableOpacity key={destination.route} accessibilityRole="button"
                    style={[dynamicStyles.quickTile, destination.route === 'WeeklyChallenges' && dynamicStyles.fullTile]}
                    onPress={() => navigateToMenuDestination(navigation, destination)}>
                    <Ionicons name={destination.icon} color={violet} size={22} />
                    <Text style={dynamicStyles.statLabel}>{t(destination.label)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </View>

        <View style={wide ? dynamicStyles.columns : dynamicStyles.stack}>
          <TouchableOpacity accessibilityRole="button" style={[dynamicStyles.performance, wide && dynamicStyles.equalColumn]}
            onPress={() => {
              setProgressView('overall');
              scroll.current?.scrollTo({ y: performanceY.current, animated: true });
            }}>
            <View style={dynamicStyles.performanceHeader}>
              <Ionicons name="stats-chart" color={violet} size={21} />
              <Text accessibilityRole="header" style={[dynamicStyles.sectionTitle, dynamicStyles.flex]}>{t('home.overallProgress')}</Text>
              <DirectionalIcon name="chevron-forward" color={violet} size={17} />
            </View>
            <Text style={dynamicStyles.ringValue}>{formatPercent(overallProgress)}</Text>
            <View style={dynamicStyles.xpTrack}>
              <View style={[dynamicStyles.xpFill, { width: `${overallProgress * 100}%` }]} />
            </View>
          </TouchableOpacity>
          <View style={[dynamicStyles.performance, wide && dynamicStyles.equalColumn]}>
            <View style={dynamicStyles.performanceHeader}>
              <Ionicons name="bar-chart-outline" color={violet} size={21} />
              <Text accessibilityRole="header" style={dynamicStyles.sectionTitle}>{t('home.monthStats')}</Text>
            </View>
            <View style={dynamicStyles.quickStats}>
              {([
                { label: 'home.completedTasks', value: format(monthTasks.length) },
                { label: 'home.habitLogs', value: format(monthHabits.length) },
                { label: 'home.topStreak', value: t('home.streakDays', { count: format(monthStreak) }) },
              ] as const).map(item => (
                <View key={item.label} style={dynamicStyles.monthStat}>
                  <Text style={dynamicStyles.statValue}>{item.value}</Text>
                  <Text style={dynamicStyles.statLabel}>{t(item.label)}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={wide ? dynamicStyles.columns : dynamicStyles.stack}>
          <View style={[dynamicStyles.performance, wide && dynamicStyles.equalColumn]}>
            <View style={dynamicStyles.performanceHeader}>
              <Ionicons name="trending-up-outline" color={violet} size={21} />
              <Text accessibilityRole="header" style={[dynamicStyles.sectionTitle, dynamicStyles.flex]}>{t('home.habitTrend')}</Text>
            </View>
            <HabitTrend week={week} locale={locale} accent={violet} border={theme.border} textColor={theme.textSecondary} />
          </View>
          <View style={[dynamicStyles.performance, wide && dynamicStyles.equalColumn]}>
            <View style={dynamicStyles.performanceHeader}>
              <Ionicons name="time-outline" color={violet} size={21} />
              <Text accessibilityRole="header" style={[dynamicStyles.sectionTitle, dynamicStyles.flex]}>{t('home.recentActivity')}</Text>
            </View>
            {recent.length === 0 && <Text style={dynamicStyles.breakdownLabel}>{t('home.noActivity')}</Text>}
            {recent.map(item => (
              <TouchableOpacity key={`${item.kind}-${item.id}`} accessibilityRole="button" style={dynamicStyles.activityRow}
                onPress={() => item.kind === 'habit'
                  ? navigation.navigate('HabitDetails', { habitId: item.target })
                  : navigation.navigate('TaskDetails', { taskId: item.target })}>
                <Ionicons name={item.kind === 'habit' ? 'checkmark-circle' : 'checkbox-outline'} size={21} color={violet} />
                <View style={dynamicStyles.flex}>
                  <Text numberOfLines={2} style={dynamicStyles.activityTitle}>
                    {t(item.kind === 'habit' ? 'home.habitActivity' : 'home.taskActivity', { title: item.title })}
                  </Text>
                  <Text style={dynamicStyles.breakdownLabel}>{new Date(item.date).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={dynamicStyles.performance} onLayout={event => { performanceY.current = event.nativeEvent.layout.y; }}>
          <View style={dynamicStyles.performanceHeader}>
            <Ionicons name="stats-chart" color={violet} size={21} />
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
                  <Circle cx={52} cy={52} r={44} stroke={violet} strokeWidth={7} fill="none"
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
    </SafeAreaView>
  );
}

interface TrendProps {
  week: readonly { date: Date; key: string; expected: number; done: number }[];
  locale: string;
  accent: string;
  border: string;
  textColor: string;
}

function HabitTrend({ week, locale, accent, border, textColor }: TrendProps) {
  const points = week.flatMap(({ date, expected, done }, index) =>
    expected ? [{ date, ratio: done / expected, x: (index + 0.5) * 320 / 7, y: 114 - (done / expected) * 104 }] : []);
  const line = points.map(point => `${point.x},${point.y}`).join(' ');
  const description = points.map(point =>
    `${point.date.toLocaleDateString(locale, { weekday: 'long' })} ${point.ratio.toLocaleString(locale, { style: 'percent' })}`).join(', ');

  return (
    <View accessible={points.length > 0} accessibilityLabel={description || undefined}>
      <Svg width="100%" height={111} viewBox="0 0 320 124" preserveAspectRatio="none" accessible={false}>
        {[10, 36, 62, 88, 114].map(y => <Line key={y} x1={0} x2={320} y1={y} y2={y} stroke={border} />)}
        {points.length > 1 && (
          <>
            <Polygon points={`${points[0].x},114 ${line} ${points[points.length - 1].x},114`} fill={accent} fillOpacity={0.14} />
            <Polyline points={line} stroke={accent} strokeWidth={2.5} fill="none" />
          </>
        )}
        {points.map(point => <Circle key={point.x} cx={point.x} cy={point.y} r={4} fill={accent} />)}
      </Svg>
      <View style={trendLabels.row}>
        {week.map(day => <Text key={day.key} numberOfLines={1} style={[trendLabels.text, { color: textColor }]}>
          {day.date.toLocaleDateString(locale, { weekday: 'short' })}
        </Text>)}
      </View>
    </View>
  );
}

const trendLabels = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', direction: 'ltr' },
  text: { flex: 1, textAlign: 'center', fontSize: 10 },
});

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
  content: { width: '100%', maxWidth: 1090, alignSelf: 'center', padding: 14, paddingBottom: 20, gap: 11 },
  hero: { minHeight: 146, overflow: 'hidden', borderRadius: 22, backgroundColor: isDark ? '#2F2044' : '#EDDEFC' },
  heroImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: isDark ? 0.23 : 0.88 },
  heroCopy: { paddingVertical: 9, paddingHorizontal: 13, maxWidth: '76%', gap: 4 },
  heroSubtitle: { color: theme.text, fontSize: 13, fontWeight: '500' },
  heroRule: { width: 43, height: 3, borderRadius: 2, marginTop: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 53, paddingHorizontal: 8, paddingTop: 4 },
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
    ...cardShadow, minHeight: 82, borderRadius: 19, backgroundColor: theme.cardBackground,
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 10, gap: 9,
  },
  levelBadge: { position: 'relative', alignItems: 'center', justifyContent: 'center' },
  levelStar: { position: 'absolute', top: 14 },
  xpContent: { flex: 1, minWidth: 0, gap: 3 },
  bannerTitle: { color: '#FFF', fontSize: 18, fontWeight: '800' },
  bannerSecondary: { color: '#F7F3FF', fontSize: 12 },
  xpTrack: { height: 8, marginTop: 5, borderRadius: 5, backgroundColor: isDark ? '#4A365F' : '#E4D4F8', overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 5, backgroundColor: '#8B3AE0' },
  trophy: { width: 42, height: 50, resizeMode: 'contain' },
  journey: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 5 },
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
  challengeMeter: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 5 },
  challengeTrack: { flex: 1, backgroundColor: '#FFFFFF47', marginTop: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
  stack: { gap: 11 },
  mainColumn: { flex: 1.12, minWidth: 0 },
  sideColumn: { flex: 1, minWidth: 0 },
  equalColumn: { flex: 1, minWidth: 0, alignSelf: 'stretch' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
  quickTile: {
    width: '32%', minHeight: 58, padding: 6, borderRadius: 11, justifyContent: 'center', alignItems: 'center', gap: 3,
    backgroundColor: isDark ? '#302440' : '#F5ECFC',
  },
  fullTile: { width: '100%', minHeight: 46, flexDirection: 'row', gap: 7 },
  searchInput: { borderColor: theme.border, borderWidth: 1, borderRadius: 12, padding: 10, minHeight: 44, color: theme.text },
  searchResult: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  monthStat: { flex: 1, minWidth: 0, padding: 6, justifyContent: 'center', borderRadius: 9, backgroundColor: isDark ? '#302440' : '#F5ECFC' },
  activityRow: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 45, borderTopWidth: StyleSheet.hairlineWidth, borderColor: theme.border },
  activityTitle: { color: theme.text, fontSize: 13, fontWeight: '600' },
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

import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useCallback, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Polyline, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../contexts/ThemeContext';
import { getAllHabits, getHabitLogsInDateRange, getTasksInDateRange, getYearlyGoals } from '../database';
import { useTranslation } from '../i18n';
import type { RootStackParamList } from '../navigation';
import type { Task, YearlyGoal } from '../types';
import {
  carryTaskToNextWeek, getReviewWeek, getWeeklyCarryovers, getWeeklyGoalFocus,
  setWeeklyGoalFocus, summarizeReview, type WeeklyCarryover,
} from '../services/weeklyReview';
import { getTaskReminderDate, syncTaskReminder } from '../services/taskReminders';
import { formatDate } from '../utils/helpers';

const ratio = (completed: number, planned: number) => planned > 0 ? Math.min(1, completed / planned) : 0;
const metricOptions = ['habits', 'tasks'] as const;
type ChartMetric = typeof metricOptions[number];

function ProgressBar({ completed, planned, color, track }: {
  completed: number;
  planned: number;
  color: string;
  track: string;
}) {
  const progress = ratio(completed, planned);
  return (
    <View accessible={false} style={[styles.track, { backgroundColor: track }]}>
      <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: color }]} />
    </View>
  );
}

interface Review {
  week: ReturnType<typeof getReviewWeek>;
  days: ReturnType<typeof summarizeReview>;
  pending: Task[];
  moved: WeeklyCarryover[];
  nextGoals: YearlyGoal[];
  currentGoals: YearlyGoal[];
  selected: Set<number>;
}

export default function WeeklyReviewScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t, direction } = useTranslation();
  const { theme, isDark } = useTheme();
  const [offset, setOffset] = useState(0);
  const [review, setReview] = useState<Review | null>(null);
  const [chartMetric, setChartMetric] = useState<ChartMetric>('habits');

  const refresh = useCallback(() => {
    const week = getReviewWeek(new Date(), offset);
    const tasks = getTasksInDateRange(week.start, week.end);
    const logs = getHabitLogsInDateRange(week.start, week.end);
    const moved = getWeeklyCarryovers(week.start);
    const selected = new Set(getWeeklyGoalFocus(week.nextStart).map(entry => entry.goal_id));
    const goals: YearlyGoal[] = getYearlyGoals(week.nextGoalYear);
    const currentIds = new Set(getWeeklyGoalFocus(week.start).map(entry => entry.goal_id));
    const currentYear = week.days[3].getFullYear();
    const currentYearGoals: YearlyGoal[] = currentYear === week.nextGoalYear ? goals : getYearlyGoals(currentYear);
    setReview({
      week,
      days: summarizeReview(week.days, tasks, getAllHabits(), logs, moved),
      pending: tasks.filter(task => task.status === 'pending'),
      moved,
      nextGoals: goals.filter(goal => goal.is_completed !== 1 || selected.has(goal.id)),
      currentGoals: currentYearGoals.filter(goal => currentIds.has(goal.id)),
      selected,
    });
  }, [offset]);

  useFocusEffect(refresh);

  const handleCarry = (task: Task) => {
    Alert.alert(t('weeklyReview.carry'), task.title, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('home.agendaPostpone'), onPress: async () => {
        try {
          if (review?.week.start !== getReviewWeek(new Date()).start) {
            refresh();
            return;
          }
          const moved = carryTaskToNextWeek(task.id);
          refresh();
          if (!moved) return;
          const reminder = getTaskReminderDate(moved);
          const scheduled = await syncTaskReminder(moved);
          if (!scheduled && reminder && reminder.getTime() > Date.now()) {
            Alert.alert(t('tasks.reminder'), t('tasks.reminderSchedulingFailed'));
          }
        } catch {
          Alert.alert(t('common.error'), t('home.agendaActionError'));
        }
      } },
    ]);
  };

  const handleGoal = (goalId: number) => {
    if (!review) return;
    try {
      setWeeklyGoalFocus(review.week.nextStart, goalId, !review.selected.has(goalId));
      refresh();
    } catch {
      Alert.alert(t('common.error'), t('home.agendaActionError'));
    }
  };

  const total = (field: 'tasksPlanned' | 'tasksCompleted' | 'habitsPlanned' | 'habitsCompleted') =>
    review?.days.reduce((sum, day) => sum + day[field], 0) ?? 0;
  const locale = t('common.locale');
  const format = (number: number) => number.toLocaleString(locale);
  const percent = (value: number) => value.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 });
  const accent = isDark ? '#C8A4FF' : '#783ACD';
  const tint = isDark ? '#392852' : '#F0E8FC';
  const track = isDark ? '#453952' : '#E8DEF4';
  const completedColor = isDark ? '#64DAB1' : '#008D60';
  const card = [styles.card, { backgroundColor: isDark ? theme.cardBackground : '#FFFCFF', borderColor: tint }];
  const heading = [styles.heading, { color: theme.text }];
  const text = { color: theme.text };
  const muted = { color: theme.textSecondary };
  const metrics = [
    { label: t('home.tasks'), icon: 'checkbox-outline', color: accent, completed: 'tasksCompleted', planned: 'tasksPlanned' },
    { label: t('home.habits'), icon: 'infinite-outline', color: completedColor, completed: 'habitsCompleted', planned: 'habitsPlanned' },
  ] as const;
  const selectedMetric = chartMetric === 'habits' ? metrics[1] : metrics[0];
  const todayDate = formatDate(new Date());
  const rangeDate = (date: Date, year: boolean) => date.toLocaleDateString(locale, {
    weekday: 'short', day: 'numeric', month: 'short', ...(year && { year: 'numeric' }),
  });
  const range = review ? t('weeklyReview.period', {
    start: rangeDate(review.week.days[0], review.week.days[0].getFullYear() !== review.week.days[6].getFullYear()),
    end: rangeDate(review.week.days[6], true),
  }) : '';

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: isDark ? '#181124' : '#F2EAFB' }]} edges={['bottom']}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()}
          style={[styles.button, styles.headerButton, { backgroundColor: theme.cardBackground }]}>
          <DirectionalIcon name="chevron-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <View style={styles.titleGroup}>
          <Ionicons name="stats-chart" size={21} color={accent} />
          <Text accessibilityRole="header" style={[heading, styles.title]}>{t('weeklyReview.title')}</Text>
        </View>
        <DrawerMenuButton color={theme.text} style={[styles.headerButton, { backgroundColor: theme.cardBackground }]} />
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.week, { backgroundColor: theme.cardBackground, borderColor: tint }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.previous')} style={styles.button}
            onPress={() => setOffset(value => value - 1)}>
            <DirectionalIcon name="chevron-back" size={22} color={accent} />
          </TouchableOpacity>
          <View style={styles.period}>
            <Ionicons name="calendar-outline" size={18} color={accent} />
            <Text style={[text, styles.periodLabel]}>{range}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.next')} style={styles.button}
            accessibilityState={{ disabled: offset === 0 }} disabled={offset === 0}
            onPress={() => setOffset(value => Math.min(0, value + 1))}>
            <DirectionalIcon name="chevron-forward" size={22} color={offset === 0 ? theme.textSecondary : accent} />
          </TouchableOpacity>
        </View>

        {review && <>
          <View style={styles.banner}>
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
              <Defs><LinearGradient id="reviewBanner" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0" stopColor="#803EC0" />
                <Stop offset="0.55" stopColor="#5423A5" />
                <Stop offset="1" stopColor="#793CD0" />
              </LinearGradient></Defs>
              <Rect width={100} height={100} fill="url(#reviewBanner)" />
            </Svg>
            <Text accessibilityRole="header" style={styles.bannerTitle}>{t('weeklyReview.overview')}</Text>
            <Image accessible={false} source={require('../../assets/weekly-calendar.png')} style={styles.bannerImage} />
          </View>
          <View style={styles.summary}>
            {metrics.map(metric => (
              <View key={metric.completed} style={[card, styles.stat]}>
                <View style={styles.inline}>
                  <Ionicons name={metric.icon} size={21} color={accent} />
                  <Text style={[heading, styles.metricTitle]}>{metric.label}</Text>
                </View>
                <Text style={[text, styles.statValue]}>
                  {format(total(metric.completed))}<Text style={[muted, styles.statDenominator]}> / {format(total(metric.planned))}</Text>
                </Text>
                <View style={styles.inline}>
                  <View style={styles.barSpace}>
                    <ProgressBar completed={total(metric.completed)} planned={total(metric.planned)} color={metric.color} track={track} />
                  </View>
                  <Text style={[text, styles.statPercent]}>{percent(ratio(total(metric.completed), total(metric.planned)))}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={card}>
            <View style={styles.chartHeader}>
              <View style={styles.inline}>
                <Ionicons name="stats-chart" size={20} color={accent} />
                <Text accessibilityRole="header" style={heading}>{t('weeklyReview.trend')}</Text>
              </View>
              <View style={[styles.segmentation, { backgroundColor: tint }]}>
                {metricOptions.map(option => (
                  <TouchableOpacity key={option} accessibilityRole="tab"
                    accessibilityState={{ selected: chartMetric === option }}
                    onPress={() => setChartMetric(option)}
                    style={[styles.segment, chartMetric === option && { backgroundColor: isDark ? '#674098' : accent }]}>
                    <Text style={[styles.segmentText, { color: chartMetric === option ? '#FFF' : theme.text }]}>
                      {t(`home.${option}`)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <WeeklyChart days={review.days} completed={selectedMetric.completed} planned={selectedMetric.planned}
              locale={locale} accent={accent} track={track} textColor={theme.textSecondary}
              label={selectedMetric.label} rtl={direction === 'rtl'} />
          </View>

          <View style={card}>
            <View style={styles.gridRow}>
              <View style={[styles.inline, styles.day]}>
                <Ionicons name="calendar-outline" size={18} color={accent} />
                <Text accessibilityRole="header" style={[heading, styles.metricTitle]}>{t('weeklyReview.day')}</Text>
              </View>
              {metrics.map(metric => (
                <View key={metric.completed} style={[styles.metric, styles.metricHeader]}>
                  <Ionicons name={metric.icon} size={17} color={accent} />
                  <Text accessibilityRole="header" style={[heading, styles.metricTitle]}>{metric.label}</Text>
                </View>
              ))}
            </View>
            {review.days.map(day => (
              <View key={day.date} style={[styles.gridRow, styles.dailyRow, day.date === todayDate && { backgroundColor: tint }]}>
                <View style={[styles.inline, styles.day]}>
                  <Text style={[styles.weekday, text, { backgroundColor: tint }]}>{day.day.toLocaleDateString(locale, { weekday: 'short' })}</Text>
                  <Text style={[text, styles.dailyDate]}>{day.day.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}</Text>
                </View>
                {metrics.map(metric => (
                  <View key={metric.completed} accessible accessibilityLabel={`${metric.label} ${format(day[metric.completed])}/${format(day[metric.planned])}`}
                    style={styles.metric}>
                    <View style={styles.dailyCount}>
                      <Text style={[text, styles.dailyValue]}>{format(day[metric.completed])}/{format(day[metric.planned])}</Text>
                      {ratio(day[metric.completed], day[metric.planned]) === 1 &&
                        <Ionicons name="checkmark-circle" size={14} color={metric.color} />}
                    </View>
                    <ProgressBar completed={day[metric.completed]} planned={day[metric.planned]}
                      color={metric.color} track={track} />
                  </View>
                ))}
              </View>
            ))}
          </View>

          {(review.pending.length > 0 || review.moved.length > 0) && (
            <View style={card}>
              <Text accessibilityRole="header" style={heading}>{t('weeklyReview.remainingTasks')}</Text>
              {review.pending.map(task => (
                <View key={task.id} style={[styles.item, { backgroundColor: theme.background }]}>
                  <TouchableOpacity accessibilityRole="button" style={styles.day}
                    onPress={() => navigation.navigate('TaskDetails', { taskId: task.id })}>
                    <Text style={text}>{task.title}</Text>
                  </TouchableOpacity>
                  {offset === 0 && (
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.carry')}
                      style={styles.button} onPress={() => handleCarry(task)}>
                      <DirectionalIcon name="arrow-forward-circle-outline" size={24} color={theme.primary} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              {review.moved.map(task => (
                <View key={task.task_id} style={styles.item}>
                  <Text style={[text, styles.day]}>{task.title}</Text>
                  <Text style={[muted, styles.badge, { backgroundColor: theme.background }]}>{t('weeklyReview.carried')}</Text>
                </View>
              ))}
            </View>
          )}

          {review.currentGoals.length > 0 && (
            <View style={card}>
              <Text accessibilityRole="header" style={heading}>{t('weeklyReview.currentGoals')}</Text>
              {review.currentGoals.map(goal => (
                <View key={goal.id} style={styles.item}>
                  <Ionicons name={goal.is_completed === 1 ? 'checkmark-circle-outline' : 'flag-outline'} size={20} color={theme.primary} />
                  <Text style={[text, styles.day]}>{goal.title}</Text>
                </View>
              ))}
            </View>
          )}

          {offset === 0 && (
            <View style={card}>
              <View style={styles.inline}>
                <View style={[styles.goalIcon, { backgroundColor: tint }]}>
                  <Ionicons name="locate" size={23} color={accent} />
                </View>
                <Text accessibilityRole="header" style={[heading, styles.day]}>{t('weeklyReview.nextGoals')}</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('goals.title')}
                  onPress={() => navigation.navigate('Goals')} style={styles.button}>
                  <DirectionalIcon name="chevron-forward" size={21} color={accent} />
                </TouchableOpacity>
              </View>
              {review.nextGoals.length === 0 && <Text style={muted}>{t('weeklyReview.noGoals')}</Text>}
              {review.nextGoals.map(goal => {
                const checked = review.selected.has(goal.id);
                return (
                  <TouchableOpacity key={goal.id} accessibilityRole="checkbox" accessibilityState={{ checked }}
                    accessibilityLabel={goal.title} style={[styles.item, styles.goal, {
                      backgroundColor: theme.background,
                      borderColor: checked ? theme.primary : theme.border,
                    }]} onPress={() => handleGoal(goal.id)}>
                    <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={23} color={theme.primary} />
                    <Text style={[text, styles.day]}>{goal.title}</Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity accessibilityRole="button" style={[styles.addGoal, { backgroundColor: tint }]}
                onPress={() => navigation.navigate('Goals', { createForYear: review.week.nextGoalYear })}>
                <Ionicons name="add-circle" size={22} color={accent} />
                <Text style={heading}>{t('weeklyReview.addGoal')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

interface WeeklyChartProps {
  days: Review['days'];
  completed: 'habitsCompleted' | 'tasksCompleted';
  planned: 'habitsPlanned' | 'tasksPlanned';
  locale: string;
  accent: string;
  track: string;
  textColor: string;
  label: string;
  rtl: boolean;
}

function WeeklyChart({ days, completed, planned, locale, accent, track, textColor, label, rtl }: WeeklyChartProps) {
  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const ordered = rtl ? [...days].reverse() : days;
  const points = ordered.map((day, index) => ({
    day, x: (index + 0.5) * 320 / ordered.length, y: 105 - ratio(day[completed], day[planned]) * 96,
  }));
  const coordinates = points.map(point => `${point.x},${point.y}`).join(' ');
  const summary = days.map(day => `${day.day.toLocaleDateString(locale, { weekday: 'long' })} ${day[completed].toLocaleString(locale)}/${day[planned].toLocaleString(locale)}`).join(', ');

  return (
    <View accessible accessibilityLabel={`${label}. ${summary}`} style={styles.chart}>
      <View style={styles.axis}>
        {ticks.map(value => (
          <Text key={value} style={[styles.axisLabel, { color: textColor }]}>
            {value.toLocaleString(locale, { style: 'percent' })}
          </Text>
        ))}
      </View>
      <View style={styles.chartPlot}>
        <Svg width="100%" height={114} viewBox="0 0 320 114" preserveAspectRatio="none" accessible={false}>
          <Defs>
            <LinearGradient id="reviewArea" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0" stopColor={accent} stopOpacity={0.5} />
              <Stop offset="1" stopColor={accent} stopOpacity={0.05} />
            </LinearGradient>
          </Defs>
          {ticks.map(value => <Line key={value} x1={0} x2={320} y1={105 - value * 96} y2={105 - value * 96} stroke={track} />)}
          {points.length > 0 && (
            <>
              <Polygon points={`${points[0].x},105 ${coordinates} ${points[points.length - 1].x},105`} fill="url(#reviewArea)" />
              <Polyline points={coordinates} stroke={accent} strokeWidth={2.4} strokeLinejoin="round" fill="none" />
            </>
          )}
          {points.map(({ day, x, y }) => <Circle key={day.date} cx={x} cy={y} r={3.3} fill={day[planned] > 0 ? '#FFF' : track} stroke={accent} strokeWidth={1.5} />)}
        </Svg>
        <View style={styles.chartLabels}>
          {ordered.map(day => (
            <View key={day.date} style={styles.chartLabel}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.axisLabel, { color: textColor }]}>
                {day.day.toLocaleDateString(locale, { weekday: 'short' })}
              </Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.axisLabel, { color: textColor }]}>
                {day.day.toLocaleDateString(locale, { day: '2-digit', month: '2-digit' })}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12 },
  headerButton: { borderRadius: 15, elevation: 2 },
  titleGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  title: { fontSize: 21, flexShrink: 1, fontWeight: '800' },
  heading: { fontSize: 16, fontWeight: '700' },
  scroll: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 13, paddingBottom: 28, gap: 10 },
  week: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 24, paddingHorizontal: 2 },
  period: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  periodLabel: { flexShrink: 1, fontSize: 13, textAlign: 'center', fontWeight: '700' },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: {
    padding: 11, borderRadius: 18, borderWidth: 1, gap: 7, elevation: 2,
    shadowColor: '#482B79', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  banner: { minHeight: 83, borderRadius: 17, overflow: 'hidden', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center' },
  bannerTitle: { flex: 1, color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  bannerImage: { width: 93, height: 83, resizeMode: 'contain' },
  summary: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, minWidth: 0, gap: 5 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metricTitle: { flexShrink: 1, fontSize: 13 },
  barSpace: { flex: 1 },
  statPercent: { fontSize: 12, fontWeight: '700' },
  statValue: { fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statDenominator: { fontSize: 15, fontWeight: '500' },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  chartHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  segmentation: { flexDirection: 'row', borderRadius: 16, padding: 2 },
  segment: { minHeight: 33, justifyContent: 'center', borderRadius: 15, paddingHorizontal: 9 },
  segmentText: { fontSize: 12, fontWeight: '700' },
  chart: { flexDirection: 'row', direction: 'ltr', gap: 4 },
  chartPlot: { flex: 1, minWidth: 0 },
  axis: { height: 114, justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 3, paddingBottom: 3 },
  axisLabel: { fontSize: 9, fontWeight: '600', textAlign: 'center' },
  chartLabels: { flexDirection: 'row' },
  chartLabel: { flex: 1, minWidth: 0 },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 3 },
  dailyRow: { minHeight: 34, borderRadius: 8, paddingVertical: 3 },
  day: { flex: 1.15, minWidth: 0 },
  weekday: { fontSize: 11, fontWeight: '700', borderRadius: 7, paddingHorizontal: 5, paddingVertical: 4 },
  dailyDate: { fontSize: 11, flexShrink: 1 },
  metric: { flex: 1, minWidth: 0, gap: 3 },
  metricHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 26 },
  dailyCount: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  dailyValue: { textAlign: 'center', fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, flexShrink: 1 },
  goal: { borderWidth: 1 },
  goalIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  addGoal: { minHeight: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
});

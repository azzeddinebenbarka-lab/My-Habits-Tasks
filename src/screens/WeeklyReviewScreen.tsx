import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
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

function ProgressBar({ completed, planned, color, track }: {
  completed: number;
  planned: number;
  color: string;
  track: string;
}) {
  const progress = planned > 0 ? Math.min(1, completed / planned) : 0;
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
  const { t, language } = useTranslation();
  const { theme } = useTheme();
  const [offset, setOffset] = useState(0);
  const [review, setReview] = useState<Review | null>(null);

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
  const dayLabel = (date: Date) => date.toLocaleDateString(language, { weekday: 'short', day: 'numeric', month: 'short' });
  const card = [styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }];
  const heading = [styles.heading, { color: theme.text }];
  const text = { color: theme.text };
  const muted = { color: theme.textSecondary };
  const metrics = [
    { label: t('home.tasks'), icon: 'checkbox-outline', color: theme.primary, completed: 'tasksCompleted', planned: 'tasksPlanned' },
    { label: t('home.habits'), icon: 'repeat-outline', color: theme.success, completed: 'habitsCompleted', planned: 'habitsPlanned' },
  ] as const;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]} edges={['bottom']}>
      <View style={styles.header}>
        <DrawerMenuButton />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')} onPress={() => navigation.goBack()} style={styles.button}>
          <DirectionalIcon name="arrow-back" size={23} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[heading, styles.title]}>{t('weeklyReview.title')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.week, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.previous')} style={styles.button}
            onPress={() => setOffset(value => value - 1)}>
            <DirectionalIcon name="chevron-back" size={22} color={theme.primary} />
          </TouchableOpacity>
          <Text style={[text, styles.period]}>
            {review ? `${dayLabel(review.week.days[0])} – ${dayLabel(review.week.days[6])}, ${review.week.days[6].getFullYear()}` : ''}
          </Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.next')} style={styles.button}
            accessibilityState={{ disabled: offset === 0 }} disabled={offset === 0}
            onPress={() => setOffset(value => Math.min(0, value + 1))}>
            <DirectionalIcon name="chevron-forward" size={22} color={offset === 0 ? theme.textSecondary : theme.primary} />
          </TouchableOpacity>
        </View>

        {review && <>
          <View style={card}>
            <Text accessibilityRole="header" style={heading}>{t('weeklyReview.completedVsPlanned')}</Text>
            <View style={styles.summary}>
              {metrics.map(metric => (
                <View key={metric.completed} style={[styles.stat, { backgroundColor: theme.background }]}>
                  <Ionicons name={metric.icon} size={21} color={metric.color} />
                  <Text style={muted}>{metric.label}</Text>
                  <Text style={[text, styles.statValue]}>
                    {total(metric.completed)}<Text style={[muted, styles.statDenominator]}> / {total(metric.planned)}</Text>
                  </Text>
                  <ProgressBar completed={total(metric.completed)} planned={total(metric.planned)}
                    color={metric.color} track={theme.border} />
                </View>
              ))}
            </View>
          </View>
          <View style={card}>
            <View style={styles.gridRow}>
              <Text accessibilityRole="header" style={[heading, styles.day]}>{t('weeklyReview.day')}</Text>
              {metrics.map(metric => <Text key={metric.completed} style={[muted, styles.metric]}>{metric.label}</Text>)}
            </View>
            {review.days.map(day => (
              <View key={day.date} style={[styles.gridRow, { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                <Text style={[text, styles.day]}>{dayLabel(day.day)}</Text>
                {metrics.map(metric => (
                  <View key={metric.completed} accessible accessibilityLabel={`${metric.label} ${day[metric.completed]}/${day[metric.planned]}`}
                    style={styles.metric}>
                    <Text style={[text, styles.dailyValue]}>{day[metric.completed]}/{day[metric.planned]}</Text>
                    <ProgressBar completed={day[metric.completed]} planned={day[metric.planned]}
                      color={metric.color} track={theme.border} />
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
              <Text accessibilityRole="header" style={heading}>{t('weeklyReview.nextGoals')}</Text>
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
            </View>
          )}
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 25, flex: 1 },
  heading: { fontSize: 17, fontWeight: '700' },
  scroll: { paddingHorizontal: 16, paddingBottom: 28, gap: 14 },
  week: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 16, padding: 4 },
  period: { textAlign: 'center', flex: 1, fontWeight: '600' },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, gap: 10 },
  summary: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, borderRadius: 14, padding: 12, gap: 6 },
  statValue: { fontSize: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statDenominator: { fontSize: 15, fontWeight: '500' },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  gridRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  day: { flex: 1 },
  metric: { flex: 0.7, textAlign: 'center', gap: 4 },
  dailyValue: { textAlign: 'center', fontWeight: '600', fontVariant: ['tabular-nums'] },
  item: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, flexShrink: 1 },
  goal: { borderWidth: 1 },
});

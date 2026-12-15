import React, { useState } from 'react';
import { Alert, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import type { Habit, Task } from '../types';

interface Props {
  tasks: Task[];
  habits: Habit[];
  completedHabits: ReadonlySet<string>;
  nextReminder: { label: string; date: Date } | null;
  onToggleTask: (id: string) => void;
  onToggleHabit: (id: string) => void;
  onPostponeTask: (id: string) => void;
  onOpenTask: (id: string) => void;
  onOpenHabit: (id: string) => void;
  onOpenFocus: () => void;
  onOpenWeeklyReview: () => void;
  onAddTask: () => void;
  onAddHabit: () => void;
}

export const DailyAgenda = ({
  tasks, habits, completedHabits, nextReminder, onToggleTask, onToggleHabit,
  onPostponeTask, onOpenTask, onOpenHabit, onOpenFocus, onOpenWeeklyReview, onAddTask, onAddHabit,
}: Props) => {
  const { theme, isDark } = useTheme();
  const { t, language } = useTranslation();
  const [expanded, setExpanded] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const taskLimit = showAll ? tasks.length : 4;
  const habitLimit = showAll ? habits.length : 4;
  const hidden = tasks.length + habits.length - Math.min(tasks.length, taskLimit) - Math.min(habits.length, habitLimit);

  const total = tasks.length + habits.length;
  const doneTasks = tasks.filter(task => task.status === 'completed').length;
  const doneHabits = habits.filter(habit => completedHabits.has(habit.id)).length;
  const doneCount = doneTasks + doneHabits;
  const progress = total ? doneCount / total : 0;
  const format = (value: number) => value.toLocaleString(t('common.locale'));

  const violet = isDark ? '#D1AEFD' : '#681DB4';
  const tint = isDark ? '#38274E' : '#F2EAFB';
  const checkedTint = isDark ? '#3C2955' : '#F0E5FA';
  const rowTint = isDark ? '#292532' : '#F8F5FA';

  const chooseNewItem = () => {
    Alert.alert(t('home.agendaAdd'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('newTask.title'), onPress: onAddTask },
      { text: t('newHabit.title'), onPress: onAddHabit },
    ]);
  };

  const shareAgenda = async () => {
    const sections = [
      { label: t('home.habits'), rows: habits.map(habit =>
        `${completedHabits.has(habit.id) ? '✓' : '☐'} ${habit.emoji ? habit.emoji + ' ' : ''}${habit.title}`) },
      { label: t('home.tasks'), rows: tasks.map(task =>
        `${task.status === 'completed' ? '✓' : '☐'} ${task.title}`) },
    ].filter(section => section.rows.length > 0);
    const title = t('home.today');
    const summary = t('home.agendaProgress', { done: format(doneCount), total: format(total) });
    const message = [title, summary, ...sections.map(section => [section.label, ...section.rows].join('\n'))].join('\n\n');
    try {
      await Share.share({ title, message });
    } catch {
      Alert.alert(t('common.error'), t('home.agendaShareError'));
    }
  };

  const check = (title: string, checked: boolean, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={title}
      accessibilityState={{ checked }} onPress={onPress} style={styles.iconButton}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={23}
        color={checked ? violet : theme.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: isDark ? theme.cardBackground : '#FFFCFF', borderColor: tint }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={total > 0 ? `${t('home.today')}. ${t('home.agendaProgress', { done: format(doneCount), total: format(total) })}` : t('home.today')}
        onPress={() => setExpanded(value => !value)}
        style={styles.heading}
      >
        <View style={[styles.headingIcon, { backgroundColor: tint }]}>
          <Ionicons name="calendar-outline" size={21} color={violet} />
        </View>
        <Text style={[styles.title, { color: theme.text }]}>{t('home.today')}</Text>
        {total > 0 && <Text style={{ color: theme.textSecondary }}>{format(doneCount)}/{format(total)}</Text>}
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={violet} />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {tasks.length === 0 && habits.length === 0 && (
            <Text style={{ color: theme.textSecondary }}>{t('home.agendaEmpty')}</Text>
          )}
          {total > 0 && (
            <View style={styles.summary}>
              <View style={styles.ring} accessibilityRole="progressbar" accessibilityLabel={t('home.agendaCompletion')}
                accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
                <Svg width={84} height={84} viewBox="0 0 84 84" style={StyleSheet.absoluteFill}>
                  <Circle cx={42} cy={42} r={36} stroke={tint} strokeWidth={6} fill="none" />
                  {progress > 0 && <Circle cx={42} cy={42} r={36} stroke={violet} strokeWidth={6}
                    fill="none" strokeLinecap="round" rotation={-90} origin="42,42"
                    strokeDasharray={[2 * Math.PI * 36, 2 * Math.PI * 36]}
                    strokeDashoffset={2 * Math.PI * 36 * (1 - progress)} />}
                </Svg>
                <Text style={[styles.percent, { color: theme.text }]}>
                  {progress.toLocaleString(t('common.locale'), { style: 'percent', maximumFractionDigits: 0 })}
                </Text>
              </View>
              <View style={styles.summaryCounts}>
                {([
                  { key: 'home.habits', count: doneHabits, target: habits.length, icon: 'infinite-outline' },
                  { key: 'home.tasks', count: doneTasks, target: tasks.length, icon: 'checkbox-outline' },
                ] as const).map(item => (
                  <View key={item.key} style={[styles.summaryRow, { borderColor: tint }]}>
                    <Ionicons name={item.icon} size={18} color={violet} />
                    <Text style={[styles.summaryText, { color: theme.text }]}>{t(item.key)}</Text>
                    <Text style={{ color: theme.textSecondary }}>{format(item.count)}/{format(item.target)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {habits.length > 0 && <Text accessibilityRole="header" style={[styles.section, { color: violet, backgroundColor: tint }]}>{t('home.habits')}</Text>}
          {habits.slice(0, habitLimit).map(habit => {
            const done = completedHabits.has(habit.id);
            return (
              <View key={habit.id} style={[styles.row, { backgroundColor: done ? checkedTint : rowTint }]}>
                {check(habit.title, done, () => onToggleHabit(habit.id))}
                <TouchableOpacity accessibilityRole="button" onPress={() => onOpenHabit(habit.id)} style={styles.description}>
                  <Text style={{ color: theme.text }} numberOfLines={2}>
                    {habit.emoji ? `${habit.emoji} ` : ''}{habit.title}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}

          {tasks.length > 0 && <Text accessibilityRole="header" style={[styles.section, { color: violet, backgroundColor: tint }]}>{t('home.tasks')}</Text>}
          {tasks.slice(0, taskLimit).map(task => {
            const done = task.status === 'completed';
            return (
              <View key={task.id} style={[styles.row, { backgroundColor: done ? checkedTint : rowTint }]}>
                {check(task.title, done, () => onToggleTask(task.id))}
                <TouchableOpacity accessibilityRole="button" onPress={() => onOpenTask(task.id)} style={styles.description}>
                  <Text style={{ color: theme.text }} numberOfLines={2}>
                    {task.title}
                  </Text>
                  {task.due_time && (
                    <Text style={{ color: theme.textSecondary }}>{task.due_time}</Text>
                  )}
                </TouchableOpacity>
                {!done && (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.agendaTomorrow')}
                    onPress={() => onPostponeTask(task.id)} style={styles.iconButton}>
                    <Ionicons name="calendar-outline" size={21} color={violet} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}

          {nextReminder && (
            <View style={styles.reminder}>
              <Ionicons name="notifications-outline" size={18} color={theme.textSecondary} />
              <Text style={{ flex: 1, color: theme.textSecondary }} numberOfLines={2}>
                {t('home.agendaNextReminder')} · {nextReminder.date.toLocaleString(language, {
                  weekday: 'short', hour: '2-digit', minute: '2-digit',
                })}{nextReminder.label ? ` · ${nextReminder.label}` : ''}
              </Text>
            </View>
          )}
          <View style={styles.footer}>
            {total > 0 && (
              <TouchableOpacity accessibilityRole="button" style={[styles.link, styles.showItems]}
                onPress={() => {
                  if (showAll || hidden > 0) setShowAll(value => !value);
                  else setExpanded(false);
                }}>
                <Text style={[styles.showLabel, { color: violet }]}>
                  {hidden > 0 ? t('home.agendaShowMore', { count: format(hidden) }) : t('home.agendaShowLess')}
                </Text>
                <Ionicons name={hidden > 0 ? 'chevron-down' : 'chevron-up'} size={15} color={violet} />
              </TouchableOpacity>
            )}
            <View style={styles.footerActions}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.agendaAdd')}
                style={[styles.iconButton, styles.footerButton, { backgroundColor: tint }]} onPress={chooseNewItem}>
                <Ionicons name="add" size={23} color={violet} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('weeklyReview.title')}
                style={[styles.iconButton, styles.footerButton, { backgroundColor: tint }]} onPress={onOpenWeeklyReview}>
                <Ionicons name="stats-chart-outline" size={20} color={violet} />
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.agendaShare')}
                accessibilityState={{ disabled: total === 0 }} disabled={total === 0}
                style={[styles.iconButton, styles.footerButton, { backgroundColor: tint }, total === 0 && styles.disabled]}
                onPress={() => void shareAgenda()}>
                <Ionicons name="share-social" size={20} color={violet} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
      {!expanded && <View style={[styles.shortcuts, { borderColor: tint }]}>
        <TouchableOpacity accessibilityRole="button" onPress={onOpenFocus} style={styles.link}>
          <Ionicons name="timer-outline" size={18} color={violet} />
          <Text style={{ color: violet }}>{t('home.focus')}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onOpenWeeklyReview} style={styles.link}>
          <Ionicons name="stats-chart-outline" size={18} color={violet} />
          <Text style={{ color: violet }}>{t('weeklyReview.title')}</Text>
        </TouchableOpacity>
      </View>}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 23, borderWidth: 1, elevation: 2,
    shadowColor: '#55416B', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16, paddingVertical: 8 },
  headingIcon: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  body: { paddingHorizontal: 12, paddingBottom: 12, gap: 8 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 2 },
  ring: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  percent: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryCounts: { flex: 1, minWidth: 0 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', minHeight: 33, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  summaryText: { flex: 1, fontSize: 13, fontWeight: '600' },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  title: { fontSize: 20, fontWeight: '700', flex: 1 },
  section: { paddingVertical: 7, paddingHorizontal: 11, borderRadius: 9, fontSize: 15, fontWeight: '700', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, borderRadius: 10 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  description: { flex: 1, justifyContent: 'center', minHeight: 44, paddingVertical: 4, paddingEnd: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingTop: 4 },
  showItems: { flexShrink: 1, paddingHorizontal: 5 },
  showLabel: { flexShrink: 1, fontSize: 13, fontWeight: '600' },
  footerActions: { flexDirection: 'row', gap: 6, marginStart: 'auto' },
  footerButton: { borderRadius: 13 },
  disabled: { opacity: 0.5 },
});

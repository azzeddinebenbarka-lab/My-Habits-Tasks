import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
}

export const DailyAgenda = ({
  tasks, habits, completedHabits, nextReminder, onToggleTask, onToggleHabit,
  onPostponeTask, onOpenTask, onOpenHabit, onOpenFocus, onOpenWeeklyReview,
}: Props) => {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const taskLimit = showAll ? tasks.length : 4;
  const habitLimit = showAll ? habits.length : 4;
  const hidden = tasks.length + habits.length - Math.min(tasks.length, taskLimit) - Math.min(habits.length, habitLimit);

  const total = tasks.length + habits.length;
  const doneCount = tasks.filter(task => task.status === 'completed').length + completedHabits.size;
  const format = (value: number) => value.toLocaleString(t('common.locale'));

  const check = (title: string, checked: boolean, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={title}
      accessibilityState={{ checked }} onPress={onPress} style={styles.iconButton}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={23}
        color={checked ? theme.success : theme.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={total > 0 ? `${t('home.today')}. ${t('home.agendaProgress', { done: doneCount, total })}` : t('home.today')}
        onPress={() => setExpanded(value => !value)}
        style={styles.heading}
      >
        <Ionicons name="calendar-outline" size={22} color={theme.primary} />
        <Text style={[styles.title, { color: theme.text }]}>{t('home.today')}</Text>
        {total > 0 && <Text style={{ color: theme.textSecondary }}>{format(doneCount)}/{format(total)}</Text>}
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={19} color={theme.primary} />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {tasks.length === 0 && habits.length === 0 && (
            <Text style={{ color: theme.textSecondary }}>{t('home.agendaEmpty')}</Text>
          )}

          {tasks.length > 0 && <Text style={[styles.section, { color: theme.textSecondary }]}>{t('home.tasks')}</Text>}
          {tasks.slice(0, taskLimit).map(task => {
            const done = task.status === 'completed';
            return (
              <View key={task.id} style={[styles.row, { borderColor: theme.border }]}>
                {check(task.title, done, () => onToggleTask(task.id))}
                <TouchableOpacity accessibilityRole="button" onPress={() => onOpenTask(task.id)} style={styles.description}>
                  <Text style={{ color: theme.text, textDecorationLine: done ? 'line-through' : 'none' }} numberOfLines={2}>
                    {task.title}
                  </Text>
                  {task.due_time && (
                    <Text style={{ color: theme.textSecondary }}>{task.due_time}</Text>
                  )}
                </TouchableOpacity>
                {!done && (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('home.agendaTomorrow')}
                    onPress={() => onPostponeTask(task.id)} style={styles.iconButton}>
                    <Ionicons name="calendar-outline" size={21} color={theme.primary} />
                  </TouchableOpacity>
                )}
              </View>
            );
          })}

          {habits.length > 0 && <Text style={[styles.section, { color: theme.textSecondary }]}>{t('home.habits')}</Text>}
          {habits.slice(0, habitLimit).map(habit => {
            const done = completedHabits.has(habit.id);
            return (
              <View key={habit.id} style={[styles.row, { borderColor: theme.border }]}>
                {check(habit.title, done, () => onToggleHabit(habit.id))}
                <TouchableOpacity accessibilityRole="button" onPress={() => onOpenHabit(habit.id)} style={styles.description}>
                  <Text style={{ color: theme.text, textDecorationLine: done ? 'line-through' : 'none' }} numberOfLines={2}>
                    {habit.emoji} {habit.title}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}

          {(showAll || hidden > 0) && (
            <TouchableOpacity accessibilityRole="button" onPress={() => setShowAll(value => !value)} style={styles.link}>
              <Text style={{ color: theme.primary }}>
                {showAll ? t('home.agendaShowLess') : t('home.agendaShowMore', { count: hidden })}
              </Text>
            </TouchableOpacity>
          )}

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
        </View>
      )}
      <View style={[styles.shortcuts, { borderColor: theme.border }]}>
        <TouchableOpacity accessibilityRole="button" onPress={onOpenFocus} style={styles.link}>
          <Ionicons name="timer-outline" size={18} color={theme.primary} />
          <Text style={{ color: theme.primary }}>{t('home.focus')}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onOpenWeeklyReview} style={styles.link}>
          <Ionicons name="stats-chart-outline" size={18} color={theme.primary} />
          <Text style={{ color: theme.primary }}>{t('weeklyReview.title')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 19, borderWidth: 1, elevation: 2,
    shadowColor: '#304372', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 16, paddingVertical: 8 },
  body: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, paddingHorizontal: 16, borderTopWidth: StyleSheet.hairlineWidth },
  reminder: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  title: { fontSize: 20, fontWeight: '700', flex: 1 },
  section: { marginTop: 4, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 48 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  description: { flex: 1, justifyContent: 'center', minHeight: 44, paddingVertical: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
});

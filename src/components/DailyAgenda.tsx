import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import type { Habit, Task } from '../types';

interface Props {
  today: string;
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
  onOpenNotifications: () => void;
}

export const DailyAgenda = ({
  today, tasks, habits, completedHabits, nextReminder, onToggleTask, onToggleHabit,
  onPostponeTask, onOpenTask, onOpenHabit, onOpenFocus, onOpenWeeklyReview, onOpenNotifications,
}: Props) => {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const taskLimit = expanded ? tasks.length : 4;
  const habitLimit = expanded ? habits.length : 4;
  const hidden = tasks.length + habits.length - Math.min(tasks.length, taskLimit) - Math.min(habits.length, habitLimit);

  const check = (title: string, checked: boolean, onPress: () => void) => (
    <TouchableOpacity accessibilityRole="checkbox" accessibilityLabel={title}
      accessibilityState={{ checked }} onPress={onPress} style={styles.iconButton}>
      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={23}
        color={checked ? theme.success : theme.textSecondary} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: theme.text }]}>{t('home.today')}</Text>
        <TouchableOpacity accessibilityRole="button" onPress={onOpenFocus} style={styles.link}>
          <Ionicons name="timer-outline" size={18} color={theme.primary} />
          <Text style={{ color: theme.primary }}>{t('home.focus')}</Text>
        </TouchableOpacity>
      </View>

      {tasks.length === 0 && habits.length === 0 && (
        <Text style={{ color: theme.textSecondary }}>{t('home.agendaEmpty')}</Text>
      )}

      {tasks.length > 0 && <Text style={[styles.section, { color: theme.textSecondary }]}>{t('home.tasks')}</Text>}
      {tasks.slice(0, taskLimit).map(task => {
        const done = task.status === 'completed';
        const late = task.due_date.slice(0, 10) < today;
        return (
          <View key={task.id} style={[styles.row, { borderColor: theme.border }]}>
            {check(task.title, done, () => onToggleTask(task.id))}
            <TouchableOpacity accessibilityRole="button" onPress={() => onOpenTask(task.id)} style={styles.description}>
              <Text style={{ color: theme.text, textDecorationLine: done ? 'line-through' : 'none' }} numberOfLines={2}>
                {task.title}
              </Text>
              {(late || task.due_time) && (
                <Text style={{ color: late ? theme.warning : theme.textSecondary }}>
                  {late ? t('home.agendaOverdue') : task.due_time}
                </Text>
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

      {(expanded || hidden > 0) && (
        <TouchableOpacity accessibilityRole="button" onPress={() => setExpanded(value => !value)} style={styles.link}>
          <Text style={{ color: theme.primary }}>
            {expanded ? t('home.agendaShowLess') : t('home.agendaShowMore', { count: hidden })}
          </Text>
        </TouchableOpacity>
      )}

      {nextReminder && (
        <TouchableOpacity accessibilityRole="button" onPress={onOpenNotifications} style={styles.link}>
          <Ionicons name="notifications-outline" size={18} color={theme.primary} />
          <Text style={{ flex: 1, color: theme.textSecondary }} numberOfLines={2}>
            {t('home.agendaNextReminder')} · {nextReminder.date.toLocaleString(language, {
              weekday: 'short', hour: '2-digit', minute: '2-digit',
            })}{nextReminder.label ? ` · ${nextReminder.label}` : ''}
          </Text>
        </TouchableOpacity>
      )}
      <TouchableOpacity accessibilityRole="button" onPress={onOpenWeeklyReview} style={styles.link}>
        <Ionicons name="stats-chart-outline" size={18} color={theme.primary} />
        <Text style={{ color: theme.primary }}>{t('weeklyReview.title')}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginBottom: 18, padding: 16, borderRadius: 18, borderWidth: 1, gap: 8 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '700', flexShrink: 1 },
  section: { marginTop: 4, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 48 },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  description: { flex: 1, justifyContent: 'center', minHeight: 44, paddingVertical: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
});

import { getHabitById, getHabitLogs } from '../database';
import { habitOccursOn, previousHabitOccurrence } from './habitSchedule';
import type { Habit } from '../types';

export const calculateCurrentStreak = (habitId: string): number => {
  const habit = getHabitById(habitId);
  if (!habit) return 0;

  const completed = new Set(getHabitLogs(habitId).filter(log => log.status === 'done').map(log => log.date));
  return calculateStreakFromDates(habit, completed, formatDate(new Date()));
};

export const calculateStreakFromDates = (habit: Habit, completed: ReadonlySet<string>, today: string): number => {
  let date = habitOccursOn(habit, today) && completed.has(today)
    ? today
    : previousHabitOccurrence(habit, today);
  let streak = 0;
  while (date && completed.has(date)) {
    streak++;
    date = previousHabitOccurrence(habit, date);
  }
  return streak;
};

export const calculateTotalCompletions = (habitId: string): number => {
  return getHabitLogs(habitId).filter(log => log.status === 'done').length;
};

export const calculateBestStreak = (habitId: string): number => {
  const habit = getHabitById(habitId);
  if (!habit) return 0;

  const completed = new Set(getHabitLogs(habitId)
    .filter(log => log.status === 'done')
    .map(log => log.date));
  return calculateBestStreakFromDates(habit, completed);
};

export const calculateBestStreakFromDates = (habit: Habit, completed: ReadonlySet<string>): number => {
  let best = 0;
  let current = 0;
  let previous: string | undefined;
  for (const date of [...completed].filter(date => habitOccursOn(habit, date)).sort()) {
    current = previous && previousHabitOccurrence(habit, date) === previous ? current + 1 : 1;
    best = Math.max(best, current);
    previous = date;
  }
  return best;
};

// Formater la date au format YYYY-MM-DD
export const formatDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Obtenir les jours de la semaine actuelle
export const getWeekDays = (date: Date = new Date()): Date[] => {
  const days: Date[] = [];
  const current = new Date(date);
  const day = current.getDay();
  const diff = current.getDate() - day + (day === 0 ? -6 : 1); // Lundi = premier jour

  current.setDate(diff);
  for (let i = 0; i < 7; i++) {
    days.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return days;
};

// Obtenir le nom du jour abrégé
export const getDayName = (date: Date): string => {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[date.getDay()];
};

// Obtenir le nom du mois
export const getMonthName = (date: Date): string => {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return months[date.getMonth()];
};

// Générer un ID unique
export const generateId = (prefix: string = ''): string => {
  return `${prefix}${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

// Formater l'heure au format HH:MM
export const formatTime = (date: Date): string => {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

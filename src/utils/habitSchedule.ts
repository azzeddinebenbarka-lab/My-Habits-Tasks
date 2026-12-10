import type { Habit } from '../types';

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export const getHabitWeekday = (day: string): number => {
  const name = day.toLowerCase();
  return weekdays.findIndex(weekday => weekday === name || weekday.slice(0, 3) === name);
};

export const habitOccursOn = (habit: Habit, date: string): boolean => {
  if (date < habit.start_date) return false;
  if (habit.repeat_days?.length && habit.frequency_type !== 'monthly') {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return habit.repeat_days.some(day => getHabitWeekday(day) === weekday);
  }
  return habit.frequency_type === 'daily';
};

export const previousHabitOccurrence = (habit: Habit, date: string): string | undefined => {
  const day = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(day.getTime())) return undefined;

  // Every supported schedule repeats at least once in seven days.
  for (let offset = 0; offset < 7; offset++) {
    day.setUTCDate(day.getUTCDate() - 1);
    const candidate = day.toISOString().slice(0, 10);
    if (candidate < habit.start_date) return undefined;
    if (habitOccursOn(habit, candidate)) return candidate;
  }
  return undefined;
};

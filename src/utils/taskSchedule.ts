import { formatDate } from './helpers';

export type TaskInterval = 'daily' | 'fifteenDays' | 'monthly' | 'threeMonths';
export type CustomTaskSchedule = 'none' | 'thisWeek' | 'fifteenDays' | 'oneMonth' | 'daily' | 'weekly';
export const MAX_TASK_OCCURRENCES = 365;

type Schedule =
  | { mode: 'custom'; preset: CustomTaskSchedule; days: readonly number[] }
  | { mode: 'interval'; interval: TaskInterval };

export const localTaskDate = (value: string): Date => new Date(`${value.slice(0, 10)}T12:00:00`);

export const taskDateKey = (value: string): string | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value)) return undefined;
  const date = localTaskDate(value);
  const key = value.slice(0, 10);
  if (Number.isFinite(date.getTime()) && formatDate(date) === key) return key;
};

export const addTaskDays = (date: Date, days: number): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);

export const addTaskMonths = (date: Date, months: number): Date => {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + months + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + months, Math.min(date.getDate(), lastDay), 12);
};

export const getTaskOccurrenceDates = (start: Date, end: Date, schedule: Schedule): string[] => {
  const first = addTaskDays(start, 0);
  if (!Number.isFinite(first.getTime())) return [];
  if (schedule.mode === 'custom') {
    if (schedule.preset === 'none') return [formatDate(first)];
    if (schedule.preset === 'thisWeek') end = addTaskDays(first, (7 - first.getDay()) % 7);
    if (schedule.preset === 'fifteenDays') end = addTaskDays(first, 14);
    if (schedule.preset === 'oneMonth') end = addTaskDays(addTaskMonths(first, 1), -1);
    if (schedule.preset === 'weekly' && !schedule.days.some(day => Number.isInteger(day) && day >= 0 && day <= 6)) return [];
  }

  const last = addTaskDays(end, 0);
  if (!Number.isFinite(last.getTime())) return [];
  const occurrences: string[] = [];
  for (let index = 0; occurrences.length <= MAX_TASK_OCCURRENCES; index++) {
    let date = addTaskDays(first, index);
    if (schedule.mode === 'interval') {
      if (schedule.interval === 'fifteenDays') date = addTaskDays(first, index * 15);
      if (schedule.interval === 'monthly') date = addTaskMonths(first, index);
      if (schedule.interval === 'threeMonths') date = addTaskMonths(first, index * 3);
    }
    if (date > last) break;
    if (schedule.mode === 'custom' && schedule.preset === 'weekly' && !schedule.days.includes(date.getDay())) continue;
    occurrences.push(formatDate(date));
  }
  return occurrences;
};

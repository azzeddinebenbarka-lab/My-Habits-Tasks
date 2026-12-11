import { getDb } from '../database/database';
import { getTaskById, updateTask } from '../database/queries';
import { formatDate } from '../utils/helpers';
import { habitOccursOn } from '../utils/habitSchedule';
import type { Habit, HabitLog, Task } from '../types';

export interface WeeklyCarryover {
  week_start: string;
  task_id: string;
  title: string;
  original_date: string;
  next_date: string;
}

export interface WeeklyGoalFocus {
  week_start: string;
  goal_id: number;
}

export const getReviewWeek = (date: Date, offset = 0) => {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + offset * 7);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(day.getDate() + index);
    return day;
  });
  const nextMonday = new Date(monday);
  nextMonday.setDate(nextMonday.getDate() + 7);
  const nextThursday = new Date(nextMonday);
  nextThursday.setDate(nextThursday.getDate() + 3);
  return {
    days,
    start: formatDate(monday),
    end: formatDate(days[6]),
    nextStart: formatDate(nextMonday),
    nextGoalYear: nextThursday.getFullYear(),
  };
};

export const summarizeReview = (days: readonly Date[], tasks: readonly Task[], habits: readonly Habit[],
  logs: readonly HabitLog[], carryovers: readonly WeeklyCarryover[]) => {
  const plannedTasks = tasks.filter(task => task.status !== 'cancelled');
  const visibleIds = new Set(plannedTasks.map(task => task.id));
  const countedCarryovers = carryovers.filter(item => !visibleIds.has(item.task_id));
  const completions = new Set(logs.filter(log => log.status === 'done').map(log => `${log.date}:${log.habit_id}`));
  return days.map(day => {
    const date = formatDate(day);
    const dayTasks = plannedTasks.filter(task => task.due_date.slice(0, 10) === date);
    const dayHabits = habits.filter(habit => habitOccursOn(habit, date));
    return {
      date, day,
      tasksPlanned: dayTasks.length + countedCarryovers.filter(item => item.original_date === date).length,
      tasksCompleted: dayTasks.filter(task => task.status === 'completed').length,
      habitsPlanned: dayHabits.length,
      habitsCompleted: dayHabits.filter(habit => completions.has(`${date}:${habit.id}`)).length,
    };
  });
};

export const getWeeklyCarryovers = (weekStart: string) => getDb().getAllSync<WeeklyCarryover>(
  'SELECT * FROM weekly_task_carryovers WHERE week_start = ? ORDER BY original_date, title', [weekStart]
);

export const getWeeklyGoalFocus = (weekStart: string) => getDb().getAllSync<WeeklyGoalFocus>(
  'SELECT goal_id, week_start FROM weekly_goal_focus WHERE week_start = ?', [weekStart]
);

export const setWeeklyGoalFocus = (weekStart: string, goalId: number, selected: boolean): void => {
  const db = getDb();
  if (selected) {
    db.runSync('INSERT OR IGNORE INTO weekly_goal_focus (week_start, goal_id) SELECT ?, id FROM yearly_goals WHERE id = ?',
      [weekStart, goalId]);
  } else {
    db.runSync('DELETE FROM weekly_goal_focus WHERE week_start = ? AND goal_id = ?', [weekStart, goalId]);
  }
};

export const carryTaskToNextWeek = (taskId: string, now = new Date()): Task | null => {
  const correctedWeek = getReviewWeek(now);
  const db = getDb();
  let moved: Task | null = null;
  db.withTransactionSync(() => {
    const task = getTaskById(taskId);
    if (!task || task.status !== 'pending') return;
    const date = task.due_date.slice(0, 10);
    if (date < correctedWeek.start || date > correctedWeek.end) return;
    db.runSync(`INSERT OR IGNORE INTO weekly_task_carryovers (week_start, task_id, title, original_date, next_date)
      VALUES (?, ?, ?, ?, ?)`, [correctedWeek.start, task.id, task.title, date, correctedWeek.nextStart]);
    updateTask(task.id, { due_date: correctedWeek.nextStart });
    moved = { ...task, due_date: correctedWeek.nextStart };
  });
  return moved;
};

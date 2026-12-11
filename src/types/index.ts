// Types pour l'application
export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  created_at: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  due_date: string;
  due_time?: string;
  duration?: number; // en minutes
  priority: number;
  status: 'pending' | 'completed' | 'cancelled';
  category_id: string;
  repeat?: 'none' | 'daily' | 'weekly' | 'monthly' | 'fifteenDays' | 'threeMonths';
  repeat_days?: string[]; // ['Mon', 'Tue', 'Wed']
  reminder_enabled?: boolean;
  reminder_time?: string;
  reminder_day_offset?: number;
  series_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Habit {
  id: string;
  title: string;
  description?: string;
  emoji: string;
  frequency_type: 'daily' | 'weekly' | 'monthly';
  frequency_value?: number;
  repeat_days?: string[]; // ['Mon', 'Tue', 'Wed']
  reminders?: string[]; // ['13:00', '21:00']
  duration?: number; // en minutes
  color: string;
  start_date: string;
  category_id?: string;
  created_at: string;
}

export interface HabitLog {
  id: string;
  habit_id: string;
  date: string;
  status: 'done' | 'skipped';
  created_at: string;
}

export interface UserProfile {
  id: string;
  name: string;
  level: number;
  xp: number;
  created_at: string;
}

export interface Stats {
  tasks_done: number;
  habits_done: number;
  focus_sessions: number;
  top_streak: number;
  weekly_tasks: number[];
}

export interface Meal {
  id: string;
  meal_template_id?: string | null;
  day_of_week: number; // 0 = lundi, 6 = dimanche
  meal_type: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  title: string;
  description?: string;
  week_start_date: string; // Format: YYYY-MM-DD (lundi de la semaine)
  is_recurring: number; // 0 ou 1 (SQLite boolean)
  created_at: string;
}

export interface Note {
  id: string;
  title: string;
  content: string;
  tag: string;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface GoalMilestone {
  id: number;
  goal_id: number;
  title: string;
  created_at: string;
  completed_at: string | null;
}

export interface GoalProgressEntry {
  id: number;
  goal_id: number;
  current_value: string | null;
  unit: string | null;
  progress: number;
  is_completed: number;
  recorded_at: string;
}

export interface YearlyGoal {
  id: number;
  category: string;
  title: string;
  description?: string;
  target_value?: string;
  current_value?: string;
  unit?: string;
  icon?: string;
  color?: string;
  is_completed: number;
  progress: number;
  year: number;
  created_at: string;
  updated_at: string;
}

export type GoalCategory = 
  | 'Voyage'
  | 'Finance'
  | 'Spiritualité'
  | 'Santé'
  | 'Développement'
  | 'Carrière'
  | 'Relations'
  | 'Loisirs'
  | 'Habitudes'
  | 'Impact';

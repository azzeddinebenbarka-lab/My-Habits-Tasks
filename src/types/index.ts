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
  repeat?: 'none' | 'daily' | 'weekly' | 'monthly';
  repeat_days?: string[]; // ['Mon', 'Tue', 'Wed']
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

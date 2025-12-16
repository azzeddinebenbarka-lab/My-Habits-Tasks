import { db } from './database';
import { Category, Task, Habit, HabitLog, UserProfile } from '../types';

// ============ CATEGORIES ============
export const getAllCategories = (): Category[] => {
  try {
    return db.getAllSync('SELECT * FROM categories ORDER BY name') as Category[];
  } catch (error) {
    console.error('Error getting categories:', error);
    return [];
  }
};

export const getCategoryById = (id: string): Category | null => {
  try {
    return db.getFirstSync('SELECT * FROM categories WHERE id = ?', [id]) as Category | null;
  } catch (error) {
    console.error('Error getting category:', error);
    return null;
  }
};

export const createCategory = (category: Omit<Category, 'created_at'>): void => {
  db.runSync(
    'INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)',
    [category.id, category.name, category.color, category.icon, new Date().toISOString()]
  );
};

// ============ TASKS ============
export const getAllTasks = (): Task[] => {
  try {
    const tasks = db.getAllSync('SELECT * FROM tasks ORDER BY due_date, due_time') as any[];
    return tasks.map(task => ({
      ...task,
      repeat_days: task.repeat_days ? JSON.parse(task.repeat_days) : undefined,
    } as Task));
  } catch (error) {
    console.error('Error getting tasks:', error);
    return [];
  }
};

export const getTasksByDate = (date: string): Task[] => {
  try {
    const tasks = db.getAllSync('SELECT * FROM tasks WHERE due_date = ? ORDER BY due_time', [date]) as any[];
    return tasks.map(task => ({
      ...task,
      repeat_days: task.repeat_days ? JSON.parse(task.repeat_days) : undefined,
    } as Task));
  } catch (error) {
    console.error('Error getting tasks by date:', error);
    return [];
  }
};

export const getTaskById = (id: string): Task | null => {
  try {
    const task = db.getFirstSync('SELECT * FROM tasks WHERE id = ?', [id]) as any;
    if (!task) return null;
    return {
      ...task,
      repeat_days: task.repeat_days ? JSON.parse(task.repeat_days) : undefined,
    } as Task;
  } catch (error) {
    console.error('Error getting task:', error);
    return null;
  }
};

export const createTask = (task: Omit<Task, 'created_at' | 'updated_at'>): void => {
  const now = new Date().toISOString();
  db.runSync(
    `INSERT INTO tasks (id, title, description, due_date, due_time, duration, priority, status, category_id, repeat, repeat_days, reminder_enabled, reminder_time, created_at, updated_at) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      task.id,
      task.title,
      task.description || null,
      task.due_date,
      task.due_time || null,
      task.duration || null,
      task.priority,
      task.status,
      task.category_id,
      task.repeat || 'none',
      task.repeat_days ? JSON.stringify(task.repeat_days) : null,
      (task as any).reminder_enabled || 0,
      (task as any).reminder_time || null,
      now,
      now,
    ]
  );
};

export const updateTask = (id: string, updates: Partial<Task>): void => {
  const task = getTaskById(id);
  if (!task) return;

  const updatedTask = { ...task, ...updates, updated_at: new Date().toISOString() };
  db.runSync(
    `UPDATE tasks SET title = ?, description = ?, due_date = ?, due_time = ?, duration = ?, priority = ?, status = ?, category_id = ?, repeat = ?, repeat_days = ?, updated_at = ?
     WHERE id = ?`,
    [
      updatedTask.title,
      updatedTask.description || null,
      updatedTask.due_date,
      updatedTask.due_time || null,
      updatedTask.duration || null,
      updatedTask.priority,
      updatedTask.status,
      updatedTask.category_id,
      updatedTask.repeat || 'none',
      updatedTask.repeat_days ? JSON.stringify(updatedTask.repeat_days) : null,
      updatedTask.updated_at,
      id,
    ]
  );
};

export const deleteTask = (id: string): void => {
  db.runSync('DELETE FROM tasks WHERE id = ?', [id]);
};

export const toggleTaskStatus = (id: string): void => {
  const task = getTaskById(id);
  if (!task) return;
  const newStatus = task.status === 'completed' ? 'pending' : 'completed';
  db.runSync('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [
    newStatus,
    new Date().toISOString(),
    id,
  ]);
};

// ============ HABITS ============
export const getAllHabits = (): Habit[] => {
  try {
    const habits = db.getAllSync('SELECT * FROM habits ORDER BY created_at') as any[];
    return habits.map(habit => ({
      ...habit,
      repeat_days: habit.repeat_days ? JSON.parse(habit.repeat_days) : undefined,
      reminders: habit.reminders ? JSON.parse(habit.reminders) : undefined,
    } as Habit));
  } catch (error) {
    console.error('Error getting habits:', error);
    return [];
  }
};

export const getHabitById = (id: string): Habit | null => {
  try {
    const habit = db.getFirstSync('SELECT * FROM habits WHERE id = ?', [id]) as any;
    if (!habit) return null;
    return {
      ...habit,
      repeat_days: habit.repeat_days ? JSON.parse(habit.repeat_days) : undefined,
      reminders: habit.reminders ? JSON.parse(habit.reminders) : undefined,
    } as Habit;
  } catch (error) {
    console.error('Error getting habit:', error);
    return null;
  }
};

export const createHabit = (habit: Omit<Habit, 'created_at'>): void => {
  db.runSync(
    `INSERT INTO habits (id, title, description, emoji, frequency_type, frequency_value, repeat_days, reminders, color, start_date, category_id, created_at) 
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      habit.id,
      habit.title,
      habit.description || null,
      habit.emoji,
      habit.frequency_type,
      habit.frequency_value || null,
      habit.repeat_days ? JSON.stringify(habit.repeat_days) : null,
      habit.reminders ? JSON.stringify(habit.reminders) : null,
      habit.color,
      habit.start_date,
      habit.category_id || null,
      new Date().toISOString(),
    ]
  );
};

export const updateHabit = (id: string, updates: Partial<Habit>): void => {
  const habit = getHabitById(id);
  if (!habit) return;

  const updatedHabit = { ...habit, ...updates };
  db.runSync(
    `UPDATE habits SET title = ?, description = ?, emoji = ?, frequency_type = ?, frequency_value = ?, repeat_days = ?, reminders = ?, color = ?, start_date = ?, category_id = ?
     WHERE id = ?`,
    [
      updatedHabit.title,
      updatedHabit.description || null,
      updatedHabit.emoji,
      updatedHabit.frequency_type,
      updatedHabit.frequency_value || null,
      updatedHabit.repeat_days ? JSON.stringify(updatedHabit.repeat_days) : null,
      updatedHabit.reminders ? JSON.stringify(updatedHabit.reminders) : null,
      updatedHabit.color,
      updatedHabit.start_date,
      updatedHabit.category_id || null,
      id,
    ]
  );
};

export const deleteHabit = (id: string): void => {
  db.runSync('DELETE FROM habits WHERE id = ?', [id]);
  db.runSync('DELETE FROM habit_logs WHERE habit_id = ?', [id]);
};

// ============ HABIT LOGS ============
export const getHabitLogs = (habitId: string): HabitLog[] => {
  try {
    return db.getAllSync('SELECT * FROM habit_logs WHERE habit_id = ? ORDER BY date DESC', [habitId]) as HabitLog[];
  } catch (error) {
    console.error('Error getting habit logs:', error);
    return [];
  }
};

export const getHabitLogByDate = (habitId: string, date: string): HabitLog | null => {
  try {
    return db.getFirstSync('SELECT * FROM habit_logs WHERE habit_id = ? AND date = ?', [habitId, date]) as HabitLog | null;
  } catch (error) {
    console.error('Error getting habit log:', error);
    return null;
  }
};

export const createHabitLog = (log: Omit<HabitLog, 'created_at'>): void => {
  // Vérifier si un log existe déjà pour ce jour
  const existing = getHabitLogByDate(log.habit_id, log.date);
  if (existing) {
    // Mettre à jour
    db.runSync('UPDATE habit_logs SET status = ? WHERE id = ?', [log.status, existing.id]);
  } else {
    // Créer
    db.runSync(
      'INSERT INTO habit_logs (id, habit_id, date, status, created_at) VALUES (?, ?, ?, ?, ?)',
      [log.id, log.habit_id, log.date, log.status, new Date().toISOString()]
    );
  }
};

export const toggleHabitLog = (habitId: string, date: string): void => {
  const existing = getHabitLogByDate(habitId, date);
  if (existing) {
    const newStatus = existing.status === 'done' ? 'skipped' : 'done';
    db.runSync('UPDATE habit_logs SET status = ? WHERE id = ?', [newStatus, existing.id]);
  } else {
    createHabitLog({
      id: `log_${Date.now()}_${habitId}`,
      habit_id: habitId,
      date,
      status: 'done',
    });
  }
};

// ============ USER PROFILE ============
export const getUserProfile = (): UserProfile | null => {
  try {
    return db.getFirstSync('SELECT * FROM user_profile LIMIT 1') as UserProfile | null;
  } catch (error) {
    console.error('Error getting user profile:', error);
    return null;
  }
};

export const updateUserProfile = (updates: Partial<UserProfile>): void => {
  const user = getUserProfile();
  if (!user) return;

  const updatedUser = { ...user, ...updates };
  db.runSync(
    'UPDATE user_profile SET name = ?, level = ?, xp = ? WHERE id = ?',
    [updatedUser.name, updatedUser.level, updatedUser.xp, user.id]
  );
};

export const addXP = (amount: number): void => {
  const user = getUserProfile();
  if (!user) return;

  let newXP = user.xp + amount;
  let newLevel = user.level;

  // Système de level: 200 XP par level
  while (newXP >= 200) {
    newXP -= 200;
    newLevel++;
  }

  updateUserProfile({ xp: newXP, level: newLevel });
};

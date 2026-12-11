import { getDb } from './database';
import { habitOccursOn } from '../utils/habitSchedule';
import { Category, Task, Habit, HabitLog, Meal, UserProfile, GoalMilestone, GoalProgressEntry, YearlyGoal } from '../types';
import { generateId } from '../utils';

// ============ CATEGORIES ============
export const getAllCategories = (): Category[] => {
  try {
    const db = getDb();
    if (!db) {
      throw new Error('Database not initialized');
    }
    return db.getAllSync('SELECT * FROM categories ORDER BY name') as Category[];
  } catch (error) {
    console.error('Error getting categories:', error);
    return [];
  }
};

export const getCategoryById = (id: string): Category | null => {
  try {
    const db = getDb();
    return db.getFirstSync('SELECT * FROM categories WHERE id = ?', [id]) as Category | null;
  } catch (error) {
    console.error('Error getting category:', error);
    return null;
  }
};

export const createCategory = (category: Omit<Category, 'created_at'>): void => {
  const db = getDb();
  db.runSync(
    'INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)',
    [category.id, category.name, category.color, category.icon, new Date().toISOString()]
  );
};

export const updateCategory = (id: string, category: Partial<Omit<Category, 'id' | 'created_at'>>): void => {
  const db = getDb();
  const updates: string[] = [];
  const values: any[] = [];
  
  if (category.name !== undefined) {
    updates.push('name = ?');
    values.push(category.name);
  }
  if (category.color !== undefined) {
    updates.push('color = ?');
    values.push(category.color);
  }
  if (category.icon !== undefined) {
    updates.push('icon = ?');
    values.push(category.icon);
  }
  
  if (updates.length > 0) {
    values.push(id);
    db.runSync(
      `UPDATE categories SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
  }
};

export const deleteCategory = (id: string): void => {
  const db = getDb();
  // Set category_id to null for tasks using this category
  db.runSync('UPDATE tasks SET category_id = NULL WHERE category_id = ?', [id]);
  // Delete the category
  db.runSync('DELETE FROM categories WHERE id = ?', [id]);
};

// ============ TASKS ============
export const getAllTasks = ({ throwOnError = false } = {}): Task[] => {
  try {
    const db = getDb();
    const tasks = db.getAllSync('SELECT * FROM tasks ORDER BY due_date, due_time') as any[];
    return tasks.map(task => ({
      ...task,
      repeat_days: task.repeat_days ? JSON.parse(task.repeat_days) : undefined,
    } as Task));
  } catch (error) {
    if (throwOnError) throw error;
    console.error('Error getting tasks:', error);
    return [];
  }
};

export const getSavedTaskTitles = (): string[] => {
  return getDb().getAllSync<{ title: string }>(
    "SELECT DISTINCT TRIM(title) AS title FROM tasks WHERE TRIM(title) <> ''",
  ).map(row => row.title);
};

export const getTasksInDateRange = (start: string, end: string): Task[] => {
  try {
    const db = getDb();
    const tasks = db.getAllSync(
      'SELECT * FROM tasks WHERE due_date BETWEEN ? AND ? ORDER BY due_date, due_time', [start, end]
    ) as any[];
    return tasks.map(task => ({
      ...task,
      repeat_days: task.repeat_days ? JSON.parse(task.repeat_days) : undefined,
    } as Task));
  } catch (error) {
    console.error('Error getting tasks by date:', error);
    return [];
  }
};

export const getTasksByDate = (date: string): Task[] => getTasksInDateRange(date, date);

export const getTaskById = (id: string): Task | null => {
  try {
    const db = getDb();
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

export const createTask = (task: Omit<Task, 'created_at' | 'updated_at' | 'category_id'> & { category_id?: string }): void => {
  const db = getDb();
  const now = new Date().toISOString();
  db.runSync(
    `INSERT INTO tasks (id, title, description, due_date, due_time, duration, priority, status, category_id, repeat, repeat_days, reminder_enabled, reminder_time, reminder_day_offset, created_at, updated_at, series_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      task.id,
      task.title,
      task.description || null,
      task.due_date,
      task.due_time || null,
      task.duration || null,
      task.priority,
      task.status,
      task.category_id ?? null,
      task.repeat || 'none',
      task.repeat_days ? JSON.stringify(task.repeat_days) : null,
      task.reminder_enabled ? 1 : 0,
      task.reminder_time ?? null,
      task.reminder_day_offset ?? 0,
      now,
      now,
      task.series_id ?? null,
    ]
  );
};

export const updateTask = (id: string, updates: Partial<Task>): void => {
  const task = getTaskById(id);
  if (!task) return;

  const db = getDb();
  const updatedTask = { ...task, ...updates, updated_at: new Date().toISOString() };
  
  // Détecter changement de statut pour XP
  const wasCompleted = task.status === 'completed';
  const isNowCompleted = updatedTask.status === 'completed';
  
  db.runSync(
    `UPDATE tasks SET title = ?, description = ?, due_date = ?, due_time = ?, duration = ?, priority = ?, status = ?, category_id = ?, repeat = ?, repeat_days = ?,
      reminder_enabled = ?, reminder_time = ?, reminder_day_offset = ?, updated_at = ?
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
      updatedTask.reminder_enabled ? 1 : 0,
      updatedTask.reminder_time ?? null,
      updatedTask.reminder_day_offset ?? 0,
      updatedTask.updated_at,
      id,
    ]
  );
  
  // Ajouter/retirer XP selon le changement de statut
  if (!wasCompleted && isNowCompleted) {
    addXP(10); // +10 XP pour compléter une tâche
  } else if (wasCompleted && !isNowCompleted) {
    addXP(-10); // Retirer XP si on annule
  }
};

export const deleteTask = (id: string): void => {
  const db = getDb();
  db.runSync('DELETE FROM tasks WHERE id = ?', [id]);
};

export const getTaskScope = (task: Task, wholeSeries: boolean): Task[] => {
  if (!wholeSeries || !task.series_id) return [task];
  const ids = getDb().getAllSync<{ id: string }>('SELECT id FROM tasks WHERE series_id = ?', [task.series_id]);
  return ids.flatMap(({ id }) => {
    const occurrence = getTaskById(id);
    return occurrence ? [occurrence] : [];
  });
};

export const toggleTaskStatus = (id: string): void => {
  const task = getTaskById(id);
  if (!task) return;
  const db = getDb();
  const newStatus = task.status === 'completed' ? 'pending' : 'completed';
  db.runSync('UPDATE tasks SET status = ?, updated_at = ? WHERE id = ?', [
    newStatus,
    new Date().toISOString(),
    id,
  ]);
  
  // Ajouter/retirer XP selon le nouveau statut
  if (newStatus === 'completed') {
    addXP(10); // +10 XP pour compléter une tâche
  } else {
    addXP(-10); // Retirer XP si on annule
  }
};

// ============ HABITS ============
export const getAllHabits = ({ throwOnError = false } = {}): Habit[] => {
  try {
    const db = getDb();
    const habits = db.getAllSync('SELECT * FROM habits ORDER BY sort_order, created_at') as any[];
    return habits.map(habit => ({
      ...habit,
      repeat_days: habit.repeat_days ? JSON.parse(habit.repeat_days) : undefined,
      reminders: habit.reminders ? JSON.parse(habit.reminders) : undefined,
    } as Habit));
  } catch (error) {
    if (throwOnError) throw error;
    console.error('Error getting habits:', error);
    return [];
  }
};

export const getHabitById = (id: string): Habit | null => {
  try {
    const db = getDb();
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
  const db = getDb();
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

  const db = getDb();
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
  const db = getDb();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM habit_logs WHERE habit_id = ?', [id]);
    db.runSync('DELETE FROM habits WHERE id = ?', [id]);
  });
};

export const updateHabitsOrder = (habits: { id: string; sort_order: number }[]): void => {
  try {
    const db = getDb();
    habits.forEach(habit => {
      db.runSync('UPDATE habits SET sort_order = ? WHERE id = ?', [habit.sort_order, habit.id]);
    });
  } catch (error) {
    console.error('Error updating habits order:', error);
    throw error;
  }
};

// ============ HABIT LOGS ============
export const getHabitLogs = (habitId: string): HabitLog[] => {
  try {
    const db = getDb();
    return db.getAllSync('SELECT * FROM habit_logs WHERE habit_id = ? ORDER BY date DESC', [habitId]) as HabitLog[];
  } catch (error) {
    console.error('Error getting habit logs:', error);
    return [];
  }
};

export const getAllHabitLogs = (): HabitLog[] => {
  try {
    return getDb().getAllSync<HabitLog>('SELECT * FROM habit_logs');
  } catch (error) {
    console.error('Error getting all habit logs:', error);
    return [];
  }
};

export const getHabitLogByDate = (habitId: string, date: string): HabitLog | null => {
  try {
    const db = getDb();
    return db.getFirstSync('SELECT * FROM habit_logs WHERE habit_id = ? AND date = ?', [habitId, date]) as HabitLog | null;
  } catch (error) {
    console.error('Error getting habit log:', error);
    return null;
  }
};

// Nouvelle fonction pour récupérer tous les logs d'une date
export const getHabitLogsInDateRange = (start: string, end: string): HabitLog[] => {
  try {
    const db = getDb();
    return db.getAllSync<HabitLog>('SELECT * FROM habit_logs WHERE date BETWEEN ? AND ?', [start, end]);
  } catch (error) {
    console.error('Error getting habit logs by date:', error);
    return [];
  }
};

export const getAllHabitLogsByDate = (date: string): HabitLog[] => getHabitLogsInDateRange(date, date);

// Nouvelle fonction pour récupérer les habitudes actives à une date
export const getHabitsByDateActive = (date: string): Habit[] => {
  return getAllHabits().filter(habit => habitOccursOn(habit, date));
};

export const createHabitLog = (log: Omit<HabitLog, 'created_at'>): void => {
  const db = getDb();
  // Vérifier si un log existe déjà pour ce jour
  const existing = getHabitLogByDate(log.habit_id, log.date);
  if (existing) {
    // Mettre à jour
    const wasCompleted = existing.status === 'done';
    const isNowCompleted = log.status === 'done';
    db.runSync('UPDATE habit_logs SET status = ? WHERE id = ?', [log.status, existing.id]);
    
    // Ajouter/retirer XP selon le changement
    if (!wasCompleted && isNowCompleted) {
      addXP(15); // +15 XP pour compléter une habitude
    } else if (wasCompleted && !isNowCompleted) {
      addXP(-15); // Retirer XP si on annule
    }
  } else {
    // Créer
    db.runSync(
      'INSERT INTO habit_logs (id, habit_id, date, status, created_at) VALUES (?, ?, ?, ?, ?)',
      [log.id, log.habit_id, log.date, log.status, new Date().toISOString()]
    );
    
    // Ajouter XP si complété
    if (log.status === 'done') {
      addXP(15); // +15 XP pour compléter une habitude
    }
  }
};

export const toggleHabitLog = (habitId: string, date: string): void => {
  const db = getDb();
  const existing = getHabitLogByDate(habitId, date);
  if (existing) {
    const newStatus = existing.status === 'done' ? 'skipped' : 'done';
    db.runSync('UPDATE habit_logs SET status = ? WHERE id = ?', [newStatus, existing.id]);
    
    // Ajouter/retirer XP selon le nouveau statut
    if (newStatus === 'done') {
      addXP(15); // +15 XP pour compléter une habitude
    } else {
      addXP(-15); // Retirer XP si on passe à skipped
    }
  } else {
    createHabitLog({
      id: `log_${Date.now()}_${habitId}`,
      habit_id: habitId,
      date,
      status: 'done',
    });
    // XP ajouté dans createHabitLog
  }
};

// ============ USER PROFILE ============
export const getUserProfile = (): UserProfile | null => {
  try {
    const db = getDb();
    return db.getFirstSync('SELECT * FROM user_profile LIMIT 1') as UserProfile | null;
  } catch (error) {
    console.error('Error getting user profile:', error);
    return null;
  }
};

export const updateUserProfile = (updates: Partial<UserProfile>): void => {
  const user = getUserProfile();
  if (!user) return;

  const db = getDb();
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

// ============ MEALS ============
export const getMealsInWeekRange = (start: string, end: string): Meal[] => {
  try {
    return getDb().getAllSync<Meal>(
      'SELECT * FROM meals WHERE week_start_date BETWEEN ? AND ? ORDER BY week_start_date, day_of_week, meal_type',
      [start, end]
    );
  } catch (error) {
    console.error('Error getting meals by week range:', error);
    return [];
  }
};

export const getMealsByWeek = (weekStartDate: string) => {
  try {
    const db = getDb();
    return db.getAllSync(
      'SELECT * FROM meals WHERE week_start_date = ? ORDER BY day_of_week, meal_type',
      [weekStartDate]
    ) as any[];
  } catch (error) {
    console.error('Error getting meals:', error);
    return [];
  }
};

export const createMeal = (meal: Omit<any, 'created_at'>) => {
  const db = getDb();
  db.runSync(
    'INSERT INTO meals (id, day_of_week, meal_type, title, description, week_start_date, is_recurring, meal_template_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [meal.id, meal.day_of_week, meal.meal_type, meal.title, meal.description || '', meal.week_start_date, meal.is_recurring || 0, meal.meal_template_id ?? null, new Date().toISOString()]
  );
};

export const updateMeal = (id: string, meal: Partial<any>) => {
  const db = getDb();
  const updates: string[] = [];
  const values: any[] = [];
  
  if (meal.title !== undefined) {
    updates.push('title = ?');
    values.push(meal.title);
  }
  if (meal.description !== undefined) {
    updates.push('description = ?');
    values.push(meal.description);
  }
  if (meal.meal_type !== undefined) {
    updates.push('meal_type = ?');
    values.push(meal.meal_type);
  }
  if (meal.is_recurring !== undefined) {
    updates.push('is_recurring = ?');
    values.push(meal.is_recurring);
  }
  
  if (updates.length > 0) {
    values.push(id);
    db.runSync(`UPDATE meals SET ${updates.join(', ')} WHERE id = ?`, values);
  }
};

export const deleteMeal = (id: string) => {
  const db = getDb();
  db.runSync('DELETE FROM meals WHERE id = ?', [id]);
};

export const deleteMealsByDay = (weekStartDate: string, dayOfWeek: number) => {
  const db = getDb();
  db.runSync('DELETE FROM meals WHERE week_start_date = ? AND day_of_week = ?', [weekStartDate, dayOfWeek]);
};

export const getRecurringMeals = () => {
  try {
    const db = getDb();
    return db.getAllSync('SELECT * FROM meals WHERE is_recurring = 1') as any[];
  } catch (error) {
    console.error('Error getting recurring meals:', error);
    return [];
  }
};

export const copyRecurringMealsToWeek = (weekStartDate: string) => {
  const recurringMeals = getRecurringMeals();
  const existingMeals = getMealsByWeek(weekStartDate);
  
  recurringMeals.forEach(meal => {
    // Vérifier si un repas existe déjà pour ce jour/type
    const exists = existingMeals.some(
      m => m.day_of_week === meal.day_of_week && m.meal_type === meal.meal_type
    );
    
    if (!exists) {
      const db = getDb();
      db.runSync(
        'INSERT INTO meals (id, day_of_week, meal_type, title, description, week_start_date, is_recurring, meal_template_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [generateId('meal_'), meal.day_of_week, meal.meal_type, meal.title, meal.description || '', weekStartDate, 1, meal.meal_template_id ?? null, new Date().toISOString()]
      );
    }
  });
};

export const copyWeekMeals = (fromWeekStartDate: string, toWeekStartDate: string) => {
  console.log('copyWeekMeals called - from:', fromWeekStartDate, 'to:', toWeekStartDate);
  const sourceMeals = getMealsByWeek(fromWeekStartDate);
  const existingMeals = getMealsByWeek(toWeekStartDate);
  
  console.log('Source meals found:', sourceMeals.length);
  console.log('Existing meals in destination:', existingMeals.length);
  
  let copiedCount = 0;
  sourceMeals.forEach(meal => {
    // Vérifier si un repas existe déjà pour ce jour/type dans la semaine de destination
    const exists = existingMeals.some(
      m => m.day_of_week === meal.day_of_week && m.meal_type === meal.meal_type
    );
    
    if (!exists) {
      const db = getDb();
      db.runSync(
        'INSERT INTO meals (id, day_of_week, meal_type, title, description, week_start_date, is_recurring, meal_template_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [generateId('meal_'), meal.day_of_week, meal.meal_type, meal.title, meal.description || '', toWeekStartDate, meal.is_recurring, meal.meal_template_id ?? null, new Date().toISOString()]
      );
      copiedCount++;
    }
  });
  
  console.log('Meals copied:', copiedCount);
};

// ============ NOTES ============
export const getAllNotes = () => {
  try {
    const db = getDb();
    return db.getAllSync('SELECT * FROM notes ORDER BY updated_at DESC') as any[];
  } catch (error) {
    console.error('Error getting notes:', error);
    return [];
  }
};

export const createNote = (note: any) => {
  const db = getDb();
  db.runSync(
    'INSERT INTO notes (id, title, content, tag, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [note.id, note.title, note.content, note.tag, note.color, note.created_at, note.updated_at]
  );
};

export const updateNote = (id: string, note: any) => {
  const db = getDb();
  db.runSync(
    'UPDATE notes SET title = ?, content = ?, tag = ?, color = ?, updated_at = ? WHERE id = ?',
    [note.title, note.content, note.tag, note.color, note.updated_at, id]
  );
};

export const deleteNote = (id: string) => {
  const db = getDb();
  db.runSync('DELETE FROM notes WHERE id = ?', [id]);
};

// ============ MEAL TEMPLATES ============
export const getAllMealTemplates = () => {
  try {
    const db = getDb();
    return db.getAllSync('SELECT * FROM meal_templates ORDER BY meal_type, name') as any[];
  } catch (error) {
    console.error('Error getting meal templates:', error);
    return [];
  }
};

export const getMealTemplatesByType = (mealType: string) => {
  try {
    const db = getDb();
    return db.getAllSync(
      'SELECT * FROM meal_templates WHERE meal_type = ? ORDER BY name',
      [mealType]
    ) as any[];
  } catch (error) {
    console.error('Error getting meal templates by type:', error);
    return [];
  }
};

export const createMealTemplate = (template: Omit<any, 'created_at'>) => {
  const db = getDb();
  db.runSync(
    'INSERT INTO meal_templates (id, name, meal_type, description, image, calories, prepTime, isFavorite, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      template.id, 
      template.name, 
      template.meal_type, 
      template.description || '', 
      template.image || null,
      template.calories || null,
      template.prepTime || null,
      template.isFavorite || 0,
      new Date().toISOString()
    ]
  );
};

export const updateMealTemplate = (id: string, template: Partial<any>) => {
  const db = getDb();
  const updates: string[] = [];
  const values: any[] = [];
  
  if (template.name !== undefined) {
    updates.push('name = ?');
    values.push(template.name);
  }
  if (template.description !== undefined) {
    updates.push('description = ?');
    values.push(template.description);
  }
  if (template.meal_type !== undefined) {
    updates.push('meal_type = ?');
    values.push(template.meal_type);
  }
  if (template.image !== undefined) {
    updates.push('image = ?');
    values.push(template.image);
  }
  if (template.calories !== undefined) {
    updates.push('calories = ?');
    values.push(template.calories);
  }
  if (template.prepTime !== undefined) {
    updates.push('prepTime = ?');
    values.push(template.prepTime);
  }
  if (template.isFavorite !== undefined) {
    updates.push('isFavorite = ?');
    values.push(template.isFavorite ? 1 : 0);
  }
  
  if (updates.length > 0) {
    values.push(id);
    db.runSync(`UPDATE meal_templates SET ${updates.join(', ')} WHERE id = ?`, values);
  }
};

export const deleteMealTemplate = (id: string) => {
  const db = getDb();
  db.withTransactionSync(() => {
    db.runSync('UPDATE meals SET meal_template_id = NULL WHERE meal_template_id = ?', [id]);
    db.runSync('DELETE FROM meal_templates WHERE id = ?', [id]);
  });
};
// ===== INGREDIENTS QUERIES (Phase 3) =====

export const getIngredientsByMealTemplate = (mealTemplateId: string) => {
  const db = getDb();
  return db.getAllSync('SELECT * FROM ingredients WHERE meal_template_id = ?', [mealTemplateId]);
};

export const createIngredient = (ingredient: any) => {
  const db = getDb();
  db.runSync(
    'INSERT INTO ingredients (id, meal_template_id, name, quantity, unit) VALUES (?, ?, ?, ?, ?)',
    [ingredient.id, ingredient.meal_template_id, ingredient.name, ingredient.quantity || '', ingredient.unit || '']
  );
};

export const updateIngredient = (id: string, updates: any) => {
  const db = getDb();
  db.runSync(
    'UPDATE ingredients SET name = ?, quantity = ?, unit = ? WHERE id = ?',
    [updates.name, updates.quantity || '', updates.unit || '', id]
  );
};

export const deleteIngredient = (id: string) => {
  const db = getDb();
  db.runSync('DELETE FROM ingredients WHERE id = ?', [id]);
};

interface WeeklyIngredient {
  name: string;
  quantity: string;
  unit: string;
  count: number;
}

export const getShoppingListFromWeeklyMeals = (weekStartDate: string): WeeklyIngredient[] => {
  const rows = getDb().getAllSync<{ name: string; quantity: string | null; unit: string | null }>(`
    SELECT i.name, i.quantity, i.unit
    FROM meals m
    JOIN ingredients i ON m.meal_template_id = i.meal_template_id
    WHERE m.week_start_date = ?
    ORDER BY i.name, i.unit, i.id
  `, [weekStartDate]);

  const grouped = new Map<string, WeeklyIngredient & { total: number }>();
  for (const row of rows) {
    const unit = row.unit?.trim() ?? '';
    const quantity = row.quantity?.trim() ?? '';
    const numeric = /^\d+(?:[.,]\d+)?$/.test(quantity) ? Number(quantity.replace(',', '.')) : NaN;
    const canSum = Number.isFinite(numeric);
    const key = JSON.stringify([row.name.trim().toLowerCase(), unit.toLowerCase(), canSum ? null : quantity]);
    const item = grouped.get(key) ?? { name: row.name.trim(), unit, quantity, count: 0, total: 0 };
    item.count++;
    if (canSum) item.total += numeric;
    if (canSum && item.count > 1) item.quantity = String(Number(item.total.toPrecision(12)));
    grouped.set(key, item);
  }

  return [...grouped.values()].map(({ name, quantity, unit, count }) => ({ name, quantity, unit, count }));
};

// ===== MEAL PHOTOS QUERIES (Phase 3) =====

export const getPhotosByMealTemplate = (mealTemplateId: string) => {
  const db = getDb();
  return db.getAllSync('SELECT * FROM meal_photos WHERE meal_template_id = ? ORDER BY created_at DESC', [mealTemplateId]);
};

export const createMealPhoto = (photo: any) => {
  const db = getDb();
  db.runSync(
    'INSERT INTO meal_photos (id, meal_template_id, photo_uri, created_at) VALUES (?, ?, ?, ?)',
    [photo.id, photo.meal_template_id, photo.photo_uri, photo.created_at]
  );
};

export const deleteMealPhoto = (id: string) => {
  const db = getDb();
  db.runSync('DELETE FROM meal_photos WHERE id = ?', [id]);
};

// ===== TAGS QUERIES (Phase 3) =====

export const getAllTags = () => {
  const db = getDb();
  return db.getAllSync('SELECT * FROM tags ORDER BY name');
};

export const getTagsByMealTemplate = (mealTemplateId: string) => {
  const db = getDb();
  const query = `
    SELECT t.*
    FROM tags t
    JOIN meal_template_tags mtt ON t.id = mtt.tag_id
    WHERE mtt.meal_template_id = ?
  `;
  return db.getAllSync(query, [mealTemplateId]);
};

export const addTagToMealTemplate = (mealTemplateId: string, tagId: string) => {
  const db = getDb();
  try {
    db.runSync(
      'INSERT INTO meal_template_tags (meal_template_id, tag_id) VALUES (?, ?)',
      [mealTemplateId, tagId]
    );
  } catch (e) {
    // Tag already added
  }
};

export const removeTagFromMealTemplate = (mealTemplateId: string, tagId: string) => {
  const db = getDb();
  db.runSync(
    'DELETE FROM meal_template_tags WHERE meal_template_id = ? AND tag_id = ?',
    [mealTemplateId, tagId]
  );
};

export const getMealTemplatesByTag = (tagId: string) => {
  const db = getDb();
  const query = `
    SELECT mt.*
    FROM meal_templates mt
    JOIN meal_template_tags mtt ON mt.id = mtt.meal_template_id
    WHERE mtt.tag_id = ?
  `;
  return db.getAllSync(query, [tagId]);
};

// ===== MEAL HISTORY QUERIES (Phase 3 - Intelligence) =====

export const addMealToHistory = (mealTemplateId: string, mealType: string) => {
  const db = getDb();
  const id = `history_${Date.now()}`;
  db.runSync(
    'INSERT INTO meal_history (id, meal_template_id, selected_at, meal_type) VALUES (?, ?, ?, ?)',
    [id, mealTemplateId, new Date().toISOString(), mealType]
  );
};

export const getMostPopularMeals = (mealType?: string, limit: number = 5) => {
  const db = getDb();
  let query = `
    SELECT mt.*, COUNT(mh.id) as usage_count
    FROM meal_templates mt
    JOIN meal_history mh ON mt.id = mh.meal_template_id
  `;
  
  if (mealType) {
    query += ` WHERE mh.meal_type = ?`;
  }
  
  query += ` GROUP BY mt.id ORDER BY usage_count DESC LIMIT ?`;
  
  return mealType 
    ? db.getAllSync(query, [mealType, limit])
    : db.getAllSync(query, [limit]);
};

export const getSuggestedMeals = (mealType: string, excludeRecentDays: number = 7) => {
  const db = getDb();
  const recentDate = new Date();
  recentDate.setDate(recentDate.getDate() - excludeRecentDays);
  
  const query = `
    SELECT mt.*, COUNT(mh.id) as usage_count
    FROM meal_templates mt
    LEFT JOIN meal_history mh ON mt.id = mh.meal_template_id
    WHERE mt.meal_type = ?
    AND (mh.selected_at IS NULL OR mh.selected_at < ?)
    GROUP BY mt.id
    ORDER BY usage_count DESC, mt.isFavorite DESC
    LIMIT 5
  `;
  
  return db.getAllSync(query, [mealType, recentDate.toISOString()]);
};

// ===== STATISTICS QUERIES (Phase 3) =====

export const getWeeklyNutritionStats = (weekStartDate: string) => {
  const db = getDb();
  const query = `
    SELECT 
      SUM(mt.calories) as total_calories,
      SUM(mt.prepTime) as total_prep_time,
      COUNT(*) as meal_count,
      AVG(mt.calories) as avg_calories
    FROM meals m
    JOIN meal_templates mt ON m.meal_template_id = mt.id
    WHERE m.week_start_date = ?
  `;
  return db.getFirstSync(query, [weekStartDate]);
};

export const getNutritionStatsByMealType = (weekStartDate: string) => {
  const db = getDb();
  const query = `
    SELECT 
      m.meal_type,
      SUM(mt.calories) as total_calories,
      COUNT(*) as meal_count
    FROM meals m
    JOIN meal_templates mt ON m.meal_template_id = mt.id
    WHERE m.week_start_date = ?
    GROUP BY m.meal_type
  `;
  return db.getAllSync(query, [weekStartDate]);
};

// ============ YEARLY GOALS ============

export const createYearlyGoal = (goal: {
  category: string;
  title: string;
  description?: string;
  target_value?: string;
  current_value?: string;
  unit?: string;
  icon?: string;
  color?: string;
  year: number;
}): number => {
  const db = getDb();
  const progress = calculateGoalProgress(goal.current_value ?? '0', goal.target_value ?? '') ?? 0;
  return db.runSync(
    `INSERT INTO yearly_goals (category, title, description, target_value, current_value, unit, icon, color, year, created_at, updated_at, progress, is_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      goal.category,
      goal.title,
      goal.description || null,
      goal.target_value || null,
      goal.current_value || '0',
      goal.unit || null,
      goal.icon || null,
      goal.color || null,
      goal.year,
      new Date().toISOString(),
      new Date().toISOString(),
      progress,
      Number(progress === 100),
    ]
  ).lastInsertRowId;
};

export const getYearlyGoals = (year: number): any[] => {
  try {
    const db = getDb();
    return db.getAllSync(
      'SELECT * FROM yearly_goals WHERE year = ? ORDER BY category, created_at DESC',
      [year]
    ) as any[];
  } catch (error) {
    console.error('Error getting yearly goals:', error);
    return [];
  }
};

export const getGoalsByCategory = (category: string, year: number): any[] => {
  try {
    const db = getDb();
    return db.getAllSync(
      'SELECT * FROM yearly_goals WHERE category = ? AND year = ? ORDER BY created_at DESC',
      [category, year]
    ) as any[];
  } catch (error) {
    console.error('Error getting goals by category:', error);
    return [];
  }
};

export const updateYearlyGoal = (id: number, updates: {
  category?: string;
  title?: string;
  description?: string;
  target_value?: string;
  current_value?: string;
  unit?: string;
  icon?: string;
  color?: string;
  progress?: number;
  is_completed?: number;
}): void => {
  const db = getDb();
  const fields: string[] = [];
  const values: any[] = [];

  if (updates.category !== undefined) {
    fields.push('category = ?');
    values.push(updates.category);
  }
  if (updates.title !== undefined) {
    fields.push('title = ?');
    values.push(updates.title);
  }
  if (updates.description !== undefined) {
    fields.push('description = ?');
    values.push(updates.description);
  }
  if (updates.target_value !== undefined) {
    fields.push('target_value = ?');
    values.push(updates.target_value);
  }
  if (updates.current_value !== undefined) {
    fields.push('current_value = ?');
    values.push(updates.current_value);
  }
  if (updates.unit !== undefined) {
    fields.push('unit = ?');
    values.push(updates.unit);
  }
  if (updates.icon !== undefined) {
    fields.push('icon = ?');
    values.push(updates.icon);
  }
  if (updates.color !== undefined) {
    fields.push('color = ?');
    values.push(updates.color);
  }
  if (updates.progress !== undefined) {
    fields.push('progress = ?');
    values.push(updates.progress);
  }
  if (updates.is_completed !== undefined) {
    fields.push('is_completed = ?');
    values.push(updates.is_completed);
  }

  fields.push('updated_at = ?');
  values.push(new Date().toISOString());

  values.push(id);

  db.runSync(
    `UPDATE yearly_goals SET ${fields.join(', ')} WHERE id = ?`,
    values
  );
};

export const deleteYearlyGoal = (id: number): void => {
  const db = getDb();
  db.runSync('DELETE FROM yearly_goals WHERE id = ?', [id]);
};

export const getGoalProgressHistory = (id: number): GoalProgressEntry[] =>
  getDb().getAllSync<GoalProgressEntry>(
    'SELECT * FROM goal_progress_history WHERE goal_id = ? ORDER BY recorded_at DESC, id DESC', [id]
  );

export const getGoalMilestones = (goalId: number): GoalMilestone[] =>
  getDb().getAllSync<GoalMilestone>('SELECT * FROM goal_milestones WHERE goal_id = ? ORDER BY id', [goalId]);

export const getGoalMilestoneCounts = (year: number) =>
  getDb().getAllSync<{ goal_id: number; total: number; completed: number }>(
    `SELECT m.goal_id, COUNT(*) AS total, COUNT(m.completed_at) AS completed
     FROM goal_milestones m JOIN yearly_goals g ON g.id = m.goal_id
     WHERE g.year = ? GROUP BY m.goal_id`, [year]
  );

export const addGoalMilestone = (goalId: number, title: string): void => {
  const result = getDb().runSync(
    'INSERT INTO goal_milestones (goal_id, title, created_at) SELECT id, ?, ? FROM yearly_goals WHERE id = ?',
    [title.trim(), new Date().toISOString(), goalId]
  );
  if (!result.changes) throw new Error('Goal not found');
};

export const renameGoalMilestone = (goalId: number, id: number, title: string): void => {
  getDb().runSync('UPDATE goal_milestones SET title = ? WHERE goal_id = ? AND id = ?', [title.trim(), goalId, id]);
};

export const toggleGoalMilestone = (goalId: number, id: number): void => {
  getDb().runSync(
    'UPDATE goal_milestones SET completed_at = CASE WHEN completed_at IS NULL THEN ? ELSE NULL END WHERE goal_id = ? AND id = ?',
    [new Date().toISOString(), goalId, id]
  );
};

export const deleteGoalMilestone = (goalId: number, id: number): void => {
  getDb().runSync('DELETE FROM goal_milestones WHERE goal_id = ? AND id = ?', [goalId, id]);
};

export const copyYearlyGoal = (goal: YearlyGoal, year: number): void => {
  getDb().withTransactionSync(() => {
    const id = createYearlyGoal({ ...goal, year, current_value: '0' });
    for (const milestone of getGoalMilestones(goal.id)) addGoalMilestone(id, milestone.title);
  });
};

const parseGoalValue = (value: string) => {
  const plain = value.trim().replace(/\s/g, '').replace(',', '.');
  return /^\d+(?:\.\d+)?$/.test(plain) ? Number(plain) : NaN;
};

export const calculateGoalProgress = (currentValue: string, targetValue: string): number | null => {
  const current = parseGoalValue(currentValue);
  const target = parseGoalValue(targetValue);
  if (!Number.isFinite(current) || !Number.isFinite(target) || target <= 0) return null;
  return current >= target ? 100 : Math.min(99, Math.round((current / target) * 100));
};

export const updateGoalProgress = (id: number, currentValue: string): boolean => {
  const goal = getDb().getFirstSync<Pick<YearlyGoal, 'target_value'>>('SELECT target_value FROM yearly_goals WHERE id = ?', [id]);
  const progress = calculateGoalProgress(currentValue, goal?.target_value ?? '');
  if (progress === null) return false;
  updateYearlyGoal(id, { current_value: currentValue.trim(), progress, is_completed: progress === 100 ? 1 : 0 });
  return true;
};

export const toggleGoalCompletion = (id: number, isCompleted: boolean): void => {
  const goal = getDb().getFirstSync<YearlyGoal>('SELECT * FROM yearly_goals WHERE id = ?', [id]);
  if (!goal) return;
  const progress = calculateGoalProgress(goal.current_value ?? '', goal.target_value ?? '') ?? 0;
  updateYearlyGoal(id, { is_completed: isCompleted ? 1 : 0, progress: isCompleted ? 100 : progress });
};

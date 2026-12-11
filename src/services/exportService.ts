import { Paths, File, Directory } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as ShoppingDB from './shoppingDatabase';
import {
  getAllTasks,
  getAllHabits,
  getAllCategories as getTaskCategories,
  getHabitLogs,
  createTask,
  createHabit,
  createCategory as createTaskCategory,
} from '../database/queries';
import { getAllNotes, createNote, createMeal, getDb } from '../database';
import { generateId } from '../utils/helpers';
import type { GoalMilestone, GoalProgressEntry } from '../types';
import type { WeeklyCarryover, WeeklyGoalFocus } from './weeklyReview';

interface CompleteExportData {
  version: string;
  exportDate: string;
  // Shopping data
  shoppingLists: ShoppingDB.ShoppingList[];
  shoppingItems: ShoppingDB.ShoppingItem[];
  shoppingCategories: ShoppingDB.ShoppingCategory[];
  shoppingTemplates: ShoppingDB.ShoppingTemplate[];
  shoppingTemplateItems: ShoppingDB.TemplateItem[];
  // App data
  tasks?: any[];
  habits?: any[];
  habitLogs?: any[];
  categories?: any[];
  notes?: any[];
  meals?: any[];
  mealTemplates?: any[];
  mealIngredients?: any[];
  goals?: any[];
  goalProgressHistory?: GoalProgressEntry[];
  goalMilestones?: GoalMilestone[];
  weeklyGoalFocus?: WeeklyGoalFocus[];
  weeklyCarryovers?: WeeklyCarryover[];
}

const parseBackup = (fileContent: string): CompleteExportData => {
  const data = JSON.parse(fileContent);
  if (!['1.0', '2.0', '3.0'].includes(data?.version)
    || typeof data.exportDate !== 'string' || !Number.isFinite(Date.parse(data.exportDate))) {
    throw new Error('Unsupported full backup version');
  }

  if (data.version === '1.0') {
    data.shoppingLists = data.lists;
    data.shoppingItems = data.items;
    data.shoppingCategories = data.categories;
    data.shoppingTemplates = data.templates;
    data.shoppingTemplateItems = data.templateItems;
    Object.assign(data, { tasks: [], habits: [], habitLogs: [], categories: [], notes: [], meals: [], goals: [] });
  }

  const requiredFields = {
    shoppingLists: ['id', 'name', 'color'],
    shoppingItems: ['id', 'listId', 'text'],
    shoppingCategories: ['id', 'name', 'color', 'icon'],
    shoppingTemplates: ['id', 'name', 'color', 'icon'],
    shoppingTemplateItems: ['id', 'templateId', 'text'],
    tasks: ['id', 'title'],
    habits: ['id', 'title'],
    habitLogs: ['date'],
    categories: ['id', 'name', 'color'],
    notes: ['title'],
    meals: [],
    goals: ['title'],
  };

  for (const [collection, fields] of Object.entries(requiredFields)) {
    const rows = data[collection];
    if (!Array.isArray(rows) || rows.some(row =>
      !row || typeof row !== 'object' || Array.isArray(row)
      || fields.some(field => typeof row[field] !== 'string' || row[field].trim() === '')
    )) {
      throw new Error(`Invalid backup collection: ${collection}`);
    }
  }

  for (const collection of ['mealTemplates', 'mealIngredients']) {
    if (data[collection] === undefined) continue;
    if (!Array.isArray(data[collection]) || data[collection].some((row: any) =>
      !row || typeof row.id !== 'string' || typeof row.name !== 'string'
      || typeof row[collection === 'mealTemplates' ? 'meal_type' : 'meal_template_id'] !== 'string'
    )) throw new Error(`Invalid backup collection: ${collection}`);
  }

  const listIds = new Set(data.shoppingLists.map((list: ShoppingDB.ShoppingList) => list.id));
  const goalIds = new Set(data.goals.map((goal: { id: number }) => goal.id));
  if (data.goalProgressHistory !== undefined) {
    if (!Array.isArray(data.goalProgressHistory) || data.goalProgressHistory.some((entry: GoalProgressEntry) =>
      !entry || !goalIds.has(entry.goal_id) || !Number.isInteger(entry.progress) || entry.progress < 0 || entry.progress > 100
      || (entry.is_completed !== 0 && entry.is_completed !== 1) || !Number.isFinite(Date.parse(entry.recorded_at))
      || (entry.current_value != null && typeof entry.current_value !== 'string')
      || (entry.unit != null && typeof entry.unit !== 'string')
    )) throw new Error('Invalid goal progress history');
  }
  if (data.goalMilestones !== undefined && (
    !Array.isArray(data.goalMilestones) || data.goalMilestones.some((entry: GoalMilestone) =>
      !entry || !Number.isInteger(entry.goal_id) || !goalIds.has(entry.goal_id)
      || typeof entry.title !== 'string' || !entry.title.trim()
      || !Number.isFinite(Date.parse(entry.created_at))
      || (entry.completed_at !== null && !Number.isFinite(Date.parse(entry.completed_at)))
    )
  )) throw new Error('Invalid goal milestones');
  if (data.shoppingItems.some((item: ShoppingDB.ShoppingItem) => !listIds.has(item.listId))) {
    throw new Error('A backup shopping item references an unknown list');
  }

  const templateIds = new Set(data.shoppingTemplates.map((template: ShoppingDB.ShoppingTemplate) => template.id));
  if (data.shoppingTemplateItems.some((item: ShoppingDB.TemplateItem) => !templateIds.has(item.templateId))) {
    throw new Error('A backup template item references an unknown template');
  }

  const habitIds = new Set(data.habits.map((habit: { id: string }) => habit.id));
  if (data.habitLogs.some((log: { habit_id?: string; habitId?: string }) => !habitIds.has(log.habit_id ?? log.habitId))) {
    throw new Error('A backup log references an unknown habit');
  }

  const dateKey = /^\d{4}-\d{2}-\d{2}$/;
  if (data.weeklyGoalFocus !== undefined && (!Array.isArray(data.weeklyGoalFocus)
    || data.weeklyGoalFocus.some((row: WeeklyGoalFocus) => !row || !goalIds.has(row.goal_id)
      || typeof row.week_start !== 'string' || !dateKey.test(row.week_start)))) {
    throw new Error('Invalid weekly goal focus');
  }
  if (data.weeklyCarryovers !== undefined && (!Array.isArray(data.weeklyCarryovers)
    || data.weeklyCarryovers.some((row: WeeklyCarryover) => !row || typeof row.task_id !== 'string'
      || typeof row.title !== 'string' || [row.week_start, row.original_date, row.next_date]
        .some(date => typeof date !== 'string' || !dateKey.test(date))))) {
    throw new Error('Invalid weekly task carryovers');
  }
  if (data.tasks.some((task: { due_date?: string; dueDate?: string }) => !dateKey.test(task.due_date ?? task.dueDate ?? ''))
    || data.meals.some((meal: { week_start_date?: string; weekStart?: string }) => !dateKey.test(meal.week_start_date ?? meal.weekStart ?? ''))
    || data.habitLogs.some((log: { date: string; status?: string }) => !dateKey.test(log.date)
      || (log.status != null && log.status !== 'done' && log.status !== 'skipped'))) {
    throw new Error('Invalid backup date or habit status');
  }

  return data;
};

const gatherBackupData = async (): Promise<CompleteExportData> => {
  // Get shopping data
  const lists = await ShoppingDB.getAllLists();
  const items: ShoppingDB.ShoppingItem[] = [];
  for (const list of lists) {
    const listItems = await ShoppingDB.getItemsByListId(list.id);
    items.push(...listItems);
  }
  
  const shoppingCategories = await ShoppingDB.getAllCategories();
  const templates = await ShoppingDB.getAllTemplates();
  const templateItems: ShoppingDB.TemplateItem[] = [];
  for (const template of templates) {
    const tempItems = await ShoppingDB.getTemplateItems(template.id);
    templateItems.push(...tempItems);
  }
  
  // Get app data
  const tasks = getAllTasks();
  const habits = getAllHabits();
  const categories = getTaskCategories();
  const notes = getAllNotes();
  const goals = getDb().getAllSync('SELECT * FROM yearly_goals');
  const goalProgressHistory = getDb().getAllSync<GoalProgressEntry>(
    'SELECT * FROM goal_progress_history ORDER BY id'
  );
  const goalMilestones = getDb().getAllSync<GoalMilestone>('SELECT * FROM goal_milestones ORDER BY id');
  const weeklyGoalFocus = getDb().getAllSync<WeeklyGoalFocus>('SELECT * FROM weekly_goal_focus');
  const weeklyCarryovers = getDb().getAllSync<WeeklyCarryover>('SELECT * FROM weekly_task_carryovers');
  const meals = getDb().getAllSync('SELECT * FROM meals');
  const mealTemplates = getDb().getAllSync('SELECT * FROM meal_templates');
  const mealIngredients = getDb().getAllSync(
    'SELECT i.* FROM ingredients i JOIN meal_templates recipe ON recipe.id = i.meal_template_id'
  );

  // Get habit logs for all habits
  const habitLogs: any[] = [];
  for (const habit of habits) {
    const logs = getHabitLogs(habit.id);
    habitLogs.push(...logs);
  }
  
  return {
    version: '3.0',
    exportDate: new Date().toISOString(),
    shoppingLists: lists,
    shoppingItems: items,
    shoppingCategories,
    shoppingTemplates: templates,
    shoppingTemplateItems: templateItems,
    tasks,
    habits,
    habitLogs,
    categories,
    notes,
    meals,
    mealTemplates,
    mealIngredients,
    goals,
    goalProgressHistory,
    goalMilestones,
    weeklyGoalFocus,
    weeklyCarryovers,
  };
};

export const exportAllData = async (): Promise<boolean> => {
  try {
    const exportData = await gatherBackupData();
    const jsonString = JSON.stringify(exportData, null, 2);
    const fileName = `my_habits_tasks_backup_${new Date().toISOString().split('T')[0]}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonString);
    
    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Exporter toutes les données',
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error exporting all data:', error);
    return false;
  }
};

const clearCoreData = (data: CompleteExportData): void => {
  const db = getDb();
  db.execSync('DELETE FROM habit_logs; DELETE FROM tasks; DELETE FROM habits; DELETE FROM categories; DELETE FROM notes;');

  if (data.version === '3.0') {
    db.execSync('DELETE FROM meals; DELETE FROM yearly_goals;');
    return;
  }

  const mealWeeks = new Set<string>(data.meals?.map(meal => meal.week_start_date ?? meal.weekStart));
  for (const week of mealWeeks) {
    db.runSync('DELETE FROM meals WHERE week_start_date = ?', [week]);
  }

  const goalYears = new Set<number>(data.goals?.map(goal => goal.year ?? new Date(data.exportDate).getFullYear()));
  for (const year of goalYears) {
    db.runSync('DELETE FROM yearly_goals WHERE year = ?', [year]);
  }
};

export const exportList = async (listId: string): Promise<boolean> => {
  try {
    const list = await ShoppingDB.getListById(listId);
    if (!list) throw new Error('List not found');
    
    const items = await ShoppingDB.getItemsByListId(listId);
    
    const exportData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      list,
      items,
    };
    
    const jsonString = JSON.stringify(exportData, null, 2);
    const fileName = `${list.name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().split('T')[0]}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonString);
    
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Partager la liste',
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error exporting list:', error);
    return false;
  }
};

const restoreCoreData = (data: CompleteExportData): void => {
  const db = getDb();
  clearCoreData(data);
  for (const category of data.categories ?? []) {
    createTaskCategory({
      id: category.id,
      name: category.name,
      color: category.color,
      icon: category.icon || '\u{1F4C1}',
    });
  }

  for (const task of data.tasks ?? []) {
    createTask({
      id: task.id,
      title: task.title,
      description: task.description,
      due_date: task.due_date ?? task.dueDate,
      due_time: task.due_time ?? task.dueTime,
      duration: task.duration,
      repeat: task.repeat,
      repeat_days: task.repeat_days ?? task.repeatDays,
      reminder_enabled: Boolean(task.reminder_enabled ?? task.reminderEnabled),
      reminder_time: task.reminder_time ?? task.reminderTime,
      reminder_day_offset: task.reminder_day_offset === -1 ? -1 : 0,
      series_id: typeof task.series_id === 'string' ? task.series_id : null,
      priority: task.priority ?? 0,
      status: task.status ?? (task.completed ? 'completed' : 'pending'),
      category_id: task.category_id ?? task.categoryId,
    });
    db.runSync('UPDATE tasks SET created_at = ?, updated_at = ? WHERE id = ?',
      [task.created_at ?? data.exportDate, task.updated_at ?? data.exportDate, task.id]);
  }

  for (const habit of data.habits ?? []) {
    createHabit({
      id: habit.id,
      title: habit.title,
      description: habit.description,
      emoji: habit.emoji ?? habit.icon ?? '\u2705',
      frequency_type: habit.frequency_type ?? habit.frequency ?? 'daily',
      frequency_value: habit.frequency_value,
      repeat_days: habit.repeat_days ?? habit.repeatDays,
      reminders: habit.reminders,
      color: habit.color ?? '#3b82f6',
      start_date: habit.start_date ?? data.exportDate.slice(0, 10),
      category_id: habit.category_id ?? habit.categoryId,
    });
    db.runSync('UPDATE habits SET duration = ?, sort_order = ?, created_at = ? WHERE id = ?',
      [habit.duration ?? null, habit.sort_order ?? 0, habit.created_at ?? data.exportDate, habit.id]);
  }

  for (const log of data.habitLogs ?? []) {
    const habitId = log.habit_id ?? log.habitId;
    db.runSync(
      'INSERT INTO habit_logs (id, habit_id, date, status, created_at) VALUES (?, ?, ?, ?, ?)',
      [log.id ?? `log_${habitId}_${log.date}`, habitId, log.date,
        log.status ?? (log.completed ? 'done' : 'skipped'), log.created_at ?? data.exportDate]
    );
  }

  // 9. Import Notes
  if (data.notes) {
    for (const note of data.notes) {
      createNote({
        id: note.id ?? `note_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        title: note.title,
        content: note.content,
        color: note.color || '#fef3c7',
        tag: note.tag ?? note.tags ?? 'general',
        created_at: note.created_at ?? note.createdAt ?? data.exportDate,
        updated_at: note.updated_at ?? note.updatedAt ?? data.exportDate,
      });
    }
  }

  for (const recipe of data.mealTemplates ?? []) {
    db.runSync(`INSERT INTO meal_templates (id, name, meal_type, description, calories, prepTime, isFavorite, steps, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name,
      meal_type = excluded.meal_type, description = excluded.description, calories = excluded.calories,
      prepTime = excluded.prepTime, isFavorite = excluded.isFavorite, steps = excluded.steps`,
    [recipe.id, recipe.name, recipe.meal_type, recipe.description ?? null, recipe.calories ?? null,
      recipe.prepTime ?? null, recipe.isFavorite ?? 0, recipe.steps ?? null, recipe.created_at ?? data.exportDate]);
  }
  for (const ingredient of data.mealIngredients ?? []) {
    const recipe = db.getFirstSync('SELECT id FROM meal_templates WHERE id = ?', [ingredient.meal_template_id]);
    if (!recipe) throw new Error('A recipe ingredient references an unknown recipe');
    db.runSync(`INSERT INTO ingredients (id, meal_template_id, name, quantity, unit) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET meal_template_id = excluded.meal_template_id, name = excluded.name,
      quantity = excluded.quantity, unit = excluded.unit`,
    [ingredient.id, ingredient.meal_template_id, ingredient.name, ingredient.quantity ?? null, ingredient.unit ?? null]);
  }

  // 10. Import Meals
  if (data.meals) {
    console.log('🍽️ Importing', data.meals.length, 'meals...');
    let successCount = 0;
    for (const meal of data.meals) {
      const title = meal.title || meal.name || 'Repas';
      const mealType = meal.mealType || meal.meal_type || 'lunch';
      const recipe = meal.meal_template_id === undefined
        ? db.getFirstSync<{ id: string }>('SELECT MIN(id) AS id FROM meal_templates WHERE name = ? AND meal_type = ? HAVING COUNT(*) = 1', [title, mealType])
        : meal.meal_template_id && db.getFirstSync<{ id: string }>('SELECT id FROM meal_templates WHERE id = ?', [meal.meal_template_id]);
      createMeal({
        id: meal.id ?? `meal_${Date.now()}_${Math.random().toString(36).slice(2)}`,
        week_start_date: meal.week_start_date ?? meal.weekStart,
        day_of_week: meal.day_of_week ?? meal.dayOfWeek ?? 1,
        meal_type: mealType,
        title,
        meal_template_id: recipe ? recipe.id : null,
        description: meal.description || '',
        is_recurring: meal.is_recurring || meal.isRecurring || 0,
      });
      successCount++;
    }
    console.log('✅ Meals imported:', successCount, '/', data.meals.length);
  }

  const goalIds = new Map<number, number>();
  for (const goal of data.goals ?? []) {
    const inserted = db.runSync(`INSERT INTO yearly_goals (
        category, title, description, target_value, current_value, unit, icon, color, year,
        is_completed, progress, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        goal.category ?? 'General', goal.title, goal.description ?? null,
        goal.target_value ?? null, goal.current_value ?? '0', goal.unit ?? null,
        goal.icon ?? null, goal.color ?? null, goal.year ?? new Date(data.exportDate).getFullYear(),
        Number(goal.is_completed ?? 0), goal.progress ?? 0,
        goal.created_at ?? data.exportDate, goal.updated_at ?? data.exportDate,
      ]);
    goalIds.set(goal.id, inserted.lastInsertRowId);
  }
  for (const entry of data.goalProgressHistory ?? []) {
    const goalId = goalIds.get(entry.goal_id);
    if (goalId === undefined) throw new Error('Goal progress references an unknown goal');
    db.runSync(`INSERT INTO goal_progress_history (goal_id, current_value, unit, progress, is_completed, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?)`, [goalId, entry.current_value ?? null, entry.unit ?? null, entry.progress,
      entry.is_completed, entry.recorded_at]);
  }
  for (const milestone of data.goalMilestones ?? []) {
    const goalId = goalIds.get(milestone.goal_id);
    if (goalId === undefined) throw new Error('Goal milestone references an unknown goal');
    db.runSync(`INSERT INTO goal_milestones (goal_id, title, created_at, completed_at) VALUES (?, ?, ?, ?)`,
      [goalId, milestone.title, milestone.created_at, milestone.completed_at]);
  }
  for (const entry of data.weeklyGoalFocus ?? []) {
    const goalId = goalIds.get(entry.goal_id);
    if (goalId === undefined) throw new Error('Weekly focus references an unknown goal');
    db.runSync('INSERT INTO weekly_goal_focus (week_start, goal_id) VALUES (?, ?)', [entry.week_start, goalId]);
  }
  if (data.weeklyCarryovers) {
    db.runSync('DELETE FROM weekly_task_carryovers');
    for (const entry of data.weeklyCarryovers) {
      db.runSync(`INSERT INTO weekly_task_carryovers (week_start, task_id, title, original_date, next_date)
        VALUES (?, ?, ?, ?, ?)`, [entry.week_start, entry.task_id, entry.title, entry.original_date, entry.next_date]);
    }
  }
};

export const resumePendingBackupRestore = async (): Promise<void> => {
  const db = getDb();
  const pending = db.getFirstSync<{ token: string; shopping_payload: string }>(
    'SELECT token, shopping_payload FROM pending_backup_restore WHERE slot = 1'
  );
  if (!pending) return;

  const shopping: ShoppingDB.ShoppingBackup = JSON.parse(pending.shopping_payload);
  await ShoppingDB.restoreShoppingBackup(shopping, pending.token);
  db.runSync('DELETE FROM pending_backup_restore WHERE slot = 1 AND token = ?', [pending.token]);
};

let restoreInProgress = false;

const restoreData = async (data: CompleteExportData): Promise<boolean> => {
  if (restoreInProgress) throw new Error('A backup restore is already in progress');
  restoreInProgress = true;
  try {
    await resumePendingBackupRestore();
    const shopping: ShoppingDB.ShoppingBackup = {
      shoppingLists: data.shoppingLists,
      shoppingItems: data.shoppingItems,
      shoppingCategories: data.shoppingCategories,
      shoppingTemplates: data.shoppingTemplates,
      shoppingTemplateItems: data.shoppingTemplateItems,
      restoreTemplates: data.version !== '1.0' || data.shoppingTemplateItems.length > 0,
    };
    const db = getDb();
    const token = generateId('restore_');
    await ShoppingDB.restoreShoppingBackup(shopping, token, () => {
      db.withTransactionSync(() => {
        if (data.version !== '1.0') restoreCoreData(data);
        db.runSync('INSERT INTO pending_backup_restore (slot, token, shopping_payload) VALUES (1, ?, ?)',
          [token, JSON.stringify(shopping)]);
      });
    });
    db.runSync('DELETE FROM pending_backup_restore WHERE slot = 1 AND token = ?', [token]);
    return true;
  } finally {
    restoreInProgress = false;
  }
};

// Import ALL data from JSON file (shopping + tasks + habits + notes + meals + goals)
export const importData = async (): Promise<boolean> => {
  try {
    // Pick a file
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
    });

    if (result.canceled) {
      return false;
    }

    // Read the file
    const file = new File(result.assets[0].uri);
    const fileContent = await file.text();
    return await restoreData(parseBackup(fileContent));
  } catch (error) {
    console.error('Error importing all data:', error);
    // Re-throw l'erreur pour que le code appelant puisse la gérer
    throw error;
  }
};

// Import single list from JSON file
export const importList = async (): Promise<boolean> => {
  try {
    // Pick a file
    const result = await DocumentPicker.getDocumentAsync({
      type: 'application/json',
      copyToCacheDirectory: true,
    });

    console.log('📄 DocumentPicker result:', JSON.stringify(result));

    if (result.canceled) {
      console.log('❌ User cancelled import');
      return false;
    }

    if (!result.assets || result.assets.length === 0) {
      console.error('❌ No assets in result');
      throw new Error('No file selected');
    }

    const fileUri = result.assets[0].uri;
    console.log('📁 File URI:', fileUri);

    // Read the file
    const file = new File(fileUri);
    const fileContent = await file.text();
    console.log('📝 File content length:', fileContent.length);
    
    const importData = JSON.parse(fileContent);
    console.log('📊 Import data structure:', Object.keys(importData));
    
    if (!importData.list || !importData.items) {
      console.error('❌ Invalid list file structure');
      throw new Error('Invalid list file - missing list or items');
    }
    
    console.log('✅ Creating new list:', importData.list.name);
    
    // Create new list
    const newList = await ShoppingDB.insertList({
      name: importData.list.name,
      itemsCount: 0,
      completedCount: 0,
      color: importData.list.color || '#3B82F6',
      budget: importData.list.budget || 0,
      totalPrice: 0,
    });
    
    console.log('✅ List created with ID:', newList.id);
    
    // Import items
    for (const item of importData.items) {
      await ShoppingDB.insertItem({
        listId: newList.id,
        text: item.text,
        checked: 0,
        categoryId: item.categoryId,
        price: item.price || 0,
        quantity: item.quantity || 1,
      });
    }
    
    console.log('✅ Import successful - imported', importData.items.length, 'items');
    return true;
  } catch (error) {
    console.error('❌ Error importing list:', error);
    throw error; // Re-throw pour que l'appelant puisse différencier l'erreur de l'annulation
  }
};

// Create automatic backup (includes ALL app data)
export const createAutoBackup = async (): Promise<boolean> => {
  try {
    const exportData = await gatherBackupData();
    const jsonData = JSON.stringify(exportData, null, 2);
    const timestamp = new Date().getTime();
    const fileName = `auto_backup_${timestamp}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonData);
    
    // Keep only last 5 backups
    await cleanOldBackups();
    
    return true;
  } catch (error) {
    console.error('Error creating auto backup:', error);
    return false;
  }
};

// Clean old backup files (keep only 5 most recent)
export const cleanOldBackups = async (): Promise<void> => {
  try {
    const directory = new Directory(Paths.cache);
    const files = directory.list();
    
    const backupFiles = files
      .filter((f): f is File => f instanceof File && f.name.startsWith('auto_backup_'))
      .sort((a, b) => {
        const timeA = parseInt(a.name.replace('auto_backup_', '').replace('.json', ''));
        const timeB = parseInt(b.name.replace('auto_backup_', '').replace('.json', ''));
        return timeB - timeA;
      });
    
    // Delete backups beyond the 5 most recent
    for (let i = 5; i < backupFiles.length; i++) {
      await backupFiles[i].delete();
    }
  } catch (error) {
    console.error('Error cleaning backups:', error);
  }
};

// Get list of backup files
export const getBackupFiles = async (): Promise<string[]> => {
  try {
    const directory = new Directory(Paths.cache);
    const files = directory.list();
    
    return files
      .filter((f): f is File => 
        f instanceof File && 
        (f.name.startsWith('auto_backup_') || f.name.startsWith('shopping_backup_'))
      )
      .map(f => f.name)
      .sort((a, b) => {
        // Trier par date (plus récent en premier)
        const getTime = (name: string) => {
          if (name.startsWith('auto_backup_')) {
            return parseInt(name.replace('auto_backup_', '').replace('.json', ''));
          }
          return 0;
        };
        return getTime(b) - getTime(a);
      });
  } catch (error) {
    console.error('Error getting backups:', error);
    return [];
  }
};

// Import from specific backup file (supports both old and new format)
export const importFromBackup = async (fileName: string): Promise<boolean> => {
  try {
    const file = new File(Paths.cache, fileName);
    const fileContent = await file.text();
    return await restoreData(parseBackup(fileContent));
  } catch (error) {
    console.error('Error importing from backup:', error);
    return false;
  }
};


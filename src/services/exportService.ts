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
import { taskDateKey } from '../utils/taskSchedule';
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
  mealPlanExclusions?: { week_start_date: string; day_of_week: number; meal_type: string }[];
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
  if (data.mealPlanExclusions !== undefined && (!Array.isArray(data.mealPlanExclusions)
    || data.mealPlanExclusions.some((row: NonNullable<CompleteExportData['mealPlanExclusions']>[number]) =>
      !row || typeof row.week_start_date !== 'string' || !dateKey.test(row.week_start_date)
      || !Number.isInteger(row.day_of_week) || row.day_of_week < 0 || row.day_of_week > 6
      || !['breakfast', 'lunch', 'dinner', 'snack'].includes(row.meal_type)))) {
    throw new Error('Invalid meal plan exclusions');
  }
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
  if (data.tasks.some((task: { due_date?: unknown; dueDate?: unknown }) => {
    const due = task.due_date ?? task.dueDate;
    return typeof due !== 'string' || !taskDateKey(due);
  })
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
  const notes = getAllNotes({ throwOnError: true });
  const goals = getDb().getAllSync('SELECT * FROM yearly_goals');
  const goalProgressHistory = getDb().getAllSync<GoalProgressEntry>(
    'SELECT * FROM goal_progress_history ORDER BY id'
  );
  const goalMilestones = getDb().getAllSync<GoalMilestone>('SELECT * FROM goal_milestones ORDER BY id');
  const weeklyGoalFocus = getDb().getAllSync<WeeklyGoalFocus>('SELECT * FROM weekly_goal_focus');
  const weeklyCarryovers = getDb().getAllSync<WeeklyCarryover>('SELECT * FROM weekly_task_carryovers');
  const mealPlanExclusions = getDb().getAllSync<NonNullable<CompleteExportData['mealPlanExclusions']>[number]>(
    'SELECT * FROM meal_plan_exclusions'
  );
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
    mealPlanExclusions,
  };
};

export const exportAllData = async (): Promise<boolean> => {
  try {
    if (!(await Sharing.isAvailableAsync())) return false;
    const exportData = await gatherBackupData();
    const jsonString = JSON.stringify(exportData, null, 2);
    const fileName = `my_habits_tasks_backup_${generateId()}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonString);
    
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
    
    return true;
  } catch (error) {
    console.error('Error exporting all data:', error);
    return false;
  }
};

const clearCoreData = (data: CompleteExportData): void => {
  const db = getDb();
  db.execSync('DELETE FROM habit_logs; DELETE FROM weekly_task_carryovers; DELETE FROM tasks; DELETE FROM habits; DELETE FROM categories; DELETE FROM notes;');

  if (data.version === '3.0') {
    db.execSync('DELETE FROM meals; DELETE FROM meal_plan_exclusions; DELETE FROM yearly_goals;');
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
    if (!(await Sharing.isAvailableAsync())) return false;
    const list = await ShoppingDB.getListById(listId);
    if (!list) throw new Error('List not found');
    
    const items = await ShoppingDB.getItemsByListId(listId);
    
    const categories = await ShoppingDB.getAllCategories();
    const categoryIds = new Set(items.map(item => item.categoryId));
    const exportData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      list,
      items,
      categories: categories.filter(category => categoryIds.has(category.id)),
    };
    
    const jsonString = JSON.stringify(exportData, null, 2);
    const fileName = `${list.name.replace(/[^a-z0-9]/gi, '_').slice(0, 48)}_${generateId()}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonString);
    
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });
    return true;
  } catch (error) {
    console.error('Error exporting list:', error);
    return false;
  }
};

const restoreCoreData = (data: CompleteExportData): void => {
  const db = getDb();
  clearCoreData(data);
  for (const exclusion of data.mealPlanExclusions ?? []) {
    db.runSync(`INSERT OR IGNORE INTO meal_plan_exclusions (week_start_date, day_of_week, meal_type)
      VALUES (?, ?, ?)`, [exclusion.week_start_date, exclusion.day_of_week, exclusion.meal_type]);
  }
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
      due_date: taskDateKey(task.due_date ?? task.dueDate)!,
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
        content: typeof note.content === 'string' ? note.content : '',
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
    const asset = result.assets[0];
    if (!asset) throw new Error('No backup file selected');
    const file = new File(asset.uri);
    const fileContent = await file.text();
    return await restoreData(parseBackup(fileContent));
  } catch (error) {
    console.error('Error importing all data:', error);
    // Re-throw l'erreur pour que le code appelant puisse la gérer
    throw error;
  }
};

export const importList = async (): Promise<boolean> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });
  if (result.canceled) return false;

  const asset = result.assets[0];
  if (!asset) throw new Error('No list file selected');
  const data = JSON.parse(await new File(asset.uri).text());
  if (!data?.list || typeof data.list.name !== 'string' || !data.list.name.trim() || !Array.isArray(data.items)) {
    throw new Error('Invalid shopping list file');
  }

  const localCategories = await ShoppingDB.getAllCategories();
  const categoriesByName = new Map(localCategories.map(category => [category.name.trim().toLowerCase(), category.id]));
  const importedNames = new Map<string, string>();
  if (Array.isArray(data.categories)) {
    for (const category of data.categories) {
      if (typeof category?.id === 'string' && typeof category.name === 'string') {
        importedNames.set(category.id, category.name.trim().toLowerCase());
      }
    }
  }

  const items = data.items.map((item: Partial<ShoppingDB.ShoppingItem>) => {
    if (!item || typeof item.text !== 'string' || !item.text.trim()
      || (item.price != null && (!Number.isFinite(item.price) || item.price < 0))
      || (item.quantity != null && (!Number.isFinite(item.quantity) || item.quantity <= 0))) {
      throw new Error('Invalid item in shopping list file');
    }
    const categoryName = item.categoryId ? importedNames.get(item.categoryId) : undefined;
    return {
      text: item.text.trim(),
      checked: Number(item.checked) === 1 ? 1 : 0,
      categoryId: categoryName ? categoriesByName.get(categoryName) : item.categoryId,
      price: item.price ?? undefined,
      quantity: item.quantity ?? 1,
    };
  });

  const budget = data.list.budget;
  if (budget != null && (!Number.isFinite(budget) || budget < 0)) throw new Error('Invalid shopping list budget');
  await ShoppingDB.insertListWithItems({
    name: data.list.name.trim(),
    color: typeof data.list.color === 'string' && data.list.color.trim() ? data.list.color : '#3B82F6',
    budget: budget ?? undefined,
  }, items);
  return true;
};

const backupDirectory = () => new Directory(Paths.document, 'backups');
const isBackupFileName = (name: string) => /^(?:auto_backup_\d+|shopping_backup_[\w.-]+)\.json$/.test(name);
const backupTimestamp = (name: string) => Number(/^auto_backup_(\d+)\.json$/.exec(name)?.[1] ?? 0);
let backupInProgress: Promise<boolean> | undefined;

const saveLocalBackup = async (): Promise<boolean> => {
  let pending: File | undefined;
  try {
    const json = JSON.stringify(await gatherBackupData(), null, 2);
    const directory = backupDirectory();
    directory.create({ idempotent: true, intermediates: true });

    let timestamp = Date.now();
    let file = new File(directory, `auto_backup_${timestamp}.json`);
    while (file.exists) {
      file = new File(directory, `auto_backup_${++timestamp}.json`);
    }
    pending = new File(directory, `auto_backup_${timestamp}.partial`);
    pending.create({ overwrite: true });
    pending.write(json);
    pending.move(file);
    pending = undefined;

    await cleanOldBackups();
    return true;
  } catch (error) {
    console.error('Error creating local backup:', error);
    try {
      if (pending?.exists) pending.delete();
    } catch (cleanupError) {
      console.error('Error removing incomplete backup:', cleanupError);
    }
    return false;
  }
};

export const createAutoBackup = (): Promise<boolean> => {
  backupInProgress ??= saveLocalBackup().finally(() => { backupInProgress = undefined; });
  return backupInProgress;
};

export const cleanOldBackups = async (): Promise<void> => {
  try {
    const directory = backupDirectory();
    if (!directory.exists) return;
    const backups = directory.list()
      .filter((entry): entry is File => entry instanceof File && backupTimestamp(entry.name) > 0)
      .sort((a, b) => backupTimestamp(b.name) - backupTimestamp(a.name));
    for (const backup of backups.slice(5)) backup.delete();
  } catch (error) {
    console.error('Error cleaning backups:', error);
  }
};

export const getBackupFiles = async (): Promise<string[]> => {
  const names = new Set<string>();
  for (const directory of [backupDirectory(), new Directory(Paths.cache)]) {
    try {
      if (!directory.exists) continue;
      for (const entry of directory.list()) {
        if (entry instanceof File && isBackupFileName(entry.name)) names.add(entry.name);
      }
    } catch (error) {
      console.error('Error listing backups:', error);
    }
  }
  return [...names].sort((a, b) => backupTimestamp(b) - backupTimestamp(a) || b.localeCompare(a));
};

export const deleteBackupFile = (fileName: string): void => {
  if (!isBackupFileName(fileName)) throw new Error('Invalid backup file name');

  // The list shows one row per name, even if an older copy also exists in cache.
  for (const file of [new File(Paths.cache, fileName), new File(backupDirectory(), fileName)]) {
    if (file.exists) file.delete();
  }
};

export const importFromBackup = async (fileName: string): Promise<boolean> => {
  try {
    if (!isBackupFileName(fileName)) return false;
    const stored = new File(backupDirectory(), fileName);
    const file = stored.exists ? stored : new File(Paths.cache, fileName);
    return await restoreData(parseBackup(await file.text()));
  } catch (error) {
    console.error('Error importing from backup:', error);
    return false;
  }
};

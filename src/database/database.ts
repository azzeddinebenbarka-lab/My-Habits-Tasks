import * as SQLite from 'expo-sqlite';

const DB_NAME = 'habits_tasks.db';
const BASE_SCHEMA_VERSION = 1;

let dbInstance: SQLite.SQLiteDatabase | null = null;

export const openDatabase = () => {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
};

const migrateBaseSchema = (db: SQLite.SQLiteDatabase) => {
  const addMissingColumns = (table: 'habits' | 'meals' | 'meal_templates', definitions: Record<string, string>) => {
    const columns = db.getAllSync<{ name: string }>(`PRAGMA table_info(${table})`);
    const existing = new Set(columns.map(column => column.name.toLowerCase()));
    for (const [name, definition] of Object.entries(definitions)) {
      if (!existing.has(name.toLowerCase())) db.execSync(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
    }
  };

  db.execSync(`
    CREATE TABLE IF NOT EXISTS pending_backup_restore (
      slot INTEGER PRIMARY KEY CHECK (slot = 1),
      token TEXT NOT NULL,
      shopping_payload TEXT NOT NULL
    );
  `);

  // Table Categories
  db.execSync(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL,
      icon TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const taskSchema = `
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    due_date TEXT NOT NULL,
    due_time TEXT,
    duration INTEGER,
    priority INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    category_id TEXT,
    repeat TEXT DEFAULT 'none',
    repeat_days TEXT,
    reminder_enabled INTEGER DEFAULT 0,
    reminder_time TEXT,
    reminder_day_offset INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (category_id) REFERENCES categories (id)
  `;
  db.execSync(`CREATE TABLE IF NOT EXISTS tasks (${taskSchema});`);

  const taskColumns = db.getAllSync<{ name: string; notnull: number }>('PRAGMA table_info(tasks)');
  if (!taskColumns.some(column => column.name === 'reminder_enabled')) {
    db.execSync('ALTER TABLE tasks ADD COLUMN reminder_enabled INTEGER DEFAULT 0');
  }
  if (!taskColumns.some(column => column.name === 'reminder_time')) {
    db.execSync('ALTER TABLE tasks ADD COLUMN reminder_time TEXT');
  }
  if (!taskColumns.some(column => column.name === 'reminder_day_offset')) {
    db.execSync('ALTER TABLE tasks ADD COLUMN reminder_day_offset INTEGER NOT NULL DEFAULT 0');
  }

  if (taskColumns.find(column => column.name === 'category_id')?.notnull === 1) {
    db.execSync(`CREATE TABLE tasks_new (${taskSchema});`);
    const columns = `id, title, description, due_date, due_time, duration, priority, status,
      category_id, repeat, repeat_days, reminder_enabled, reminder_time, reminder_day_offset, created_at, updated_at`;
    db.execSync(`
      INSERT INTO tasks_new (${columns}) SELECT ${columns} FROM tasks;
      DROP TABLE tasks;
      ALTER TABLE tasks_new RENAME TO tasks;
    `);
  }

  // Table Habits
  db.execSync(`
    CREATE TABLE IF NOT EXISTS habits (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      emoji TEXT NOT NULL,
      frequency_type TEXT NOT NULL,
      frequency_value INTEGER,
      repeat_days TEXT,
      reminders TEXT,
      color TEXT NOT NULL,
      start_date TEXT NOT NULL,
      category_id TEXT,
      sort_order INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    );
  `);

  addMissingColumns('habits', { sort_order: 'INTEGER DEFAULT 0', duration: 'INTEGER' });

  // Table Habit Logs
  db.execSync(`
    CREATE TABLE IF NOT EXISTS habit_logs (
      id TEXT PRIMARY KEY,
      habit_id TEXT NOT NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (habit_id) REFERENCES habits (id)
    );
  `);

  // Table User Profile
  db.execSync(`
    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      level INTEGER DEFAULT 1,
      xp INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Table Meals
  db.execSync(`
    CREATE TABLE IF NOT EXISTS meals (
      id TEXT PRIMARY KEY,
      day_of_week INTEGER NOT NULL,
      meal_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      week_start_date TEXT NOT NULL,
      is_recurring INTEGER DEFAULT 0,
      meal_template_id TEXT REFERENCES meal_templates(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );
  `);

  addMissingColumns('meals', { is_recurring: 'INTEGER DEFAULT 0' });

  // Table Meal Templates (repas pré-enregistrés)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS meal_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      description TEXT,
      image TEXT,
      calories INTEGER,
      prepTime INTEGER,
      isFavorite INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  const mealColumns = db.getAllSync<{ name: string }>('PRAGMA table_info(meals)');
  if (!mealColumns.some(column => column.name === 'meal_template_id')) {
    db.execSync(`
      ALTER TABLE meals ADD COLUMN meal_template_id TEXT REFERENCES meal_templates(id) ON DELETE SET NULL;
      UPDATE meals SET meal_template_id = (
        SELECT CASE WHEN COUNT(*) = 1 THEN MIN(id) END
        FROM meal_templates
        WHERE name = meals.title AND meal_type = meals.meal_type
      );
    `);
  }

  addMissingColumns('meal_templates', {
    image: 'TEXT',
    calories: 'INTEGER',
    prepTime: 'INTEGER',
    isFavorite: 'INTEGER DEFAULT 0',
    steps: 'TEXT',
  });

  // Table Ingredients (Phase 3)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS ingredients (
      id TEXT PRIMARY KEY,
      meal_template_id TEXT NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT,
      unit TEXT,
      FOREIGN KEY (meal_template_id) REFERENCES meal_templates(id) ON DELETE CASCADE
    );
  `);

  // Table Meal Photos (Phase 3 - multiple photos par repas)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS meal_photos (
      id TEXT PRIMARY KEY,
      meal_template_id TEXT NOT NULL,
      photo_uri TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (meal_template_id) REFERENCES meal_templates(id) ON DELETE CASCADE
    );
  `);

  // Table Tags (Phase 3)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      icon TEXT,
      color TEXT
    );
  `);

  // Table Meal Template Tags (relation many-to-many)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS meal_template_tags (
      meal_template_id TEXT NOT NULL,
      tag_id TEXT NOT NULL,
      PRIMARY KEY (meal_template_id, tag_id),
      FOREIGN KEY (meal_template_id) REFERENCES meal_templates(id) ON DELETE CASCADE,
      FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
    );
  `);

  // Table Meal History (pour les suggestions intelligentes Phase 3)
  db.execSync(`
    CREATE TABLE IF NOT EXISTS meal_history (
      id TEXT PRIMARY KEY,
      meal_template_id TEXT NOT NULL,
      selected_at TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      FOREIGN KEY (meal_template_id) REFERENCES meal_templates(id) ON DELETE CASCADE
    );
  `);

  // Seed default tags (Phase 3)
  const defaultTags = [
    { id: 'tag_vegetarian', name: 'Végétarien', icon: '🌱', color: '#4CAF50' },
    { id: 'tag_vegan', name: 'Végétalien', icon: '🥬', color: '#388E3C' },
    { id: 'tag_gluten_free', name: 'Sans gluten', icon: '🌾', color: '#FF9800' },
    { id: 'tag_dairy_free', name: 'Sans lactose', icon: '🥛', color: '#2196F3' },
    { id: 'tag_quick', name: 'Rapide', icon: '⚡', color: '#FFC107' },
    { id: 'tag_budget', name: 'Économique', icon: '💰', color: '#9C27B0' },
    { id: 'tag_healthy', name: 'Santé', icon: '💪', color: '#4CAF50' },
    { id: 'tag_protein', name: 'Riche en protéines', icon: '🥩', color: '#F44336' },
  ];

  defaultTags.forEach(tag => {
    try {
      db.runSync(
        'INSERT OR IGNORE INTO tags (id, name, icon, color) VALUES (?, ?, ?, ?)',
        [tag.id, tag.name, tag.icon, tag.color]
      );
    } catch (e) {
      // Tag already exists
    }
  });

  // Table Notes
  db.execSync(`
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      tag TEXT NOT NULL,
      color TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Table Yearly Goals
  db.execSync(`
    CREATE TABLE IF NOT EXISTS yearly_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      target_value TEXT,
      current_value TEXT DEFAULT '0',
      unit TEXT,
      icon TEXT,
      color TEXT,
      is_completed INTEGER DEFAULT 0,
      progress INTEGER DEFAULT 0,
      year INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Créer des catégories par défaut si elles n'existent pas
  db.execSync(`
    CREATE TABLE IF NOT EXISTS goal_progress_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goal_id INTEGER NOT NULL REFERENCES yearly_goals(id) ON DELETE CASCADE,
      current_value TEXT,
      unit TEXT,
      progress INTEGER NOT NULL,
      is_completed INTEGER NOT NULL,
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS goal_progress_by_goal ON goal_progress_history (goal_id, id DESC);
    CREATE TABLE IF NOT EXISTS weekly_goal_focus (
      week_start TEXT NOT NULL,
      goal_id INTEGER NOT NULL REFERENCES yearly_goals(id) ON DELETE CASCADE,
      PRIMARY KEY (week_start, goal_id)
    );
    CREATE TABLE IF NOT EXISTS weekly_task_carryovers (
      week_start TEXT NOT NULL,
      task_id TEXT NOT NULL,
      title TEXT NOT NULL,
      original_date TEXT NOT NULL,
      next_date TEXT NOT NULL,
      PRIMARY KEY (week_start, task_id)
    );
    CREATE TABLE IF NOT EXISTS goal_milestones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      goal_id INTEGER NOT NULL REFERENCES yearly_goals(id) ON DELETE CASCADE,
      title TEXT NOT NULL CHECK (length(trim(title)) > 0),
      created_at TEXT NOT NULL,
      completed_at TEXT
    );
    CREATE INDEX IF NOT EXISTS goal_milestones_by_goal ON goal_milestones (goal_id, id);
    CREATE TRIGGER IF NOT EXISTS record_goal_progress AFTER UPDATE OF current_value, progress, is_completed ON yearly_goals
    WHEN OLD.current_value IS NOT NEW.current_value OR OLD.progress IS NOT NEW.progress
      OR OLD.is_completed IS NOT NEW.is_completed
    BEGIN
      INSERT INTO goal_progress_history (goal_id, current_value, unit, progress, is_completed, recorded_at)
      VALUES (NEW.id, NEW.current_value, NEW.unit, COALESCE(NEW.progress, 0),
        COALESCE(NEW.is_completed, 0), NEW.updated_at);
    END;
    CREATE TRIGGER IF NOT EXISTS remove_goal_progress AFTER DELETE ON yearly_goals
    BEGIN
      DELETE FROM goal_progress_history WHERE goal_id = OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS remove_goal_milestones AFTER DELETE ON yearly_goals
    BEGIN
      DELETE FROM goal_milestones WHERE goal_id = OLD.id;
    END;
    CREATE TRIGGER IF NOT EXISTS remove_weekly_goal_focus AFTER DELETE ON yearly_goals
    BEGIN
      DELETE FROM weekly_goal_focus WHERE goal_id = OLD.id;
    END;
    CREATE INDEX IF NOT EXISTS tasks_due_date_time ON tasks (due_date, due_time);
    CREATE INDEX IF NOT EXISTS habit_logs_date ON habit_logs (date);
    CREATE INDEX IF NOT EXISTS meals_week_day ON meals (week_start_date, day_of_week);
  `);
};

export const initDatabase = async () => {
  const db = openDatabase();
  const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  if (version < BASE_SCHEMA_VERSION) {
    db.withTransactionSync(() => {
      migrateBaseSchema(db);
      db.execSync(`PRAGMA user_version = ${BASE_SCHEMA_VERSION}`);
    });
  }
  if (version < 2) {
    db.withTransactionSync(() => {
      db.execSync(`
        ALTER TABLE tasks ADD COLUMN series_id TEXT;
        CREATE INDEX tasks_series ON tasks (series_id);
        PRAGMA user_version = 2;
      `);
    });
  }
  if (version < 3) {
    db.withTransactionSync(() => {
      db.execSync(`
        CREATE TABLE meal_plan_exclusions (
          week_start_date TEXT NOT NULL,
          day_of_week INTEGER NOT NULL,
          meal_type TEXT NOT NULL,
          PRIMARY KEY (week_start_date, day_of_week, meal_type)
        );
        PRAGMA user_version = 3;
      `);
    });
  }

  await seedDefaultCategories(db);
  await seedDefaultUser(db);

  console.log('✅ Database initialized successfully');
};

const seedDefaultCategories = async (db: SQLite.SQLiteDatabase) => {
  const categories = [
    { id: '1', name: 'Personal', color: '#34C759', icon: '👤' },
    { id: '2', name: 'Education', color: '#5AC8FA', icon: '🎓' },
    { id: '3', name: 'Work', color: '#FF3B30', icon: '💼' },
    { id: '4', name: 'Health', color: '#007AFF', icon: '❤️' },
    { id: '5', name: 'Home', color: '#48D597', icon: '🏠' },
  ];

  for (const cat of categories) {
    try {
      const result = db.getFirstSync('SELECT id FROM categories WHERE id = ?', [cat.id]) as any;
      if (!result) {
        db.runSync(
          'INSERT INTO categories (id, name, color, icon, created_at) VALUES (?, ?, ?, ?, ?)',
          [cat.id, cat.name, cat.color, cat.icon, new Date().toISOString()]
        );
      }
    } catch (error) {
      console.log('Category already exists:', cat.name);
    }
  }
};

const seedDefaultUser = async (db: SQLite.SQLiteDatabase) => {
  try {
    const result = db.getFirstSync('SELECT id FROM user_profile LIMIT 1') as any;
    if (!result) {
      db.runSync(
        'INSERT INTO user_profile (id, name, level, xp, created_at) VALUES (?, ?, ?, ?, ?)',
        ['user1', '', 1, 0, new Date().toISOString()]
      );
    }
  } catch (error) {
    console.log('User already exists');
  }
};

export const getDb = () => {
  if (!dbInstance) {
    dbInstance = openDatabase();
  }
  return dbInstance;
};

export const db = getDb();

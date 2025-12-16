import * as SQLite from 'expo-sqlite';

const DB_NAME = 'habits_tasks.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export const openDatabase = () => {
  if (!dbInstance) {
    dbInstance = SQLite.openDatabaseSync(DB_NAME);
  }
  return dbInstance;
};

export const initDatabase = async () => {
  const db = openDatabase();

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

  // Table Tasks
  db.execSync(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      due_date TEXT NOT NULL,
      due_time TEXT,
      duration INTEGER,
      priority INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      category_id TEXT NOT NULL,
      repeat TEXT DEFAULT 'none',
      repeat_days TEXT,
      reminder_enabled INTEGER DEFAULT 0,
      reminder_time TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    );
  `);

  // Ajouter les colonnes de rappel si elles n'existent pas
  try {
    db.execSync('ALTER TABLE tasks ADD COLUMN reminder_enabled INTEGER DEFAULT 0');
  } catch (e) {
    // Column already exists
  }
  try {
    db.execSync('ALTER TABLE tasks ADD COLUMN reminder_time TEXT');
  } catch (e) {
    // Column already exists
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
      created_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    );
  `);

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

  // Créer des catégories par défaut si elles n'existent pas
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
        ['user1', 'Your Name', 3, 110, new Date().toISOString()]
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

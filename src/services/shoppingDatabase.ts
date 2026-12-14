import * as SQLite from 'expo-sqlite';
import { generateId } from '../utils/helpers';
import type { ShoppingList as LegacyList, ShoppingItem as LegacyItem } from './shoppingListStorage';
import { shoppingTemplateItemLabel, shoppingTemplateLabel } from '../i18n/defaultLabels';

const DATABASE_NAME = 'shopping.db';

// Types
export interface ShoppingList {
  id: string;
  name: string;
  itemsCount: number;
  completedCount: number;
  color: string;
  budget?: number;
  totalPrice: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  order: number;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  text: string;
  checked: number; // SQLite stores boolean as 0/1
  categoryId?: string;
  price?: number;
  quantity: number;
  order: number;
  createdAt: string;
}

export interface ShoppingTemplate {
  id: string;
  name: string;
  icon: string;
  color: string;
  itemsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateItem {
  id: string;
  templateId: string;
  text: string;
  categoryId?: string;
  order: number;
}

export interface ItemHistory {
  id: string;
  text: string;
  categoryId?: string;
  purchaseCount: number;
  lastPurchased: string;
  avgPrice?: number;
}

export interface ItemSuggestion {
  text: string;
  categoryId?: string;
  avgPrice?: number;
  frequency: number;
}

let db: SQLite.SQLiteDatabase | null = null;

let shoppingWriteQueue = Promise.resolve();

const runShoppingTransaction = (write: (transaction: SQLite.SQLiteDatabase) => Promise<void>): Promise<void> => {
  const database = db;
  if (!database) return Promise.reject(new Error('Database not initialized'));
  const result = shoppingWriteQueue.then(() => database.withExclusiveTransactionAsync(write));
  shoppingWriteQueue = result.catch(() => undefined);
  return result;
};

export interface ShoppingBackup {
  shoppingLists: ShoppingList[];
  shoppingItems: ShoppingItem[];
  shoppingCategories: ShoppingCategory[];
  shoppingTemplates: ShoppingTemplate[];
  shoppingTemplateItems: TemplateItem[];
  restoreTemplates: boolean;
}

export const restoreShoppingBackup = async (
  backup: ShoppingBackup,
  token: string,
  restoreCore?: () => void
): Promise<void> => {
  if (!db) throw new Error('Database not initialized');

  await runShoppingTransaction(async transaction => {
    await transaction.execAsync(`
      CREATE TABLE IF NOT EXISTS completed_backup_restore (
        slot INTEGER PRIMARY KEY CHECK (slot = 1),
        token TEXT NOT NULL
      );
    `);
    const completed = await transaction.getFirstAsync('SELECT token FROM completed_backup_restore WHERE slot = 1 AND token = ?', [token]);
    if (completed) return;

    await transaction.execAsync('DELETE FROM shopping_items; DELETE FROM shopping_lists;');
    if (backup.restoreTemplates) {
      await transaction.execAsync('DELETE FROM template_items; DELETE FROM shopping_templates;');
    }
    const categoryIds = new Map<string, string>();
    for (const category of backup.shoppingCategories) {
      const existing = await transaction.getFirstAsync<{ id: string }>('SELECT id FROM shopping_categories WHERE name = ?', [category.name]);
      if (existing) {
        categoryIds.set(category.id, existing.id);
        continue;
      }
      const id = `backup_${category.id}`;
      await transaction.runAsync(
        'INSERT INTO shopping_categories (id, name, icon, color, `order`) VALUES (?, ?, ?, ?, ?)',
        [id, category.name, category.icon, category.color, category.order ?? 0]
      );
      categoryIds.set(category.id, id);
    }

    const now = new Date().toISOString();
    for (const list of backup.shoppingLists) {
      await transaction.runAsync(
        'INSERT INTO shopping_lists (id, name, color, budget, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
        [list.id, list.name, list.color, list.budget ?? null, list.createdAt ?? now, list.updatedAt ?? now]
      );
    }
    for (const item of backup.shoppingItems) {
      await transaction.runAsync(
        'INSERT INTO shopping_items (id, listId, text, checked, categoryId, price, quantity, `order`, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [item.id, item.listId, item.text, Number(item.checked), categoryIds.get(item.categoryId ?? '') ?? null,
          item.price ?? null, item.quantity ?? 1, item.order ?? 0, item.createdAt ?? now]
      );
    }
    for (const template of backup.restoreTemplates ? backup.shoppingTemplates : []) {
      await transaction.runAsync(
        'INSERT INTO shopping_templates (id, name, icon, color, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
        [template.id, template.name, template.icon, template.color, template.createdAt ?? now, template.updatedAt ?? now]
      );
    }
    for (const item of backup.restoreTemplates ? backup.shoppingTemplateItems : []) {
      await transaction.runAsync(
        'INSERT INTO template_items (id, templateId, text, categoryId, `order`) VALUES (?, ?, ?, ?, ?)',
        [item.id, item.templateId, item.text, categoryIds.get(item.categoryId ?? '') ?? null, item.order ?? 0]
      );
    }
    await transaction.execAsync(`
      UPDATE shopping_lists SET
        itemsCount = (SELECT COUNT(*) FROM shopping_items WHERE listId = shopping_lists.id),
        completedCount = (SELECT COUNT(*) FROM shopping_items WHERE listId = shopping_lists.id AND checked = 1),
        totalPrice = (SELECT COALESCE(SUM(price * quantity), 0) FROM shopping_items WHERE listId = shopping_lists.id);
      UPDATE shopping_templates SET itemsCount = (SELECT COUNT(*) FROM template_items WHERE templateId = shopping_templates.id);
    `);
    await transaction.runAsync('INSERT OR REPLACE INTO completed_backup_restore (slot, token) VALUES (1, ?)', [token]);
    // The core commits a recovery record before this transaction commits.
    restoreCore?.();
  });
};

export const migrateLegacyShoppingData = async (lists: LegacyList[], items: LegacyItem[]): Promise<void> => {
  if (!db) throw new Error('Database not initialized');

  await runShoppingTransaction(async (transaction) => {
    await transaction.execAsync('CREATE TABLE IF NOT EXISTS shopping_migrations (name TEXT PRIMARY KEY)');
    const migration = 'async-storage-shopping';
    const completed = await transaction.getFirstAsync('SELECT name FROM shopping_migrations WHERE name = ?', [migration]);
    if (completed) return;

    const itemsByList = new Map(lists.map(list => [list.id, [] as LegacyItem[]]));
    for (const item of items) {
      const listItems = itemsByList.get(item.listId);
      if (!listItems) throw new Error('Legacy shopping item references an unknown list');
      listItems.push(item);
    }

    for (const list of lists) {
      const id = `legacy_${list.id}`;
      const listItems = itemsByList.get(list.id) ?? [];
      const completedCount = listItems.filter(item => item.checked).length;
      await transaction.runAsync(
        'INSERT INTO shopping_lists (id, name, itemsCount, completedCount, color, totalPrice, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
        [id, list.name, listItems.length, completedCount, list.color, list.createdAt, list.updatedAt]
      );
      for (const item of listItems) {
        await transaction.runAsync(
          'INSERT INTO shopping_items (id, listId, text, checked, quantity, `order`, createdAt) VALUES (?, ?, ?, ?, 1, ?, ?)',
          [`legacy_${item.id}`, id, item.text, Number(item.checked), item.order, item.createdAt]
        );
      }
    }

    await transaction.runAsync('INSERT INTO shopping_migrations (name) VALUES (?)', [migration]);
  });
};

const installGroceryTemplate = async (): Promise<void> => {
  const templateId = 'template_darija_groceries';
  const items = [
    '1 كيلو روز كلاصي صفر',
    '5 كيلو دقيق الفينو فاندي',
    '5 كيلو دقيق الفورص ميمونة',
    'اللحم والكرعين',
    '1 كيلو سميدة الحلوى',
    'الدجاج',
    '1/4 القهوة',
    '1/4 كيلو العدس',
    'أتاي السبع',
    'الكاشير حار',
    'الفرماج La Hollandaise ذهبية',
    '1/2 السميدة المزكور',
    'قرعة أوني الخزامى كبيرة',
    '1 كيلو حمص',
    '1/2 كيلو أرز العادي',
    'باكية صابون الحجرة',
    'باكية الملحة',
    '1/2 كيلو الشعرية',
    'نصف باكية الخميرة المعجنة',
    'السكر',
    '2 لتر زيت لوسرا',
    '1 كيلو الشوفان',
    '1 كيلو سميدة الحريرة',
    '1/2 كاوكاو',
    'الشعرية فيرميسيل',
    'المفلقّة الشعير أو القمح',
    'النافع والحلبة وحبة حلاوة 5 دراهم',
    'خنشة التيد Ariel',
    'كنور الزعفران السمن',
    'نصف كيلو دشيشة الحريرة',
    '1 البيض',
    'باكية كنور بقري',
    '1 باكية خميرة حبوب',
    'Les pâtes نوعان',
    '2 كيلو سنيدة',
    'كونفيتير فريز',
    'حك الزبدة ليليا كبيرة',
    'باكيات الزبدة ماركرين',
    '2 باكيات خمارات حمرين',
    '2 باكيات خمارات بيضين',
    '2 باكيات الكاكاو',
    '1/4 زبيب',
    '5 دراهم مسكة حرة',
    '1/4 زريعة الكتان',
    '1/4 سكر كلاصي',
    '1/4 غرام حبة حلاوة',
    '1/2 الجنجلان',
  ];

  await runShoppingTransaction(async transaction => {
    await transaction.execAsync('CREATE TABLE IF NOT EXISTS shopping_migrations (name TEXT PRIMARY KEY)');
    const migration = 'darija-grocery-template';
    const completed = await transaction.getFirstAsync('SELECT name FROM shopping_migrations WHERE name = ?', [migration]);
    if (completed) return;

    const now = new Date().toISOString();
    const result = await transaction.runAsync(
      'INSERT INTO shopping_templates (id, name, icon, color, itemsCount, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
      [templateId, 'لائحة التقضية', '🛒', '#10B981', items.length, now, now]
    );
    if (result.changes > 0) {
      for (const [order, text] of items.entries()) {
        await transaction.runAsync(
          'INSERT INTO template_items (id, templateId, text, `order`) VALUES (?, ?, ?, ?)',
          [`${templateId}_${order}`, templateId, text, order]
        );
      }
    }
    await transaction.runAsync('INSERT INTO shopping_migrations (name) VALUES (?)', [migration]);
  });
};

// Default categories (using fixed names instead of translations during init)
const getDefaultCategories = (): Omit<ShoppingCategory, 'id'>[] => [
  { name: 'Fruits & Légumes', icon: '🥬', color: '#10B981', order: 0 },
  { name: 'Viande & Poisson', icon: '🍖', color: '#EF4444', order: 1 },
  { name: 'Produits Laitiers', icon: '🥛', color: '#3B82F6', order: 2 },
  { name: 'Boulangerie', icon: '🍞', color: '#F59E0B', order: 3 },
  { name: 'Épicerie', icon: '🥫', color: '#8B5CF6', order: 4 },
  { name: 'Surgelés', icon: '❄️', color: '#06B6D4', order: 5 },
  { name: 'Boissons', icon: '🥤', color: '#EC4899', order: 6 },
  { name: 'Hygiène', icon: '🧴', color: '#14B8A6', order: 7 },
  { name: 'Entretien', icon: '🧹', color: '#6B7280', order: 8 },
  { name: 'Autres', icon: '📦', color: '#64748B', order: 9 },
];

// Check if column exists in table
const checkColumnExists = async (db: SQLite.SQLiteDatabase, tableName: string, columnName: string): Promise<boolean> => {
  try {
    const result = await db.getAllAsync<{ name: string }>(
      `PRAGMA table_info(${tableName})`
    );
    return result.some(col => col.name === columnName);
  } catch (error) {
    return false;
  }
};

// Initialize database
export const initDatabase = async (): Promise<void> => {
  try {
    if (db) {
      console.log('✅ Shopping database already initialized');
      return;
    }
    
    console.log('🔄 Opening shopping database...');
    db = await SQLite.openDatabaseAsync(DATABASE_NAME);
    
    if (!db) {
      throw new Error('Failed to open database');
    }
    
    console.log('✅ Shopping database opened');
    
    // Test database connection
    try {
      await db.execAsync('PRAGMA journal_mode = WAL;');
      console.log('✅ Database connection verified');
    } catch (testError) {
      console.error('❌ Database connection test failed:', testError);
      throw new Error('Database connection failed');
    }
    
    // Create tables
    console.log('🔄 Creating shopping tables...');
    await db.execAsync(`
      
      CREATE TABLE IF NOT EXISTS shopping_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        itemsCount INTEGER DEFAULT 0,
        completedCount INTEGER DEFAULT 0,
        color TEXT NOT NULL,
        budget REAL,
        totalPrice REAL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      
      CREATE TABLE IF NOT EXISTS shopping_categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        \`order\` INTEGER DEFAULT 0
      );
      
      CREATE TABLE IF NOT EXISTS shopping_items (
        id TEXT PRIMARY KEY,
        listId TEXT NOT NULL,
        text TEXT NOT NULL,
        checked INTEGER DEFAULT 0,
        categoryId TEXT,
        price REAL,
        quantity INTEGER DEFAULT 1,
        \`order\` INTEGER DEFAULT 0,
        createdAt TEXT NOT NULL,
        FOREIGN KEY (listId) REFERENCES shopping_lists(id) ON DELETE CASCADE,
        FOREIGN KEY (categoryId) REFERENCES shopping_categories(id) ON DELETE SET NULL
      );
      
      CREATE TABLE IF NOT EXISTS shopping_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT NOT NULL,
        color TEXT NOT NULL,
        itemsCount INTEGER DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      
      CREATE TABLE IF NOT EXISTS template_items (
        id TEXT PRIMARY KEY,
        templateId TEXT NOT NULL,
        text TEXT NOT NULL,
        categoryId TEXT,
        \`order\` INTEGER DEFAULT 0,
        FOREIGN KEY (templateId) REFERENCES shopping_templates(id) ON DELETE CASCADE,
        FOREIGN KEY (categoryId) REFERENCES shopping_categories(id) ON DELETE SET NULL
      );
      
      CREATE TABLE IF NOT EXISTS item_history (
        id TEXT PRIMARY KEY,
        text TEXT NOT NULL,
        categoryId TEXT,
        purchaseCount INTEGER DEFAULT 1,
        lastPurchased TEXT NOT NULL,
        totalPrice REAL DEFAULT 0,
        FOREIGN KEY (categoryId) REFERENCES shopping_categories(id) ON DELETE SET NULL
      );
      
      CREATE INDEX IF NOT EXISTS idx_items_listId ON shopping_items(listId);
      CREATE INDEX IF NOT EXISTS idx_items_order ON shopping_items(\`order\`);
      CREATE INDEX IF NOT EXISTS idx_items_categoryId ON shopping_items(categoryId);
      CREATE INDEX IF NOT EXISTS idx_template_items_templateId ON template_items(templateId);
      CREATE INDEX IF NOT EXISTS idx_template_items_order ON template_items(\`order\`);
      CREATE INDEX IF NOT EXISTS idx_history_text ON item_history(text);
      CREATE INDEX IF NOT EXISTS idx_history_lastPurchased ON item_history(lastPurchased);
    `);
    console.log('✅ Shopping tables created');
    
    // Migration: Add categoryId column if it doesn't exist
    const hasCategoryId = await checkColumnExists(db, 'shopping_items', 'categoryId');
    if (!hasCategoryId) {
      console.log('🔄 Migrating shopping_items table: adding categoryId column...');
      await db.execAsync(`
        ALTER TABLE shopping_items ADD COLUMN categoryId TEXT;
        CREATE INDEX IF NOT EXISTS idx_items_categoryId ON shopping_items(categoryId);
      `);
      console.log('✅ Migration complete');
    }

    // Migration: Add price and quantity columns to shopping_items
    const hasPrice = await checkColumnExists(db, 'shopping_items', 'price');
    if (!hasPrice) {
      console.log('🔄 Migrating shopping_items table: adding price and quantity columns...');
      await db.execAsync(`
        ALTER TABLE shopping_items ADD COLUMN price REAL;
        ALTER TABLE shopping_items ADD COLUMN quantity INTEGER DEFAULT 1;
      `);
      console.log('✅ Price migration complete');
    }

    // Migration: Add budget and totalPrice columns to shopping_lists
    const hasBudget = await checkColumnExists(db, 'shopping_lists', 'budget');
    if (!hasBudget) {
      console.log('🔄 Migrating shopping_lists table: adding budget and totalPrice columns...');
      await db.execAsync(`
        ALTER TABLE shopping_lists ADD COLUMN budget REAL;
        ALTER TABLE shopping_lists ADD COLUMN totalPrice REAL DEFAULT 0;
      `);
      console.log('✅ Budget migration complete');
    }
    
    // Migration: Update default category and template names to current language
    console.log('🔄 Updating default categories and templates translations...');
    try {
      const defaultCategories = getDefaultCategories();
      const categoryMapping: { [key: string]: string } = {
        '🥬': defaultCategories[0].name,
        '🍖': defaultCategories[1].name,
        '🥛': defaultCategories[2].name,
        '🍞': defaultCategories[3].name,
        '🥫': defaultCategories[4].name,
        '❄️': defaultCategories[5].name,
        '🥤': defaultCategories[6].name,
        '🧴': defaultCategories[7].name,
        '🧹': defaultCategories[8].name,
        '📦': defaultCategories[9].name,
      };
      
      // Update categories by icon (since default categories have unique icons)
      // Only update if the new name is different from the current one
      for (const [icon, name] of Object.entries(categoryMapping)) {
        const existing = await db.getFirstAsync<ShoppingCategory>(
          'SELECT * FROM shopping_categories WHERE icon = ?',
          [icon]
        );
        
        if (existing && existing.name !== name) {
          await db.runAsync(
            'UPDATE shopping_categories SET name = ? WHERE icon = ? AND id = ?',
            [name, icon, existing.id]
          );
        }
      }
    } catch (error) {
      console.log('⚠️ Translation update skipped (categories may already be up to date)');
    }
    
    // Removed template translation updates to avoid i18n initialization issues
    console.log('✅ Database initialization complete');
    
    // Seed default categories if table is empty
    const existingCategories = await db.getAllAsync<ShoppingCategory>(
      'SELECT * FROM shopping_categories'
    );
    
    if (existingCategories.length === 0) {
      console.log('📦 Seeding default categories...');
      const defaultCategories = getDefaultCategories();
      for (const category of defaultCategories) {
        await db.runAsync(
          `INSERT INTO shopping_categories (id, name, icon, color, \`order\`)
           VALUES (?, ?, ?, ?, ?)`,
          [Date.now().toString() + Math.random(), category.name, category.icon, category.color, category.order]
        );
      }
      console.log('✅ Default categories seeded');
    }
    
    // Seed default templates if table is empty
    const existingTemplates = await db.getAllAsync<ShoppingTemplate>(
      'SELECT * FROM shopping_templates'
    );
    
    if (existingTemplates.length === 0) {
      console.log('📋 Seeding default templates...');
      const now = new Date().toISOString();
      
      // Template 1: Weekly Groceries
      const template1Id = Date.now().toString();
      await db.runAsync(
        `INSERT INTO shopping_templates (id, name, icon, color, itemsCount, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [template1Id, 'Courses Hebdomadaires', '🛒', '#3B82F6', 15, now, now]
      );
      
      const weeklyItems = [
        { text: 'Pain', categoryId: 3 },
        { text: 'Lait', categoryId: 2 },
        { text: 'Œufs', categoryId: 2 },
        { text: 'Fruits frais', categoryId: 0 },
        { text: 'Légumes', categoryId: 0 },
        { text: 'Viande/Poisson', categoryId: 1 },
        { text: 'Pâtes/Riz', categoryId: 4 },
        { text: 'Café/Thé', categoryId: 6 },
        { text: 'Fromage', categoryId: 2 },
        { text: 'Yaourts', categoryId: 2 },
        { text: 'Eau', categoryId: 6 },
        { text: 'Huile/Condiments', categoryId: 4 },
        { text: 'Papier toilette', categoryId: 8 },
        { text: 'Savon', categoryId: 7 },
        { text: 'Éponges', categoryId: 8 },
      ];
      
      // Template 2: Party/Appetizers
      const template2Id = (Date.now() + 1).toString();
      await db.runAsync(
        `INSERT INTO shopping_templates (id, name, icon, color, itemsCount, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [template2Id, 'Soirée/Apéro', '🎉', '#EC4899', 10, now, now]
      );
      
      const partyItems = [
        { text: 'Chips', categoryId: 4 },
        { text: 'Cacahuètes', categoryId: 4 },
        { text: 'Sodas', categoryId: 6 },
        { text: 'Jus de fruits', categoryId: 6 },
        { text: 'Fromages variés', categoryId: 2 },
        { text: 'Charcuterie', categoryId: 1 },
        { text: 'Pain crackers', categoryId: 3 },
        { text: 'Tomates cerises', categoryId: 0 },
        { text: 'Olives', categoryId: 4 },
        { text: 'Gâteaux apéritif', categoryId: 4 },
      ];
      
      // Template 3: Breakfast
      const template3Id = (Date.now() + 2).toString();
      await db.runAsync(
        `INSERT INTO shopping_templates (id, name, icon, color, itemsCount, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [template3Id, 'Petit Déjeuner', '☕', '#F59E0B', 8, now, now]
      );
      
      const breakfastItems = [
        { text: 'Pain/Viennoiseries', categoryId: 3 },
        { text: 'Beurre', categoryId: 2 },
        { text: 'Confiture', categoryId: 4 },
        { text: 'Céréales', categoryId: 4 },
        { text: 'Lait', categoryId: 2 },
        { text: 'Jus d\'orange', categoryId: 6 },
        { text: 'Café', categoryId: 6 },
        { text: 'Fruits frais', categoryId: 0 },
      ];
      
      // Get category IDs
      const categories = await db.getAllAsync<ShoppingCategory>(
        'SELECT * FROM shopping_categories ORDER BY \`order\` ASC'
      );
      
      // Insert template items
      let order = 0;
      for (const item of weeklyItems) {
        const catId = categories[item.categoryId]?.id;
        await db.runAsync(
          `INSERT INTO template_items (id, templateId, text, categoryId, \`order\`)
           VALUES (?, ?, ?, ?, ?)`,
          [(Date.now() + order).toString(), template1Id, item.text, catId || null, order++]
        );
      }
      
      order = 0;
      for (const item of partyItems) {
        const catId = categories[item.categoryId]?.id;
        await db.runAsync(
          `INSERT INTO template_items (id, templateId, text, categoryId, \`order\`)
           VALUES (?, ?, ?, ?, ?)`,
          [(Date.now() + 1000 + order).toString(), template2Id, item.text, catId || null, order++]
        );
      }
      
      order = 0;
      for (const item of breakfastItems) {
        const catId = categories[item.categoryId]?.id;
        await db.runAsync(
          `INSERT INTO template_items (id, templateId, text, categoryId, \`order\`)
           VALUES (?, ?, ?, ?, ?)`,
          [(Date.now() + 2000 + order).toString(), template3Id, item.text, catId || null, order++]
        );
      }
      
      console.log('✅ Default templates seeded');
    }
    
    await installGroceryTemplate();
    console.log('✅ Shopping database initialized successfully');
  } catch (error) {
    console.error('❌ Error initializing shopping database:', error);
    console.error('Error details:', JSON.stringify(error, null, 2));
    db = null; // Reset db on error
    throw error;
  }
};

// ============= LISTS =============

export const getAllLists = async (): Promise<ShoppingList[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingList>(
      'SELECT * FROM shopping_lists ORDER BY updatedAt DESC'
    );
    return result;
  } catch (error) {
    console.error('Error getting all lists:', error);
    throw error;
  }
};

export const getListById = async (id: string): Promise<ShoppingList | null> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getFirstAsync<ShoppingList>(
      'SELECT * FROM shopping_lists WHERE id = ?',
      [id]
    );
    return result || null;
  } catch (error) {
    console.error('Error getting list by id:', error);
    throw error;
  }
};

export const insertList = async (list: Omit<ShoppingList, 'id' | 'createdAt' | 'updatedAt'>): Promise<ShoppingList> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const id = generateId('list_');
    const now = new Date().toISOString();
    
    await db.runAsync(
      `INSERT INTO shopping_lists (id, name, itemsCount, completedCount, color, budget, totalPrice, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, list.name, list.itemsCount, list.completedCount, list.color, list.budget || null, list.totalPrice || 0, now, now]
    );
    
    return {
      id,
      ...list,
      totalPrice: list.totalPrice || 0,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    console.error('Error inserting list:', error);
    throw error;
  }
};

type NewListItem = Pick<ShoppingItem, 'text' | 'checked' | 'categoryId' | 'price' | 'quantity'>;

export const insertListWithItems = async (
  list: Pick<ShoppingList, 'name' | 'color' | 'budget'>,
  items: readonly NewListItem[],
): Promise<ShoppingList> => {
  if (!db) throw new Error('Database not initialized');
  const now = new Date().toISOString();
  const result: ShoppingList = {
    ...list,
    id: generateId('list_'),
    itemsCount: items.length,
    completedCount: items.filter(item => item.checked === 1).length,
    totalPrice: items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0),
    createdAt: now,
    updatedAt: now,
  };

  await runShoppingTransaction(async transaction => {
    await transaction.runAsync(
      `INSERT INTO shopping_lists (id, name, color, budget, itemsCount, completedCount, totalPrice, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [result.id, result.name, result.color, result.budget ?? null, result.itemsCount, result.completedCount, result.totalPrice, now, now],
    );
    const categories = await transaction.getAllAsync<{ id: string }>('SELECT id FROM shopping_categories');
    const validCategories = new Set(categories.map(category => category.id));
    for (const [order, item] of items.entries()) {
      await transaction.runAsync(
        `INSERT INTO shopping_items (id, listId, text, checked, categoryId, price, quantity, \`order\`, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [generateId('item_'), result.id, item.text, item.checked,
          item.categoryId && validCategories.has(item.categoryId) ? item.categoryId : null,
          item.price ?? null, item.quantity, order, now],
      );
    }
  });
  return result;
};

export const updateList = async (id: string, updates: Partial<ShoppingList>): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const setClauses: string[] = [];
    const values: any[] = [];
    
    if (updates.name !== undefined) {
      setClauses.push('name = ?');
      values.push(updates.name);
    }
    if (updates.itemsCount !== undefined) {
      setClauses.push('itemsCount = ?');
      values.push(updates.itemsCount);
    }
    if (updates.completedCount !== undefined) {
      setClauses.push('completedCount = ?');
      values.push(updates.completedCount);
    }
    if (updates.color !== undefined) {
      setClauses.push('color = ?');
      values.push(updates.color);
    }
    if (updates.budget !== undefined) {
      setClauses.push('budget = ?');
      values.push(updates.budget);
    }
    if (updates.totalPrice !== undefined) {
      setClauses.push('totalPrice = ?');
      values.push(updates.totalPrice);
    }
    
    setClauses.push('updatedAt = ?');
    values.push(new Date().toISOString());
    values.push(id);
    
    await db.runAsync(
      `UPDATE shopping_lists SET ${setClauses.join(', ')} WHERE id = ?`,
      values
    );
  } catch (error) {
    console.error('Error updating list:', error);
    throw error;
  }
};

export const deleteList = async (id: string): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    await runShoppingTransaction(async transaction => {
      await transaction.runAsync('DELETE FROM shopping_items WHERE listId = ?', [id]);
      await transaction.runAsync('DELETE FROM shopping_lists WHERE id = ?', [id]);
    });
  } catch (error) {
    console.error('Error deleting list:', error);
    throw error;
  }
};

// ============= ITEMS =============

export const getItemsByListId = async (listId: string): Promise<ShoppingItem[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingItem>(
      'SELECT * FROM shopping_items WHERE listId = ? ORDER BY `order` ASC',
      [listId]
    );
    return result;
  } catch (error) {
    console.error('Error getting items by list id:', error);
    throw error;
  }
};

export const insertItem = async (item: Omit<ShoppingItem, 'id' | 'createdAt' | 'order'>): Promise<ShoppingItem> => {
  if (!db) throw new Error('Database not initialized');

  const id = generateId('item_');
  const createdAt = new Date().toISOString();
  const quantity = item.quantity ?? 1;
  let order = 0;
  await runShoppingTransaction(async transaction => {
    const current = await transaction.getFirstAsync<{ maxOrder: number | null }>(
      'SELECT MAX(`order`) AS maxOrder FROM shopping_items WHERE listId = ?', [item.listId]
    );
    order = (current?.maxOrder ?? -1) + 1;
    await transaction.runAsync(
      'INSERT INTO shopping_items (id, listId, text, checked, categoryId, price, quantity, `order`, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, item.listId, item.text, item.checked, item.categoryId ?? null, item.price ?? null, quantity, order, createdAt],
    );
    await updateListSummary(transaction, item.listId);
  });
  return { ...item, id, createdAt, quantity, order };
};

export const updateItem = async (id: string, updates: Partial<ShoppingItem>): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  const fields = ['text', 'checked', 'categoryId', 'order', 'price', 'quantity'] as const;
  const changes = fields.filter(field => updates[field] !== undefined);
  if (!changes.length) return;

  await runShoppingTransaction(async transaction => {
    const previous = await transaction.getFirstAsync<ShoppingItem>('SELECT * FROM shopping_items WHERE id = ?', [id]);
    if (!previous) return;
    const assignments = changes.map(field => field === 'order' ? '`order` = ?' : field + ' = ?');
    await transaction.runAsync(
      `UPDATE shopping_items SET ${assignments.join(', ')} WHERE id = ?`,
      [...changes.map(field => updates[field] ?? null), id],
    );
    if (updates.checked !== undefined || updates.price !== undefined || updates.quantity !== undefined) {
      await updateListSummary(transaction, previous.listId);
    }
    if (previous.checked !== 1 && updates.checked === 1) {
      await addToHistory(transaction, { ...previous, ...updates });
    }
  });
};

export const deleteItem = async (id: string): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  await runShoppingTransaction(async transaction => {
    const item = await transaction.getFirstAsync<Pick<ShoppingItem, 'listId' | 'order'>>(
      'SELECT listId, `order` FROM shopping_items WHERE id = ?', [id]
    );
    if (!item) return;
    await transaction.runAsync('DELETE FROM shopping_items WHERE id = ?', [id]);
    await transaction.runAsync(
      'UPDATE shopping_items SET `order` = `order` - 1 WHERE listId = ? AND `order` > ?', [item.listId, item.order],
    );
    await updateListSummary(transaction, item.listId);
  });
};

export const reorderItems = async (listId: string, itemIds: string[]): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    await runShoppingTransaction(async transaction => {
      for (let i = 0; i < itemIds.length; i++) {
        await transaction.runAsync(
          'UPDATE shopping_items SET `order` = ? WHERE id = ? AND listId = ?',
          [i, itemIds[i], listId]
        );
      }
    });
  } catch (error) {
    console.error('Error reordering items:', error);
    throw error;
  }
};

export const clearCompletedItems = async (listId: string): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  await runShoppingTransaction(async transaction => {
    await transaction.runAsync('DELETE FROM shopping_items WHERE listId = ? AND checked = 1', [listId]);
    const remaining = await transaction.getAllAsync<{ id: string }>(
      'SELECT id FROM shopping_items WHERE listId = ? ORDER BY `order`, id', [listId]
    );
    for (const [order, item] of remaining.entries()) {
      await transaction.runAsync('UPDATE shopping_items SET `order` = ? WHERE id = ?', [order, item.id]);
    }
    await updateListSummary(transaction, listId);
  });
};

// ============= CATEGORIES =============

export const getAllCategories = async (): Promise<ShoppingCategory[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingCategory>(
      'SELECT * FROM shopping_categories ORDER BY `order` ASC'
    );
    return result;
  } catch (error) {
    console.error('Error getting all categories:', error);
    throw error;
  }
};

export const getCategoryById = async (id: string): Promise<ShoppingCategory | null> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getFirstAsync<ShoppingCategory>(
      'SELECT * FROM shopping_categories WHERE id = ?',
      [id]
    );
    return result || null;
  } catch (error) {
    console.error('Error getting category by id:', error);
    throw error;
  }
};

export const insertCategory = async (category: Omit<ShoppingCategory, 'id'>): Promise<ShoppingCategory> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const id = Date.now().toString();
    
    await db.runAsync(
      `INSERT INTO shopping_categories (id, name, icon, color, \`order\`)
       VALUES (?, ?, ?, ?, ?)`,
      [id, category.name, category.icon, category.color, category.order]
    );
    
    return { id, ...category };
  } catch (error) {
    console.error('Error inserting category:', error);
    throw error;
  }
};

export const updateCategory = async (id: string, updates: Partial<ShoppingCategory>): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const setClauses: string[] = [];
    const values: any[] = [];
    
    if (updates.name !== undefined) {
      setClauses.push('name = ?');
      values.push(updates.name);
    }
    if (updates.icon !== undefined) {
      setClauses.push('icon = ?');
      values.push(updates.icon);
    }
    if (updates.color !== undefined) {
      setClauses.push('color = ?');
      values.push(updates.color);
    }
    if (updates.order !== undefined) {
      setClauses.push('`order` = ?');
      values.push(updates.order);
    }
    
    values.push(id);
    
    await db.runAsync(
      `UPDATE shopping_categories SET ${setClauses.join(', ')} WHERE id = ?`,
      values
    );
  } catch (error) {
    console.error('Error updating category:', error);
    throw error;
  }
};

export const deleteCategory = async (id: string): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    await runShoppingTransaction(async transaction => {
      await transaction.runAsync('UPDATE shopping_items SET categoryId = NULL WHERE categoryId = ?', [id]);
      await transaction.runAsync('UPDATE template_items SET categoryId = NULL WHERE categoryId = ?', [id]);
      await transaction.runAsync('UPDATE item_history SET categoryId = NULL WHERE categoryId = ?', [id]);
      await transaction.runAsync('DELETE FROM shopping_categories WHERE id = ?', [id]);
    });
  } catch (error) {
    console.error('Error deleting category:', error);
    throw error;
  }
};

export const getItemsByCategory = async (listId: string, categoryId: string): Promise<ShoppingItem[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingItem>(
      'SELECT * FROM shopping_items WHERE listId = ? AND categoryId = ? ORDER BY `order` ASC',
      [listId, categoryId]
    );
    return result;
  } catch (error) {
    console.error('Error getting items by category:', error);
    throw error;
  }
};

export const getItemsWithoutCategory = async (listId: string): Promise<ShoppingItem[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingItem>(
      'SELECT * FROM shopping_items WHERE listId = ? AND categoryId IS NULL ORDER BY `order` ASC',
      [listId]
    );
    return result;
  } catch (error) {
    console.error('Error getting items without category:', error);
    throw error;
  }
};

// ============= UTILITIES =============

const updateListSummary = async (transaction: SQLite.SQLiteDatabase, listId: string): Promise<void> => {
  const counts = await transaction.getFirstAsync<{ total: number; completed: number; price: number }>(
    `SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN checked = 1 THEN 1 ELSE 0 END), 0) AS completed,
      COALESCE(SUM(COALESCE(price, 0) * COALESCE(quantity, 1)), 0) AS price
      FROM shopping_items WHERE listId = ?`, [listId]
  );
  if (!counts) throw new Error('Unable to calculate shopping list totals');
  await transaction.runAsync(
    'UPDATE shopping_lists SET itemsCount = ?, completedCount = ?, totalPrice = ?, updatedAt = ? WHERE id = ?',
    [counts.total, counts.completed, counts.price, new Date().toISOString(), listId],
  );
};

export const clearAllData = async (): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    await runShoppingTransaction(transaction =>
      transaction.execAsync('DELETE FROM shopping_items; DELETE FROM shopping_lists;')
    );
    console.log('✅ All shopping data cleared');
  } catch (error) {
    console.error('Error clearing all data:', error);
    throw error;
  }
};

// ============= HISTORY =============

const addToHistory = async (transaction: SQLite.SQLiteDatabase, item: ShoppingItem): Promise<void> => {
  const existing = await transaction.getFirstAsync<ItemHistory & { totalPrice: number }>(
    'SELECT * FROM item_history WHERE LOWER(text) = LOWER(?)', [item.text]
  );
  const now = new Date().toISOString();
  if (existing) {
    await transaction.runAsync(
      'UPDATE item_history SET purchaseCount = ?, lastPurchased = ?, totalPrice = ?, categoryId = ? WHERE id = ?',
      [existing.purchaseCount + 1, now, (existing.totalPrice ?? 0) + (item.price ?? 0),
        item.categoryId ?? existing.categoryId ?? null, existing.id],
    );
  } else {
    await transaction.runAsync(
      'INSERT INTO item_history (id, text, categoryId, purchaseCount, lastPurchased, totalPrice) VALUES (?, ?, ?, ?, ?, ?)',
      [generateId('history_'), item.text, item.categoryId ?? null, 1, now, item.price ?? 0],
    );
  }
};

export const getFrequentItems = async (limit: number = 20): Promise<ItemSuggestion[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<any>(
      `SELECT 
        text,
        categoryId,
        CASE WHEN totalPrice > 0 THEN totalPrice / purchaseCount ELSE NULL END as avgPrice,
        purchaseCount as frequency
       FROM item_history 
       ORDER BY purchaseCount DESC, lastPurchased DESC
       LIMIT ?`,
      [limit]
    );
    return result;
  } catch (error) {
    console.error('Error getting frequent items:', error);
    return [];
  }
};

export const getRecentItems = async (limit: number = 10): Promise<ItemSuggestion[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<any>(
      `SELECT 
        text,
        categoryId,
        CASE WHEN totalPrice > 0 THEN totalPrice / purchaseCount ELSE NULL END as avgPrice,
        purchaseCount as frequency
       FROM item_history 
       ORDER BY lastPurchased DESC
       LIMIT ?`,
      [limit]
    );
    return result;
  } catch (error) {
    console.error('Error getting recent items:', error);
    return [];
  }
};

export const getSuggestionsByCategory = async (categoryId: string, limit: number = 10): Promise<ItemSuggestion[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<any>(
      `SELECT 
        text,
        categoryId,
        CASE WHEN totalPrice > 0 THEN totalPrice / purchaseCount ELSE NULL END as avgPrice,
        purchaseCount as frequency
       FROM item_history 
       WHERE categoryId = ?
       ORDER BY purchaseCount DESC
       LIMIT ?`,
      [categoryId, limit]
    );
    return result;
  } catch (error) {
    console.error('Error getting suggestions by category:', error);
    return [];
  }
};

export const searchHistory = async (query: string, limit: number = 10): Promise<ItemSuggestion[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<any>(
      `SELECT 
        text,
        categoryId,
        CASE WHEN totalPrice > 0 THEN totalPrice / purchaseCount ELSE NULL END as avgPrice,
        purchaseCount as frequency
       FROM item_history 
       WHERE LOWER(text) LIKE LOWER(?)
       ORDER BY purchaseCount DESC
       LIMIT ?`,
      [`%${query}%`, limit]
    );
    return result;
  } catch (error) {
    console.error('Error searching history:', error);
    return [];
  }
};

// ============= TEMPLATES =============

export const getAllTemplates = async (): Promise<ShoppingTemplate[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<ShoppingTemplate>(
      'SELECT * FROM shopping_templates ORDER BY updatedAt DESC'
    );
    return result;
  } catch (error) {
    console.error('Error getting all templates:', error);
    throw error;
  }
};

export const getTemplateById = async (id: string): Promise<ShoppingTemplate | null> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getFirstAsync<ShoppingTemplate>(
      'SELECT * FROM shopping_templates WHERE id = ?',
      [id]
    );
    return result || null;
  } catch (error) {
    console.error('Error getting template by id:', error);
    throw error;
  }
};

export const getTemplateItems = async (templateId: string): Promise<TemplateItem[]> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const result = await db.getAllAsync<TemplateItem>(
      'SELECT * FROM template_items WHERE templateId = ? ORDER BY `order` ASC',
      [templateId]
    );
    return result;
  } catch (error) {
    console.error('Error getting template items:', error);
    throw error;
  }
};

export const insertTemplate = async (
  template: Omit<ShoppingTemplate, 'id' | 'createdAt' | 'updatedAt'>,
  items: Omit<TemplateItem, 'id' | 'templateId' | 'order'>[]
): Promise<ShoppingTemplate> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const id = generateId('template_');
    const now = new Date().toISOString();

    await runShoppingTransaction(async transaction => {
      await transaction.runAsync(
        `INSERT INTO shopping_templates (id, name, icon, color, itemsCount, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, template.name, template.icon, template.color, items.length, now, now]
      );
      for (const [order, item] of items.entries()) {
        await transaction.runAsync(
          'INSERT INTO template_items (id, templateId, text, categoryId, `order`) VALUES (?, ?, ?, ?, ?)',
          [generateId('template_item_'), id, item.text, item.categoryId ?? null, order]
        );
      }
    });

    return {
      id,
      ...template,
      itemsCount: items.length,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    console.error('Error inserting template:', error);
    throw error;
  }
};

export const updateTemplate = async (id: string, updates: Partial<ShoppingTemplate>): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    const setClauses: string[] = [];
    const values: any[] = [];
    
    if (updates.name !== undefined) {
      setClauses.push('name = ?');
      values.push(updates.name);
    }
    if (updates.icon !== undefined) {
      setClauses.push('icon = ?');
      values.push(updates.icon);
    }
    if (updates.color !== undefined) {
      setClauses.push('color = ?');
      values.push(updates.color);
    }
    if (updates.itemsCount !== undefined) {
      setClauses.push('itemsCount = ?');
      values.push(updates.itemsCount);
    }
    
    setClauses.push('updatedAt = ?');
    values.push(new Date().toISOString());
    values.push(id);
    
    await db.runAsync(
      `UPDATE shopping_templates SET ${setClauses.join(', ')} WHERE id = ?`,
      values
    );
  } catch (error) {
    console.error('Error updating template:', error);
    throw error;
  }
};

export const deleteTemplate = async (id: string): Promise<void> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    await db.runAsync('DELETE FROM template_items WHERE templateId = ?', [id]);
    await db.runAsync('DELETE FROM shopping_templates WHERE id = ?', [id]);
  } catch (error) {
    console.error('Error deleting template:', error);
    throw error;
  }
};

export const createListFromTemplate = async (templateId: string): Promise<ShoppingList> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    // Get template
    const template = await getTemplateById(templateId);
    if (!template) throw new Error('Template not found');
    
    const items = await getTemplateItems(templateId);
    return await insertListWithItems({ name: shoppingTemplateLabel(template), color: template.color }, items.map(item => ({
      text: shoppingTemplateItemLabel(template, item.text),
      checked: 0,
      categoryId: item.categoryId,
      quantity: 1,
    })));
  } catch (error) {
    console.error('Error creating list from template:', error);
    throw error;
  }
};

export const saveListAsTemplate = async (
  listId: string,
  templateName: string,
  icon: string,
  color: string
): Promise<ShoppingTemplate> => {
  if (!db) throw new Error('Database not initialized');
  
  try {
    // Get list items
    const items = await getItemsByListId(listId);
    
    // Create template items (without checked status)
    const templateItems = items.map(item => ({
      text: item.text,
      categoryId: item.categoryId,
    }));
    
    return await insertTemplate(
      { name: templateName, icon, color, itemsCount: items.length },
      templateItems
    );
  } catch (error) {
    console.error('Error saving list as template:', error);
    throw error;
  }
};

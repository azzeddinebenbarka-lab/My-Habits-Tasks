import * as ShoppingDB from './shoppingDatabase';
import * as ShoppingStorage from './shoppingListStorage';

/**
 * Migrate data from AsyncStorage to SQLite
 * This should be run once on app startup
 */
export const migrateShoppingData = async (): Promise<void> => {
  try {
    console.log('🔄 Starting shopping data migration...');
    
    // Note: Database should already be initialized by App.tsx before calling this
    // Check if migration is needed (if SQLite is empty but AsyncStorage has data)
    const existingLists = await ShoppingDB.getAllLists();
    
    if (existingLists.length > 0) {
      console.log('✅ SQLite already has data, skipping migration');
      return;
    }
    
    // Load data from AsyncStorage
    const lists = await ShoppingStorage.loadShoppingLists();
    
    if (lists.length === 0) {
      console.log('ℹ️ No data to migrate from AsyncStorage');
      return;
    }
    
    console.log(`📦 Found ${lists.length} lists to migrate from AsyncStorage`);
    
    // Migrate lists
    for (const list of lists) {
      await ShoppingDB.insertList({
        name: list.name,
        itemsCount: list.itemsCount,
        completedCount: list.completedCount,
        color: list.color,
        totalPrice: 0,
      });
      
      // Migrate items for this list
      const items = await ShoppingStorage.loadShoppingItems(list.id);
      console.log(`  📝 Migrating ${items.length} items for "${list.name}"`);
      
      for (const item of items) {
        await ShoppingDB.insertItem({
          listId: list.id,
          text: item.text,
          checked: item.checked ? 1 : 0,
          categoryId: undefined, // Old items don't have categories
          quantity: 1, // Default quantity
        });
      }
    }
    
    console.log('✅ Shopping data migration completed successfully!');
    
    // Optional: Clear AsyncStorage after successful migration
    // await ShoppingStorage.clearAllData();
    // console.log('🧹 Cleared AsyncStorage data');
    
  } catch (error) {
    console.error('❌ Error during shopping data migration:', error);
    throw error;
  }
};

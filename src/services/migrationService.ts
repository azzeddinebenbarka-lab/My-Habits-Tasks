import { migrateLegacyShoppingData } from './shoppingDatabase';
import { readLegacyShoppingData } from './shoppingListStorage';

export const migrateShoppingData = async (): Promise<void> => {
  const { lists, items } = await readLegacyShoppingData();
  if (lists.length > 0 || items.length > 0) {
    await migrateLegacyShoppingData(lists, items);
  }
};

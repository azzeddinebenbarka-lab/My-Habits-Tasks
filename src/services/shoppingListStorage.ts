import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@shopping_lists';
const ITEMS_STORAGE_KEY = '@shopping_items';

export interface ShoppingList {
  id: string;
  name: string;
  itemsCount: number;
  completedCount: number;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingItem {
  id: string;
  listId: string;
  text: string;
  checked: boolean;
  order: number;
  createdAt: string;
}

export const readLegacyShoppingData = async (): Promise<{ lists: ShoppingList[]; items: ShoppingItem[] }> => {
  const values = new Map(await AsyncStorage.multiGet([STORAGE_KEY, ITEMS_STORAGE_KEY]));
  const lists: ShoppingList[] = JSON.parse(values.get(STORAGE_KEY) ?? '[]');
  const items: ShoppingItem[] = JSON.parse(values.get(ITEMS_STORAGE_KEY) ?? '[]');
  if (!Array.isArray(lists) || !Array.isArray(items)) {
    throw new Error('Invalid legacy shopping data');
  }
  return { lists, items };
};

// ============= LISTS =============

export const saveShoppingLists = async (lists: ShoppingList[]): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
  } catch (error) {
    console.error('Error saving shopping lists:', error);
    throw error;
  }
};

export const loadShoppingLists = async (): Promise<ShoppingList[]> => {
  try {
    const data = await AsyncStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error loading shopping lists:', error);
    return [];
  }
};

export const addShoppingList = async (list: Omit<ShoppingList, 'id' | 'createdAt' | 'updatedAt'>): Promise<ShoppingList> => {
  try {
    const lists = await loadShoppingLists();
    const newList: ShoppingList = {
      ...list,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    lists.push(newList);
    await saveShoppingLists(lists);
    return newList;
  } catch (error) {
    console.error('Error adding shopping list:', error);
    throw error;
  }
};

export const updateShoppingList = async (id: string, updates: Partial<ShoppingList>): Promise<void> => {
  try {
    const lists = await loadShoppingLists();
    const index = lists.findIndex(list => list.id === id);
    if (index !== -1) {
      lists[index] = {
        ...lists[index],
        ...updates,
        updatedAt: new Date().toISOString(),
      };
      await saveShoppingLists(lists);
    }
  } catch (error) {
    console.error('Error updating shopping list:', error);
    throw error;
  }
};

export const deleteShoppingList = async (id: string): Promise<void> => {
  try {
    const lists = await loadShoppingLists();
    const filteredLists = lists.filter(list => list.id !== id);
    await saveShoppingLists(filteredLists);
    
    // Delete all items from this list
    const items = await loadShoppingItems(id);
    const allItems = await loadAllShoppingItems();
    const filteredItems = allItems.filter(item => item.listId !== id);
    await AsyncStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(filteredItems));
  } catch (error) {
    console.error('Error deleting shopping list:', error);
    throw error;
  }
};

// ============= ITEMS =============

export const loadAllShoppingItems = async (): Promise<ShoppingItem[]> => {
  try {
    const data = await AsyncStorage.getItem(ITEMS_STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error loading all shopping items:', error);
    return [];
  }
};

export const loadShoppingItems = async (listId: string): Promise<ShoppingItem[]> => {
  try {
    const allItems = await loadAllShoppingItems();
    return allItems
      .filter(item => item.listId === listId)
      .sort((a, b) => a.order - b.order);
  } catch (error) {
    console.error('Error loading shopping items:', error);
    return [];
  }
};

export const saveShoppingItems = async (items: ShoppingItem[]): Promise<void> => {
  try {
    const allItems = await loadAllShoppingItems();
    
    // Remove old items for these lists and add new ones
    const listIds = [...new Set(items.map(item => item.listId))];
    const otherItems = allItems.filter(item => !listIds.includes(item.listId));
    const updatedItems = [...otherItems, ...items];
    
    await AsyncStorage.setItem(ITEMS_STORAGE_KEY, JSON.stringify(updatedItems));
  } catch (error) {
    console.error('Error saving shopping items:', error);
    throw error;
  }
};

export const addShoppingItem = async (item: Omit<ShoppingItem, 'id' | 'createdAt' | 'order'>): Promise<ShoppingItem> => {
  try {
    const items = await loadShoppingItems(item.listId);
    const newItem: ShoppingItem = {
      ...item,
      id: Date.now().toString(),
      order: items.length,
      createdAt: new Date().toISOString(),
    };
    
    items.push(newItem);
    await saveShoppingItems(items);
    
    // Update list counts
    await updateListCounts(item.listId);
    
    return newItem;
  } catch (error) {
    console.error('Error adding shopping item:', error);
    throw error;
  }
};

export const updateShoppingItem = async (id: string, listId: string, updates: Partial<ShoppingItem>): Promise<void> => {
  try {
    const items = await loadShoppingItems(listId);
    const index = items.findIndex(item => item.id === id);
    if (index !== -1) {
      items[index] = { ...items[index], ...updates };
      await saveShoppingItems(items);
      
      // Update list counts if checked status changed
      if ('checked' in updates) {
        await updateListCounts(listId);
      }
    }
  } catch (error) {
    console.error('Error updating shopping item:', error);
    throw error;
  }
};

export const deleteShoppingItem = async (id: string, listId: string): Promise<void> => {
  try {
    const items = await loadShoppingItems(listId);
    const filteredItems = items.filter(item => item.id !== id);
    
    // Reorder remaining items
    filteredItems.forEach((item, index) => {
      item.order = index;
    });
    
    await saveShoppingItems(filteredItems);
    await updateListCounts(listId);
  } catch (error) {
    console.error('Error deleting shopping item:', error);
    throw error;
  }
};

export const reorderShoppingItems = async (listId: string, items: ShoppingItem[]): Promise<void> => {
  try {
    // Update order property
    items.forEach((item, index) => {
      item.order = index;
    });
    await saveShoppingItems(items);
  } catch (error) {
    console.error('Error reordering shopping items:', error);
    throw error;
  }
};

export const clearCompletedItems = async (listId: string): Promise<void> => {
  try {
    const items = await loadShoppingItems(listId);
    const activeItems = items.filter(item => !item.checked);
    
    // Reorder remaining items
    activeItems.forEach((item, index) => {
      item.order = index;
    });
    
    await saveShoppingItems(activeItems);
    await updateListCounts(listId);
  } catch (error) {
    console.error('Error clearing completed items:', error);
    throw error;
  }
};

// ============= UTILITIES =============

export const updateListCounts = async (listId: string): Promise<void> => {
  try {
    const items = await loadShoppingItems(listId);
    const itemsCount = items.length;
    const completedCount = items.filter(item => item.checked).length;
    
    await updateShoppingList(listId, { itemsCount, completedCount });
  } catch (error) {
    console.error('Error updating list counts:', error);
    throw error;
  }
};

export const clearAllData = async (): Promise<void> => {
  try {
    await AsyncStorage.multiRemove([STORAGE_KEY, ITEMS_STORAGE_KEY]);
  } catch (error) {
    console.error('Error clearing all data:', error);
    throw error;
  }
};

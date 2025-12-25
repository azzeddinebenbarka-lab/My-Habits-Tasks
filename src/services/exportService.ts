import { Paths, File, Directory } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import * as ShoppingDB from './shoppingDatabase';

interface ExportData {
  version: string;
  exportDate: string;
  lists: ShoppingDB.ShoppingList[];
  items: ShoppingDB.ShoppingItem[];
  categories: ShoppingDB.ShoppingCategory[];
  templates: ShoppingDB.ShoppingTemplate[];
  templateItems: any[];
  history?: any[];
}

// Export all data to a JSON file
export const exportAllData = async (): Promise<boolean> => {
  try {
    const lists = await ShoppingDB.getAllLists();
    const items: ShoppingDB.ShoppingItem[] = [];
    for (const list of lists) {
      const listItems = await ShoppingDB.getItemsByListId(list.id);
      items.push(...listItems);
    }
    
    const categories = await ShoppingDB.getAllCategories();
    const templates = await ShoppingDB.getAllTemplates();
    const templateItems: any[] = [];
    for (const template of templates) {
      const tempItems = await ShoppingDB.getTemplateItems(template.id);
      templateItems.push(...tempItems);
    }
    
    const exportData: ExportData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      lists,
      items,
      categories,
      templates,
      templateItems,
    };
    
    const jsonString = JSON.stringify(exportData, null, 2);
    const fileName = `shopping_backup_${new Date().toISOString().split('T')[0]}.json`;
    const file = new File(Paths.cache, fileName);
    
    await file.create();
    await file.write(jsonString);
    
    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Exporter les données',
      });
    }
    
    return true;
  } catch (error) {
    console.error('Error exporting data:', error);
    return false;
  }
};

// Export single list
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

// Import data from JSON file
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
    const importData: ExportData = JSON.parse(fileContent);
    
    // Validate data structure
    if (!importData.version || !importData.lists) {
      throw new Error('Invalid backup file');
    }
    
    // Import categories first (as they are referenced by items)
    if (importData.categories) {
      for (const category of importData.categories) {
        try {
          await ShoppingDB.insertCategory(category);
        } catch (error) {
          console.warn('Category already exists:', category.id);
        }
      }
    }
    
    // Import lists
    const listIdMap = new Map<string, string>();
    for (const list of importData.lists) {
      const oldId = list.id;
      const newList = await ShoppingDB.insertList({
        name: list.name,
        itemsCount: 0,
        completedCount: 0,
        color: list.color,
        budget: list.budget || 0,
        totalPrice: 0,
      });
      listIdMap.set(oldId, newList.id);
    }
    
    // Import items with new list IDs
    if (importData.items) {
      for (const item of importData.items) {
        const newListId = listIdMap.get(item.listId);
        if (newListId) {
          await ShoppingDB.insertItem({
            listId: newListId,
            text: item.text,
            checked: item.checked,
            categoryId: item.categoryId,
            price: item.price || 0,
            quantity: item.quantity || 1,
          });
        }
      }
    }
    
    // Import templates
    if (importData.templates) {
      const templateIdMap = new Map<string, string>();
      for (const template of importData.templates) {
        const oldId = template.id;
        const newTemplate = await ShoppingDB.insertTemplate(
          {
            name: template.name,
            icon: template.icon,
            color: template.color,
            itemsCount: 0,
          },
          []
        );
        templateIdMap.set(oldId, newTemplate.id);
      }
      
      // Import template items
      if (importData.templateItems) {
        for (const item of importData.templateItems) {
          const newTemplateId = templateIdMap.get(item.templateId);
          if (newTemplateId) {
            // Template items will be added when creating list from template
            // For now, skip importing template items as they're not critical
          }
        }
      }
    }
    
    return true;
  } catch (error) {
    console.error('Error importing data:', error);
    return false;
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

    if (result.canceled) {
      return false;
    }

    // Read the file
    const file = new File(result.assets[0].uri);
    const fileContent = await file.text();
    const importData = JSON.parse(fileContent);
    
    if (!importData.list || !importData.items) {
      throw new Error('Invalid list file');
    }
    
    // Create new list
    const newList = await ShoppingDB.insertList({
      name: importData.list.name,
      itemsCount: 0,
      completedCount: 0,
      color: importData.list.color || '#3B82F6',
      budget: importData.list.budget || 0,
      totalPrice: 0,
    });
    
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
    
    return true;
  } catch (error) {
    console.error('Error importing list:', error);
    return false;
  }
};

// Create automatic backup
export const createAutoBackup = async (): Promise<boolean> => {
  try {
    const lists = await ShoppingDB.getAllLists();
    const items: ShoppingDB.ShoppingItem[] = [];
    for (const list of lists) {
      const listItems = await ShoppingDB.getItemsByListId(list.id);
      items.push(...listItems);
    }
    
    const categories = await ShoppingDB.getAllCategories();
    const templates = await ShoppingDB.getAllTemplates();
    
    const exportData: ExportData = {
      version: '1.0',
      exportDate: new Date().toISOString(),
      lists,
      items,
      categories,
      templates,
      templateItems: [],
    };
    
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
    console.error('Error creating backup:', error);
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

// Import from specific backup file
export const importFromBackup = async (fileName: string): Promise<boolean> => {
  try {
    const file = new File(Paths.cache, fileName);
    const fileContent = await file.text();
    const importData: ExportData = JSON.parse(fileContent);
    
    if (!importData.lists || !importData.items) {
      throw new Error('Invalid backup file');
    }
    
    // Clear existing data
    const existingLists = await ShoppingDB.getAllLists();
    for (const list of existingLists) {
      await ShoppingDB.deleteList(list.id);
    }
    
    // Import lists
    const listIdMap = new Map<string, string>();
    for (const list of importData.lists) {
      const newList = await ShoppingDB.insertList({
        name: list.name,
        itemsCount: 0,
        completedCount: 0,
        color: list.color,
        budget: list.budget,
        totalPrice: list.totalPrice || 0,
      });
      listIdMap.set(list.id, newList.id);
    }
    
    // Import items with new list IDs
    for (const item of importData.items) {
      const newListId = listIdMap.get(item.listId);
      if (newListId) {
        await ShoppingDB.insertItem({
          listId: newListId,
          text: item.text,
          checked: item.checked,
          categoryId: item.categoryId,
          price: item.price,
          quantity: item.quantity,
        });
      }
    }
    
    // Import categories (skip duplicates)
    if (importData.categories) {
      const existingCategories = await ShoppingDB.getAllCategories();
      const existingCategoryNames = new Set(existingCategories.map(c => c.name));
      
      for (const category of importData.categories) {
        if (!existingCategoryNames.has(category.name)) {
          await ShoppingDB.insertCategory({
            name: category.name,
            icon: category.icon,
            color: category.color,
            order: category.order,
          });
        }
      }
    }
    
    // Import templates
    if (importData.templates && importData.templateItems) {
      const templateIdMap = new Map<string, string>();
      for (const template of importData.templates) {
        // Get items for this template
        const templateItems = importData.templateItems
          .filter(item => item.templateId === template.id)
          .map(item => ({
            text: item.text,
            categoryId: item.categoryId,
          }));
        
        const newTemplate = await ShoppingDB.insertTemplate({
          name: template.name,
          icon: template.icon,
          color: template.color,
          itemsCount: templateItems.length,
        }, templateItems);
        templateIdMap.set(template.id, newTemplate.id);
      }
    }
    
    return true;
  } catch (error) {
    console.error('Error importing from backup:', error);
    return false;
  }
};

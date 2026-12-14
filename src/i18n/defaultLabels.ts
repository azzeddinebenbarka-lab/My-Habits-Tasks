import type { Category } from '../types';
import type { ShoppingCategory, ShoppingTemplate } from '../services/shoppingDatabase';
import { i18n } from './index';

const taskCategories: Record<string, [name: string, key: string]> = {
  '1': ['Personal', 'tasks.categoryPersonal'],
  '2': ['Education', 'tasks.categoryEducation'],
  '3': ['Work', 'tasks.categoryWork'],
  '4': ['Health', 'tasks.categoryHealth'],
  '5': ['Home', 'tasks.categoryHome'],
};

export function taskCategoryLabel(category: Category): string {
  const preset = taskCategories[category.id];
  return preset?.[0] === category.name ? i18n.t(preset[1]) : category.name;
}

const shoppingCategories: Record<string, [name: string, key: string]> = {
  '🥬': ['Fruits & Légumes', 'shopping.categoryProduce'],
  '🍖': ['Viande & Poisson', 'shopping.categoryMeat'],
  '🥛': ['Produits Laitiers', 'shopping.categoryDairy'],
  '🍞': ['Boulangerie', 'shopping.categoryBakery'],
  '🥫': ['Épicerie', 'shopping.categoryPantry'],
  '❄️': ['Surgelés', 'shopping.categoryFrozen'],
  '🥤': ['Boissons', 'shopping.categoryDrinks'],
  '🧴': ['Hygiène', 'shopping.categoryHygiene'],
  '🧹': ['Entretien', 'shopping.categoryCleaning'],
  '📦': ['Autres', 'shopping.categoryOther'],
};

export function shoppingCategoryLabel(category: ShoppingCategory): string {
  const preset = shoppingCategories[category.icon];
  return preset?.[0] === category.name ? i18n.t(preset[1]) : category.name;
}

const shoppingTemplates: Record<string, string> = {
  'Courses Hebdomadaires': 'shopping.templateWeekly',
  'Soirée/Apéro': 'shopping.templateParty',
  'Petit Déjeuner': 'shopping.templateBreakfast',
};

function shoppingTemplateKey(template: ShoppingTemplate): string | undefined {
  return /^\d+$/.test(template.id) ? shoppingTemplates[template.name] : undefined;
}

export function shoppingTemplateLabel(template: ShoppingTemplate): string {
  const key = shoppingTemplateKey(template);
  return key ? i18n.t(key) : template.name;
}

const englishGroceryItems: Record<string, string> = {
  Pain: 'Bread',
  Lait: 'Milk',
  Œufs: 'Eggs',
  'Fruits frais': 'Fresh fruit',
  Légumes: 'Vegetables',
  'Viande/Poisson': 'Meat / fish',
  'Pâtes/Riz': 'Pasta / rice',
  'Café/Thé': 'Coffee / tea',
  Fromage: 'Cheese',
  Yaourts: 'Yogurt',
  Eau: 'Water',
  'Huile/Condiments': 'Oil / condiments',
  'Papier toilette': 'Toilet paper',
  Savon: 'Soap',
  Éponges: 'Sponges',
  Chips: 'Chips',
  Cacahuètes: 'Peanuts',
  Sodas: 'Soft drinks',
  'Jus de fruits': 'Fruit juice',
  'Fromages variés': 'Assorted cheeses',
  Charcuterie: 'Cured meats',
  'Pain crackers': 'Crackers',
  'Tomates cerises': 'Cherry tomatoes',
  Olives: 'Olives',
  'Gâteaux apéritif': 'Savory snacks',
  'Pain/Viennoiseries': 'Bread / pastries',
  Beurre: 'Butter',
  Confiture: 'Jam',
  Céréales: 'Cereal',
  "Jus d'orange": 'Orange juice',
  Café: 'Coffee',
};

export function shoppingTemplateItemLabel(template: ShoppingTemplate, text: string): string {
  return i18n.getLanguage() === 'en' && shoppingTemplateKey(template)
    ? englishGroceryItems[text] ?? text
    : text;
}

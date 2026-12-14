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

const groceryItems: Record<string, [english: string, key: string]> = {
  Pain: ['Bread', 'bread'],
  Lait: ['Milk', 'milk'],
  Œufs: ['Eggs', 'eggs'],
  'Fruits frais': ['Fresh fruit', 'freshFruits'],
  Légumes: ['Vegetables', 'vegetables'],
  'Viande/Poisson': ['Meat / fish', 'meatFish'],
  'Pâtes/Riz': ['Pasta / rice', 'pastaRice'],
  'Café/Thé': ['Coffee / tea', 'coffeeTea'],
  Fromage: ['Cheese', 'cheese'],
  Yaourts: ['Yogurt', 'yogurt'],
  Eau: ['Water', 'water'],
  'Huile/Condiments': ['Oil / condiments', 'oilCondiments'],
  'Papier toilette': ['Toilet paper', 'toiletPaper'],
  Savon: ['Soap', 'soap'],
  Éponges: ['Sponges', 'sponges'],
  Chips: ['Chips', 'chips'],
  Cacahuètes: ['Peanuts', 'peanuts'],
  Sodas: ['Soft drinks', 'sodas'],
  'Jus de fruits': ['Fruit juice', 'fruitJuice'],
  'Fromages variés': ['Assorted cheeses', 'assortedCheeses'],
  Charcuterie: ['Cured meats', 'coldCuts'],
  'Pain crackers': ['Crackers', 'crackers'],
  'Tomates cerises': ['Cherry tomatoes', 'cherryTomatoes'],
  Olives: ['Olives', 'olives'],
  'Gâteaux apéritif': ['Savory snacks', 'partyCakes'],
  'Pain/Viennoiseries': ['Bread / pastries', 'breadPastries'],
  Beurre: ['Butter', 'butter'],
  Confiture: ['Jam', 'jam'],
  Céréales: ['Cereal', 'cereal'],
  "Jus d'orange": ['Orange juice', 'orangeJuice'],
  Café: ['Coffee', 'coffee'],
};

export function shoppingTemplateItemLabel(template: ShoppingTemplate, text: string): string {
  const language = i18n.getLanguage();
  if (language === 'fr' || !shoppingTemplateKey(template) || !Object.hasOwn(groceryItems, text)) return text;

  const [english, key] = groceryItems[text];
  return language === 'ar' ? i18n.t('shopping.defaultItems.' + key) : english;
}

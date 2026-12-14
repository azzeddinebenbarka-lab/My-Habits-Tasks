import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { translations, Language } from './translations';

const LANGUAGE_KEY = '@app_language';

let currentLanguage: Language = 'fr';
let listeners: ((lang: Language) => void)[] = [];

export const i18n = {
  async init() {
    try {
      const savedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
      if (savedLanguage === 'en' || savedLanguage === 'fr' || savedLanguage === 'ar') {
        if (currentLanguage !== savedLanguage) {
          currentLanguage = savedLanguage;
          listeners.forEach(listener => listener(savedLanguage));
        }
      }
    } catch (error) {
      console.error('Error loading language:', error);
    }
  },

  async setLanguage(lang: Language) {
    try {
      await AsyncStorage.setItem(LANGUAGE_KEY, lang);
      currentLanguage = lang;
      listeners.forEach(listener => listener(lang));
    } catch (error) {
      console.error('Error saving language:', error);
    }
  },

  getLanguage(): Language {
    return currentLanguage;
  },

  t(key: string, params?: Record<string, string | number>): string {
    const keys = key.split('.');
    let value: unknown = translations[currentLanguage];
    
    for (const k of keys) {
      if (!value || typeof value !== 'object' || !Object.hasOwn(value, k)) return key;
      value = (value as Record<string, unknown>)[k];
    }
    
    let result = typeof value === 'string' ? value : key;
    
    // Replace parameters like {name} with actual values
    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        result = result.replaceAll(`{${paramKey}}`, () => String(paramValue));
      });
    }
    
    return result;
  },

  subscribe(listener: (lang: Language) => void) {
    listeners.push(listener);
    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  }
};

export const useTranslation = () => {
  const language = useSyncExternalStore(i18n.subscribe, i18n.getLanguage, i18n.getLanguage);

  return {
    t: i18n.t,
    language,
    direction: language === 'ar' ? 'rtl' as const : 'ltr' as const,
    setLanguage: i18n.setLanguage,
  };
};

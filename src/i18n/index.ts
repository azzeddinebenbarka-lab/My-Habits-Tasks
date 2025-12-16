import { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { translations, Language } from './translations';

const LANGUAGE_KEY = '@app_language';

let currentLanguage: Language = 'fr';
let listeners: ((lang: Language) => void)[] = [];

export const i18n = {
  async init() {
    try {
      const savedLanguage = await AsyncStorage.getItem(LANGUAGE_KEY);
      if (savedLanguage === 'en' || savedLanguage === 'fr') {
        currentLanguage = savedLanguage;
      }
    } catch (error) {
      console.error('Error loading language:', error);
    }
  },

  async setLanguage(lang: Language) {
    try {
      currentLanguage = lang;
      await AsyncStorage.setItem(LANGUAGE_KEY, lang);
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
    let value: any = translations[currentLanguage];
    
    for (const k of keys) {
      value = value?.[k];
      if (value === undefined) return key;
    }
    
    let result = value || key;
    
    // Replace parameters like {name} with actual values
    if (params) {
      Object.entries(params).forEach(([paramKey, paramValue]) => {
        result = result.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramValue));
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
  const [, forceUpdate] = useState({});

  useEffect(() => {
    return i18n.subscribe(() => {
      forceUpdate({});
    });
  }, []);

  return {
    t: i18n.t,
    language: i18n.getLanguage(),
    setLanguage: i18n.setLanguage,
  };
};

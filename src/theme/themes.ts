// Theme types
export type ThemeMode = 'light' | 'dark' | 'auto';

export interface Theme {
  // Background
  background: string;
  cardBackground: string;
  
  // Text
  text: string;
  textSecondary: string;
  
  // Primary
  primary: string;
  
  // Categories colors
  personal: string;
  education: string;
  work: string;
  health: string;
  home: string;
  
  // Habit colors
  purple: string;
  blue: string;
  lightBlue: string;
  yellow: string;
  cyan: string;
  red: string;
  pink: string;
  green: string;
  orange: string;
  
  // Status
  success: string;
  warning: string;
  danger: string;
  error: string;
  info: string;
  
  // UI Elements
  border: string;
  separator: string;
  
  // Streak/Fire
  streak: string;
}

// Dark Theme
export const darkTheme: Theme = {
  background: '#000000',
  cardBackground: '#1C1C1E',
  text: '#FFFFFF',
  textSecondary: '#8E8E93',
  primary: '#007AFF',
  personal: '#34C759',
  education: '#5AC8FA',
  work: '#FF3B30',
  health: '#007AFF',
  home: '#48D597',
  purple: '#AF52DE',
  blue: '#5AC8FA',
  lightBlue: '#64D2FF',
  yellow: '#FFD60A',
  cyan: '#30D158',
  red: '#FF453A',
  pink: '#FF375F',
  green: '#34C759',
  orange: '#FF9F0A',
  success: '#34C759',
  warning: '#FFD60A',
  danger: '#FF3B30',
  error: '#FF3B30',
  info: '#5AC8FA',
  border: '#38383A',
  separator: '#2C2C2E',
  streak: '#FF9F0A',
};

// Light Theme
export const lightTheme: Theme = {
  background: '#F8F9FA',
  cardBackground: '#FFFFFF',
  text: '#1A1A1A',
  textSecondary: '#6B7280',
  primary: '#3B82F6',
  personal: '#10B981',
  education: '#06B6D4',
  work: '#EF4444',
  health: '#8B5CF6',
  home: '#14B8A6',
  purple: '#A855F7',
  blue: '#3B82F6',
  lightBlue: '#0EA5E9',
  yellow: '#F59E0B',
  cyan: '#06B6D4',
  red: '#EF4444',
  pink: '#EC4899',
  green: '#10B981',
  orange: '#F97316',
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  error: '#EF4444',
  info: '#3B82F6',
  border: '#E5E7EB',
  separator: '#F3F4F6',
  streak: '#F97316',
};

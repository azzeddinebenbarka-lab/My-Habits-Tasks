import type { Ionicons } from '@expo/vector-icons';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList, TabParamList } from './types';

type MainDestination = Exclude<keyof TabParamList, 'Home'>;
type DrawerScreen = 'Tasbih' | 'Goals' | 'WeeklyChallenges' | 'Notifications' | 'Profile' | 'Settings';

export interface MenuDestination {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: 'Home' | MainDestination | DrawerScreen;
  tab: boolean;
}

export const homeDestination = { label: 'drawer.home', icon: 'home-outline', route: 'Home', tab: true } as const;

export const quickDestinations = [
  { label: 'drawer.calendar', icon: 'calendar-outline', route: 'Calendar', tab: true },
  { label: 'drawer.tasks', icon: 'checkbox-outline', route: 'Tasks', tab: true },
  { label: 'drawer.habits', icon: 'infinite-outline', route: 'Habits', tab: true },
  { label: 'drawer.notes', icon: 'document-text-outline', route: 'Notes', tab: true },
  { label: 'drawer.shopping', icon: 'cart-outline', route: 'Shopping', tab: true },
  { label: 'drawer.focus', icon: 'timer-outline', route: 'Focus', tab: true },
  { label: 'tasbih.title', icon: 'aperture-outline', route: 'Tasbih', tab: false },
  { label: 'drawer.meals', icon: 'restaurant-outline', route: 'MealPlan', tab: true },
  { label: 'goals.title', icon: 'locate-outline', route: 'Goals', tab: false },
  { label: 'weeklyChallenges.title', icon: 'flash-outline', route: 'WeeklyChallenges', tab: false },
] as const satisfies readonly MenuDestination[];

export const accountDestinations = [
  { label: 'drawer.notifications', icon: 'notifications-outline', route: 'Notifications', tab: false },
  { label: 'drawer.profile', icon: 'person-outline', route: 'Profile', tab: false },
  { label: 'drawer.settings', icon: 'settings-outline', route: 'Settings', tab: false },
] as const satisfies readonly MenuDestination[];

type Destination = typeof homeDestination | typeof quickDestinations[number] | typeof accountDestinations[number];

export function navigateToMenuDestination(navigation: NativeStackNavigationProp<RootStackParamList>, item: Destination) {
  if (item.tab) {
    navigation.navigate('MainTabs', { screen: item.route });
  } else {
    navigation.navigate(item.route, undefined);
  }
}

import { NavigatorScreenParams } from '@react-navigation/native';

// Types de navigation
export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<TabParamList>;
  HabitDetails: { habitId: string };
  NewHabit: undefined;
  EditHabit: { habitId: string };
  NewTask: { date?: string };
  EditTask: { taskId: string };
  TaskDetails: { taskId: string };
  ShoppingListDetails: { listId: string };
  Categories: undefined;
  Notifications: undefined;
  Profile: undefined;
  Settings: undefined;
  MealPlan: undefined;
  Goals: undefined;
  WeeklyChallenges: undefined;
  WeeklyReview: undefined;
};

export type TabParamList = {
  Home: undefined;
  Tasks: undefined;
  Habits: undefined;
  Notes: undefined;
  Shopping: undefined;
  Focus: undefined;
  MealPlan: undefined;
  Calendar: undefined;
};

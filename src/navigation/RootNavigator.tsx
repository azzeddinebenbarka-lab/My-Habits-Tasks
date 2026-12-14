import { useTranslation } from '../i18n';
import React from 'react';
import { StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { RootStackParamList } from './types';
import { useNotificationHandler } from '../services/notificationHandler';
import { useTheme } from '../contexts/ThemeContext';

// Navigators
import TabNavigator from './TabNavigator';
import TasbihScreen from '../screens/TasbihScreen';

// Screens
import {
  HabitDetailsScreen,
  NewHabitScreen,
  EditHabitScreen,
  NewTaskScreen,
  EditTaskScreen,
  TaskDetailsScreen,
  ShoppingListDetailsScreen,
  CategoriesScreen,
  NotificationsScreen,
  SettingsScreen,
  ProfileScreen,
  GoalsScreen,
  WeeklyChallengesScreen,
  WeeklyReviewScreen,
} from '../screens';

const Stack = createNativeStackNavigator<RootStackParamList>();

function NavigationContent() {
  useNotificationHandler();
  const { t } = useTranslation();
  const { theme } = useTheme();
  
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={TabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="HabitDetails"
        component={HabitDetailsScreen}
        options={{
          title: t('habits.habitDetails'),
          headerBackTitle: t('common.back'),
        }}
      />
      <Stack.Screen
        name="NewHabit"
        component={NewHabitScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EditHabit"
        component={EditHabitScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="TaskDetails"
        component={TaskDetailsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="EditTask"
        component={EditTaskScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="NewTask"
        component={NewTaskScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ShoppingListDetails"
        component={ShoppingListDetailsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Categories"
        component={CategoriesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: t('settings.title'),
          headerBackTitle: t('common.back'),
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
        }}
      />
      <Stack.Screen
        name="Goals"
        component={GoalsScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="WeeklyChallenges"
        component={WeeklyChallengesScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="WeeklyReview" component={WeeklyReviewScreen} options={{ headerShown: false }} />
      <Stack.Screen
        name="Tasbih"
        component={TasbihScreen}
        options={{
          title: t('tasbih.title'),
          headerBackTitle: t('common.back'),
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.text,
        }}
      />
    </Stack.Navigator>
  );
}

export default function RootNavigator() {
  const { direction } = useTranslation();

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <NavigationContainer direction={direction}>
          <NavigationContent />
        </NavigationContainer>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
});

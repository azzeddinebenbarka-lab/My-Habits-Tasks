import { useTranslation } from '../i18n';
import React from 'react';
import { StyleSheet } from 'react-native';
import { NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { RootStackParamList } from './types';
import { useNotificationHandler } from '../services/notificationHandler';
import { useTheme } from '../contexts/ThemeContext';
import { DrawerMenu } from '../components/DrawerMenu';
import { DrawerMenuButton, DrawerMenuContext } from '../components/DrawerMenuButton';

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

function NavigationContent({ focusedRoute }: { focusedRoute?: string }) {
  useNotificationHandler();
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [menuVisible, setMenuVisible] = React.useState(false);
  const openMenu = React.useCallback(() => setMenuVisible(true), []);
  const closeMenu = React.useCallback(() => setMenuVisible(false), []);
  const menu = React.useMemo(() => ({ open: openMenu, visible: menuVisible }), [openMenu, menuVisible]);
  
  return (
    <DrawerMenuContext.Provider value={menu}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: {
            backgroundColor: colors.background,
          },
          headerTintColor: colors.text,
          headerRight: ({ tintColor }) => <DrawerMenuButton color={tintColor} />,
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
          options={{ headerShown: false }}
        />
      </Stack.Navigator>
      <DrawerMenu visible={menuVisible} onClose={closeMenu} focusedRoute={focusedRoute} />
    </DrawerMenuContext.Provider>
  );
}

export default function RootNavigator() {
  const { direction } = useTranslation();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const [focusedRoute, setFocusedRoute] = React.useState<string>();
  const syncFocusedRoute = () => setFocusedRoute(navigationRef.getCurrentRoute()?.name);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <NavigationContainer ref={navigationRef} direction={direction} onReady={syncFocusedRoute} onStateChange={syncFocusedRoute}>
          <NavigationContent focusedRoute={focusedRoute} />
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

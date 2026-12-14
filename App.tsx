import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, AppState, View, StyleSheet, Text as RNText, Platform, TouchableOpacity, NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as NavigationBar from 'expo-navigation-bar';
import * as Updates from 'expo-updates';
import { RootNavigator } from './src/navigation';
import { initDatabase } from './src/database';
import { initDatabase as initShoppingDatabase } from './src/services/shoppingDatabase';
import { colors } from './src/theme';
import { i18n, useTranslation } from './src/i18n';
import { notificationService } from './src/services/notificationService';
import { authService } from './src/services/authService';
import { LoginScreen } from './src/screens';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { migrateShoppingData } from './src/services/migrationService';
import { resumePendingBackupRestore } from './src/services/exportService';
import { focusTimerService } from './src/services/focusTimerService';
import { syncHabitReminders } from './src/services/syncNotifications';
import { syncTasbihReminders } from './src/services/tasbihReminders';
import { listenForFloatingTasbih } from './src/services/floatingTasbih';

export default function App() {
  const { direction } = useTranslation();
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startupAttempt, setStartupAttempt] = useState(0);
  const profile = useSyncExternalStore(authService.subscribe, authService.getCurrentUser);

  const focusDeadline = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot).endsAt;

  useEffect(listenForFloatingTasbih, []);

  useEffect(() => {
    if (!isReady || error) return;
    const refresh = (force = false) => {
      void syncHabitReminders(force)
        .catch(err => console.error('Unable to reconcile habit reminders:', err))
        .then(syncTasbihReminders)
        .catch(err => console.error('Unable to reconcile Tasbih reminders:', err));
    };
    refresh(Platform.OS === 'android');
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [isReady, error]);

  useEffect(() => {
    const syncFloatingTimer = () => {
      if (Platform.OS === 'android') {
        NativeModules.FocusPip?.syncDeadline(focusTimerService.getSnapshot().endsAt ?? 0);
      }
    };
    syncFloatingTimer();
    const refresh = () => {
      void focusTimerService.refresh().catch(error => console.error('Error refreshing focus timer:', error));
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        syncFloatingTimer();
        refresh();
      }
    });
    const timer = focusDeadline === null ? undefined : setTimeout(refresh, Math.max(0, focusDeadline - Date.now()));
    return () => {
      subscription.remove();
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [focusDeadline]);

  useEffect(() => {
    async function prepare() {
      try {
        await i18n.init();
        await authService.initialize();
        await focusTimerService.initialize().catch(error => console.error('Error loading focus timer:', error));
        await notificationService.initialize().catch(err => console.warn('Notification initialization failed:', err));
        
        console.log('🔄 Initializing databases...');
        await initDatabase();
        console.log('✅ Main database initialized');

        // Initialize shopping database with migration support
        try {
          await initShoppingDatabase();
          console.log('✅ Shopping database initialization complete');
        } catch (dbError) {
          console.error('❌ Shopping database error:', dbError);
          // Continue without shopping database
        }

        await resumePendingBackupRestore();
        try {
          await migrateShoppingData();
        } catch (migrationError) {
          console.error('Shopping migration failed:', migrationError);
        }

        // Configure immersive mode on Android
        if (Platform.OS === 'android') {
          try {
            const immersive = await AsyncStorage.getItem('immersiveModeEnabled');
            await NavigationBar.setVisibilityAsync(immersive === 'false' ? 'visible' : 'hidden');
          } catch (err) {
            console.warn('Navigation bar configuration error:', err);
          }
        }

        setIsReady(true);
      } catch (err) {
        console.error('❌ Error initializing app:', err);
        setError(err instanceof Error ? err.message : String(err));
        setIsReady(true);
      }
    }

    prepare();
  }, [startupAttempt]);

  useEffect(() => {
    if (__DEV__ || !isReady || error || !Updates.isEnabled) return;
    void Updates.checkForUpdateAsync().then(update => {
      if (update.isAvailable) return Updates.fetchUpdateAsync();
    }).catch(err => console.warn('OTA update check failed:', err));
  }, [isReady, error]);

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.loading}>
        <RNText accessibilityRole="alert" style={styles.startupError}>
          {i18n.t('common.error')} · {error}
        </RNText>
        <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={() => {
          setIsReady(false);
          setError(null);
          setStartupAttempt(value => value + 1);
        }}>
          <RNText style={{ color: colors.primary }}>{i18n.t('common.retry')}</RNText>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ThemeProvider>
      <View style={[styles.content, { direction }]}>
        {profile ? <RootNavigator key={profile.id} /> : <LoginScreen />}
        <StatusBar style="auto" />
      </View>
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  loading: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startupError: { color: colors.error, padding: 20, textAlign: 'center' },
  retry: { justifyContent: 'center', minHeight: 44, paddingHorizontal: 16 },
});

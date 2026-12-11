import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, AppState, View, StyleSheet, Text as RNText, Platform } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import * as Updates from 'expo-updates';
import { RootNavigator } from './src/navigation';
import { initDatabase } from './src/database';
import { initDatabase as initShoppingDatabase } from './src/services/shoppingDatabase';
import { colors } from './src/theme';
import { i18n } from './src/i18n';
import { notificationService } from './src/services/notificationService';
import { authService } from './src/services/authService';
import { LoginScreen } from './src/screens';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { migrateShoppingData } from './src/services/migrationService';
import { resumePendingBackupRestore } from './src/services/exportService';
import { focusTimerService } from './src/services/focusTimerService';
import { syncHabitReminders } from './src/services/syncNotifications';

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profile = useSyncExternalStore(authService.subscribe, authService.getCurrentUser);

  const focusDeadline = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot).endsAt;

  useEffect(() => {
    if (!isReady || error) return;
    const refresh = (force = false) => {
      void syncHabitReminders(force).catch(err => console.error('Unable to reconcile habit reminders:', err));
    };
    refresh(Platform.OS === 'android');
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [isReady, error]);

  useEffect(() => {
    const refresh = () => {
      void focusTimerService.refresh().catch(error => console.error('Error refreshing focus timer:', error));
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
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
        // Vérifier et télécharger les mises à jour OTA au démarrage
        if (!__DEV__) {
          try {
            console.log('🔍 Checking for OTA updates...');
            const update = await Updates.checkForUpdateAsync();
            if (update.isAvailable) {
              console.log('📥 Downloading OTA update...');
              await Updates.fetchUpdateAsync();
              console.log('✅ Update downloaded, reloading app...');
              await Updates.reloadAsync();
            } else {
              console.log('✅ App is up to date');
            }
          } catch (updateError) {
            console.warn('⚠️ OTA update check failed:', updateError);
            // Continue normal startup even if update check fails
          }
        }

        await i18n.init();
        await authService.initialize();
        await focusTimerService.initialize().catch(error => console.error('Error loading focus timer:', error));
        await notificationService.initialize();
        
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
            await NavigationBar.setVisibilityAsync('hidden');
            // Note: setBehaviorAsync is not supported with edge-to-edge
            // await NavigationBar.setBehaviorAsync('overlay-swipe');
          } catch (err) {
            console.warn('Navigation bar configuration error:', err);
          }
        }

        // Vérifier l'authentification
        
        setIsReady(true);
      } catch (err) {
        console.error('❌ Error initializing app:', err);
        setError(err instanceof Error ? err.message : String(err));
        setIsReady(true); // Continue anyway to show error
      }
    }

    prepare();
  }, []);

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
        <RNText style={{ color: 'red', padding: 20, textAlign: 'center' }}>
          Error: {error}
        </RNText>
      </View>
    );
  }

  return (
    <ThemeProvider>
      {profile ? <RootNavigator key={profile.id} /> : <LoginScreen />}
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

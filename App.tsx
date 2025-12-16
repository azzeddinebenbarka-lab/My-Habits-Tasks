import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View, StyleSheet, Text as RNText, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as NavigationBar from 'expo-navigation-bar';
import { RootNavigator } from './src/navigation';
import { initDatabase } from './src/database';
import { initDatabase as initShoppingDatabase } from './src/services/shoppingDatabase';
import { seedTestData } from './src/utils/seedData';
import { colors } from './src/theme';
import { i18n } from './src/i18n';
import { notificationService } from './src/services/notificationService';
import { authService } from './src/services/authService';
import { LoginScreen } from './src/screens';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { migrateShoppingData } from './src/services/migrationService';

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        await i18n.init();
        await authService.initialize();
        await notificationService.initialize();
        
        console.log('🔄 Initializing databases...');
        await initDatabase();
        console.log('✅ Main database initialized');

        // Initialize shopping database with migration support
        try {
          await initShoppingDatabase();
          console.log('✅ Shopping database initialization complete');
          
          // Migrate shopping data from AsyncStorage to SQLite
          await migrateShoppingData();
          console.log('✅ Migration complete');
        } catch (dbError) {
          console.error('❌ Shopping database error:', dbError);
          // Continue without shopping database
        }

        const hasSeededRaw = await AsyncStorage.getItem('hasSeeded');
        const hasSeeded = hasSeededRaw === 'true';
        if (!hasSeeded) {
          seedTestData();
          await AsyncStorage.setItem('hasSeeded', 'true');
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
        setIsAuthenticated(authService.isAuthenticated());
        
        setIsReady(true);
      } catch (err) {
        console.error('❌ Error initializing app:', err);
        setError(err instanceof Error ? err.message : String(err));
        setIsReady(true); // Continue anyway to show error
      }
    }

    prepare();
  }, []);

  const handleAuthSuccess = () => {
    setIsAuthenticated(true);
  };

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

  if (!isAuthenticated) {
    return (
      <ThemeProvider>
        <LoginScreen onSuccess={handleAuthSuccess} />
        <StatusBar style="auto" />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider>
      <RootNavigator />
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

import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Switch, Alert, ActivityIndicator, Platform, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as NavigationBar from 'expo-navigation-bar';
import * as Updates from 'expo-updates';
import * as Notifications from 'expo-notifications';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { notificationService } from '../services/notificationService';
import { syncAllNotifications } from '../services/syncNotifications';
import { diagnoseNotifications, createTestNotification, guideExactAlarmSetup } from '../services/notificationDebug';
import { authService } from '../services/authService';
import { exportAllData, importData, createAutoBackup, getBackupFiles, importFromBackup, deleteBackupFile } from '../services/exportService';

const formatBackupName = (fileName: string): string => {
  const name = fileName.replace(/^(auto_backup_|shopping_backup_)/, '').replace(/\.json$/, '');
  return fileName.startsWith('auto_backup_') ? new Date(Number(name)).toLocaleString() : name;
};

export default function SettingsScreen() {
  const { t, language, setLanguage } = useTranslation();
  const { theme, themeMode, setThemeMode } = useTheme();
  const updatingNotifications = useRef(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [scheduledCount, setScheduledCount] = useState(0);
  const [backupFiles, setBackupFiles] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [immersiveModeEnabled, setImmersiveModeEnabled] = useState(true);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const currentUser = authService.getCurrentUser();

  const handleThemeChange = async (mode: 'light' | 'dark' | 'auto') => {
    await setThemeMode(mode);
  };

  useEffect(() => {
    checkNotificationStatus();
    checkBackupStatus();
    checkImmersiveMode();
    loadAvatar();
    loadNotificationPreference();
  }, []);

  const loadAvatar = async () => {
    try {
      const extraData = await AsyncStorage.getItem('userProfileExtra');
      if (extraData) {
        const extra = JSON.parse(extraData);
        setAvatarUri(extra.avatarUri || null);
      }
    } catch (error) {
      console.error('Error loading avatar:', error);
    }
  };

  const loadNotificationPreference = async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setNotificationsEnabled(status === 'granted' && notificationService.areRemindersEnabled());
    } catch (error) {
      console.error('Error loading notification preference:', error);
    }
  };

  const checkNotificationStatus = async () => {
    const scheduled = await notificationService.getScheduledNotifications();
    setScheduledCount(scheduled.length);
  };

  const checkImmersiveMode = async () => {
    if (Platform.OS === 'android') {
      try {
        const visibility = await NavigationBar.getVisibilityAsync();
        setImmersiveModeEnabled(visibility === 'hidden');
      } catch (error) {
        console.error('Error checking immersive mode:', error);
      }
    }
  };

  const checkBackupStatus = async () => {
    try {
      const backups = await getBackupFiles();
      setBackupFiles(backups);
    } catch (error) {
      console.error('Error checking backups:', error);
    }
  };

  const handleExportData = async () => {
    try {
      setIsExporting(true);
      const success = await exportAllData();
      if (success) {
        Alert.alert(
          t('settings.exportSuccess'),
          t('settings.exportSuccessMsg')
        );
        await checkBackupStatus();
      } else {
        Alert.alert(
          t('common.error'),
          t('settings.exportError')
        );
      }
    } catch (error) {
      console.error('Export error:', error);
      Alert.alert(
        t('common.error'),
        t('settings.importError')
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportData = async () => {
    Alert.alert(
      t('settings.importConfirm'),
      t('settings.importConfirmMsg'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsImporting(true);
              const success = await importData();
              if (success) {
                const warning = await refreshRestoredReminders();
                Alert.alert(
                  t('settings.importSuccess'),
                  [t('settings.importSuccessMsg'), warning, t('settings.appWillRestart')].filter(Boolean).join('\n\n'),
                  [
                    {
                      text: 'OK',
                      onPress: () => {
                        // Redémarrer l'application pour rafraîchir toutes les données
                        Updates.reloadAsync();
                      }
                    }
                  ]
                );
              }
              // Si success est false, c'est que l'utilisateur a annulé la sélection du fichier
              // On n'affiche rien dans ce cas
            } catch (error: any) {
              console.error('Import error:', error);
              Alert.alert(
                t('common.error'),
                error?.message || t('settings.importError')
              );
            } finally {
              setIsImporting(false);
            }
          },
        },
      ]
    );
  };

  const handleRestoreBackup = (fileName: string, timestamp: string) => {
    Alert.alert(
      t('settings.restoreBackup'),
      `${t('settings.restoreBackupMsg')}\n\n${timestamp}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.confirm'),
          style: 'destructive',
          onPress: async () => {
            try {
              setIsImporting(true);
              const success = await importFromBackup(fileName);
              if (success) {
                const warning = await refreshRestoredReminders();
                Alert.alert(
                  t('settings.importSuccess'),
                  [t('settings.backupRestored'), warning].filter(Boolean).join('\n\n')
                );
              } else {
                Alert.alert(
                  t('common.error'),
                  t('settings.importError')
                );
              }
            } catch (error) {
              console.error('Restore error:', error);
              Alert.alert(
                t('common.error'),
                t('settings.importError')
              );
            } finally {
              setIsImporting(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteBackup = (fileName: string, timestamp: string) => {
    Alert.alert(
      t('settings.deleteBackup'),
      `${t('settings.deleteBackupMsg')}\n\n${timestamp}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              deleteBackupFile(fileName);
              setBackupFiles(files => files.filter(file => file !== fileName));
            } catch (error) {
              console.error('Error deleting backup:', error);
              Alert.alert(t('common.error'), t('settings.deleteBackupError'));
            }
            await checkBackupStatus();
          },
        },
      ]
    );
  };

  const refreshRestoredReminders = async (): Promise<string> => {
    if (!notificationService.areRemindersEnabled()) return '';
    try {
      await syncAllNotifications();
      return '';
    } catch (error) {
      console.error('Error refreshing restored reminders:', error);
      return t('settings.restoreReminderWarning');
    }
  };

  const handleCreateBackup = async () => {
    try {
      const success = await createAutoBackup();
      if (success) {
        Alert.alert(
          t('settings.backupCreated'),
          t('settings.backupCreatedMsg')
        );
        await checkBackupStatus();
      } else {
        Alert.alert(
          t('common.error'),
          t('settings.backupError')
        );
      }
    } catch (error) {
      console.error('Backup error:', error);
      Alert.alert(
        t('common.error'),
        t('settings.backupErrorMsg')
      );
    }
  };

  const handleLanguageChange = (lang: 'fr' | 'en') => {
    setLanguage(lang);
  };

  const updateNotifications = async (enabled: boolean) => {
    if (updatingNotifications.current) return;
    updatingNotifications.current = true;
    try {
      if (enabled && !(await notificationService.requestPermissions())) {
        Alert.alert(t('common.error'), t('settings.permissionDeniedMsg'));
        return;
      }
      await notificationService.setRemindersEnabled(enabled);
      setNotificationsEnabled(enabled);
      if (enabled) {
        await syncAllNotifications();
        Alert.alert(t('common.success'), t('settings.notificationsEnabledMsg'));
      }
      await checkNotificationStatus();
    } catch {
      await loadNotificationPreference();
      Alert.alert(t('common.error'), t('notifications.changeError'));
    } finally {
      updatingNotifications.current = false;
    }
  };

  const handleNotificationsToggle = (value: boolean) => {
    if (value) {
      void updateNotifications(true);
      return;
    }
    Alert.alert(
      t('settings.disableNotifications'),
      t('settings.cancelRemindersMsg'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('common.confirm'), style: 'destructive', onPress: () => void updateNotifications(false) },
      ],
    );
  };

  const handleTestNotification = async () => {
    await notificationService.sendImmediateNotification(
      `🔔 ${t('settings.testNotifTitle')}`,
      t('settings.testNotifMsg')
    );
  };

  const handleDiagnoseNotifications = async () => {
    Alert.alert(
      '🔍 Diagnostic des notifications',
      'Le diagnostic va:\n\n' +
      '1. Vérifier les permissions\n' +
      '2. Lister les notifications programmées\n' +
      '3. Créer des notifications de test\n\n' +
      'IMPORTANT (Android 12+):\n' +
      'Vous devez activer "Alarmes et rappels"\n' +
      'dans les paramètres Android!\n\n' +
      'Vérifiez les logs dans Metro Bundler.',
      [
        {
          text: 'Paramètres Android',
          onPress: () => guideExactAlarmSetup(),
        },
        {
          text: 'Lancer le diagnostic',
          onPress: async () => {
            const result = await diagnoseNotifications();
            await checkNotificationStatus(); // Rafraîchir le compteur
            
            Alert.alert(
              '✅ Diagnostic terminé',
              `Permissions: ${result.permissionStatus}\n` +
              `Notifications avant: ${result.scheduledCount}\n` +
              `Notifications après: ${result.scheduledAfterTest}\n\n` +
              'Vous devriez recevoir:\n' +
              '• Test dans 5 secondes\n' +
              '• Test dans 30 secondes\n' +
              '• Test récurrent quotidien\n\n' +
              'Si rien n\'arrive:\n' +
              '→ Vérifiez "Alarmes et rappels" dans paramètres Android\n\n' +
              'Logs détaillés dans Metro Bundler.'
            );
          },
        },
      ]
    );
  };

  const handleCreateTestNotification = async () => {
    Alert.alert(
      '🧪 Notification de test',
      'Choisissez le type de test:',
      [
        {
          text: 'Annuler',
          style: 'cancel',
        },
        {
          text: 'Immédiat (10 sec)',
          onPress: async () => {
            try {
              // Test ultra simple avec timeInterval
              const id = await Notifications.scheduleNotificationAsync({
                content: {
                  title: '⚡ Test Immédiat',
                  body: 'Cette notification devrait arriver dans 10 secondes',
                  sound: true,
                },
                trigger: {
                  type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
                  seconds: 10,
                },
              });
              
              await checkNotificationStatus();
              console.log('🧪 Test notification créée:', id);
              
              Alert.alert(
                '✅ Créée!',
                `Notification programmée pour dans 10 secondes.\n\nID: ${id}\n\nRestez sur l'écran d'accueil pour voir la notification arriver.`
              );
            } catch (error) {
              console.error('Erreur test:', error);
              Alert.alert('❌ Erreur', String(error));
            }
          },
        },
        {
          text: '1 minute',
          onPress: async () => {
            await createTestNotification(1);
            await checkNotificationStatus();
            Alert.alert('✅ Créée', 'Notification programmée dans 1 minute');
          },
        },
        {
          text: '2 minutes',
          onPress: async () => {
            await createTestNotification(2);
            await checkNotificationStatus();
            Alert.alert('✅ Créée', 'Notification programmée dans 2 minutes');
          },
        },
      ]
    );
  };

  const handleImmersiveModeToggle = async (value: boolean) => {
    if (Platform.OS === 'android') {
      try {
        await NavigationBar.setVisibilityAsync(value ? 'hidden' : 'visible');
        await AsyncStorage.setItem('immersiveModeEnabled', String(value));
        if (value) {
          Alert.alert(
            t('settings.immersiveModeEnabled'),
            t('settings.immersiveModeEnabledDesc')
          );
        } else {
          Alert.alert(
            t('settings.immersiveModeDisabled'),
            t('settings.immersiveModeDisabledDesc')
          );
        }
        setImmersiveModeEnabled(value);
      } catch (error) {
        console.error('Error toggling immersive mode:', error);
      }
    }
  };

  const handleCheckForUpdates = async () => {
    try {
      if (!__DEV__) {
        const update = await Updates.checkForUpdateAsync();
        if (update.isAvailable) {
          Alert.alert(
            t('settings.updateAvailable'),
            t('settings.updateAvailableMsg'),
            [
              { text: t('common.cancel'), style: 'cancel' },
              {
                text: t('settings.downloadUpdate'),
                onPress: async () => {
                  await Updates.fetchUpdateAsync();
                  Alert.alert(
                    t('settings.updateDownloaded'),
                    t('settings.restartToApply'),
                    [
                      { text: t('common.later'), style: 'cancel' },
                      { text: t('settings.restartNow'), onPress: () => Updates.reloadAsync() }
                    ]
                  );
                }
              }
            ]
          );
        } else {
          Alert.alert(
            t('settings.upToDate'),
            t('settings.noUpdatesAvailable')
          );
        }
      } else {
        Alert.alert(
          t('common.info'),
          'OTA updates are only available in production builds.'
        );
      }
    } catch (error) {
      console.error('Error checking for updates:', error);
      Alert.alert(
        t('common.error'),
        t('settings.updateCheckError')
      );
    }
  };

  const handleRestartApp = async () => {
    Alert.alert(
      t('settings.restartApp'),
      t('settings.restartAppMsg'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('settings.restart'),
          style: 'destructive',
          onPress: async () => {
            await Updates.reloadAsync();
          }
        }
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert(
      t('auth.logout'),
      t('auth.logoutConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('auth.logout'),
          style: 'destructive',
          onPress: async () => {
            try {
              await authService.logout();
            } catch (error) {
              console.error('Error closing local profile:', error);
              Alert.alert(t('common.error'), t('auth.closeProfileError'));
            }
          },
        },
      ]
    );
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <View>
            <Text style={dynamicStyles.welcomeText}>{t('settings.preferences')}</Text>
            <Text style={dynamicStyles.title}>{t('settings.title')}</Text>
          </View>
        </View>
      </View>

      <ScrollView style={dynamicStyles.content}>
        {/* User Info */}
        {currentUser && (
          <View style={dynamicStyles.section}>
            <View style={dynamicStyles.userCard}>
              <View style={dynamicStyles.userAvatar}>
                {avatarUri ? (
                  <Image
                    source={{ uri: avatarUri }}
                    style={dynamicStyles.avatarImage}
                  />
                ) : (
                  <Image
                    source={require('../../assets/icon.png')}
                    style={dynamicStyles.avatarImage}
                    resizeMode="cover"
                  />
                )}
              </View>
              <View style={dynamicStyles.userInfo}>
                <Text style={dynamicStyles.userName}>{currentUser.name}</Text>
                {currentUser.email ? <Text style={dynamicStyles.userEmail}>{currentUser.email}</Text> : null}
              </View>
            </View>
          </View>
        )}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('settings.language')} / Langue</Text>
          
          <TouchableOpacity
            style={[dynamicStyles.languageOption, language === 'fr' && dynamicStyles.languageOptionActive]}
            onPress={() => handleLanguageChange('fr')}
          >
            <View style={dynamicStyles.languageInfo}>
              <Text style={dynamicStyles.languageFlag}>🇫🇷</Text>
              <Text style={dynamicStyles.languageName}>Français</Text>
            </View>
            {language === 'fr' && (
              <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[dynamicStyles.languageOption, language === 'en' && dynamicStyles.languageOptionActive]}
            onPress={() => handleLanguageChange('en')}
          >
            <View style={dynamicStyles.languageInfo}>
              <Text style={dynamicStyles.languageFlag}>🇬🇧</Text>
              <Text style={dynamicStyles.languageName}>English</Text>
            </View>
            {language === 'en' && (
              <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
            )}
          </TouchableOpacity>
        </View>

        {/* Theme Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>{t('settings.theme')}</Text>
          
          <TouchableOpacity
            style={[dynamicStyles.languageOption, themeMode === 'light' && dynamicStyles.languageOptionActive]}
            onPress={() => handleThemeChange('light')}
          >
            <View style={dynamicStyles.themeInfo}>
              <Ionicons name="sunny" size={24} color={theme.primary} />
              <Text style={dynamicStyles.languageName}>{t('settings.light')}</Text>
            </View>
            {themeMode === 'light' && (
              <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[dynamicStyles.languageOption, themeMode === 'dark' && dynamicStyles.languageOptionActive]}
            onPress={() => handleThemeChange('dark')}
          >
            <View style={dynamicStyles.themeInfo}>
              <Ionicons name="moon" size={24} color={theme.primary} />
              <Text style={dynamicStyles.languageName}>{t('settings.dark')}</Text>
            </View>
            {themeMode === 'dark' && (
              <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[dynamicStyles.languageOption, themeMode === 'auto' && dynamicStyles.languageOptionActive]}
            onPress={() => handleThemeChange('auto')}
          >
            <View style={dynamicStyles.themeInfo}>
              <Ionicons name="phone-portrait" size={24} color={theme.primary} />
              <Text style={dynamicStyles.languageName}>{t('settings.auto')}</Text>
            </View>
            {themeMode === 'auto' && (
              <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
            )}
          </TouchableOpacity>
        </View>

        <View style={dynamicStyles.infoCard}>
          <Ionicons name="information-circle" size={20} color={theme.info} />
          <Text style={dynamicStyles.infoText}>
            {t('settings.infoRestart')}
          </Text>
        </View>

        {/* Immersive Mode Section - Android only */}
        {Platform.OS === 'android' && (
          <View style={dynamicStyles.section}>
            <Text style={dynamicStyles.sectionTitle}>
              {t('settings.display')}
            </Text>

            <View style={dynamicStyles.settingRow}>
              <View style={dynamicStyles.settingInfo}>
                <Ionicons name="expand" size={24} color={theme.primary} />
                <View style={{ marginLeft: 16, flex: 1 }}>
                  <Text style={dynamicStyles.settingLabel}>
                    {t('settings.immersiveMode')}
                  </Text>
                  <Text style={dynamicStyles.settingDescription}>
                    {t('settings.immersiveModeDesc')}
                  </Text>
                </View>
              </View>
              <Switch
                value={immersiveModeEnabled}
                onValueChange={handleImmersiveModeToggle}
                trackColor={{ false: colors.border, true: colors.primary + '50' }}
                thumbColor={immersiveModeEnabled ? colors.primary : colors.textSecondary}
              />
            </View>
          </View>
        )}

        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('settings.notifications')}
          </Text>

          <View style={dynamicStyles.settingRow}>
            <View style={dynamicStyles.settingInfo}>
              <Ionicons name="notifications" size={24} color={theme.primary} />
              <Text style={dynamicStyles.settingLabel}>
                {t('settings.enableNotifications')}
              </Text>
            </View>
            <Switch
              value={notificationsEnabled}
              onValueChange={handleNotificationsToggle}
              trackColor={{ false: colors.border, true: colors.primary + '50' }}
              thumbColor={notificationsEnabled ? colors.primary : colors.textSecondary}
            />
          </View>

          {scheduledCount > 0 && (
            <View style={dynamicStyles.infoCard}>
              <Ionicons name="time" size={20} color={theme.info} />
              <Text style={dynamicStyles.infoText}>
                {scheduledCount} {t('settings.remindersScheduled')}
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={dynamicStyles.testButton}
            onPress={handleTestNotification}
          >
            <Ionicons name="paper-plane" size={20} color={theme.primary} />
            <Text style={dynamicStyles.testButtonText}>
              {t('settings.testNotifications')}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[dynamicStyles.testButton, { backgroundColor: theme.warning + '20', marginTop: 8 }]}
            onPress={handleDiagnoseNotifications}
          >
            <Ionicons name="bug" size={20} color={theme.warning} />
            <Text style={[dynamicStyles.testButtonText, { color: theme.warning }]}>
              🔍 Diagnostic complet
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[dynamicStyles.testButton, { backgroundColor: theme.success + '20', marginTop: 8 }]}
            onPress={handleCreateTestNotification}
          >
            <Ionicons name="time" size={20} color={theme.success} />
            <Text style={[dynamicStyles.testButtonText, { color: theme.success }]}>
              🧪 Test dans X minutes
            </Text>
          </TouchableOpacity>
        </View>

        {/* Data Management */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('settings.dataManagement')}
          </Text>

          {backupFiles.length > 0 && (
            <View style={dynamicStyles.infoCard}>
              <Ionicons name="archive" size={20} color={theme.info} />
              <Text style={dynamicStyles.infoText}>
                {backupFiles.length} {t('settings.backupsAvailable')}
              </Text>
            </View>
          )}

          {/* Liste des sauvegardes */}
          {backupFiles.length > 0 && (
            <View style={dynamicStyles.backupsList}>
              <Text style={dynamicStyles.backupsListTitle}>
                {t('settings.availableBackups')}
              </Text>
              {backupFiles.map(fileName => {
                const timestamp = formatBackupName(fileName);

                return (
                  <View key={fileName} style={dynamicStyles.backupItem}>
                    <TouchableOpacity
                      style={dynamicStyles.backupRestore}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('settings.restoreBackup')} · ${timestamp}`}
                      disabled={isImporting}
                      onPress={() => handleRestoreBackup(fileName, timestamp)}
                    >
                      <Ionicons name="time-outline" size={20} color={theme.primary} />
                      <Text style={dynamicStyles.backupText}>{timestamp}</Text>
                      <Ionicons name="download-outline" size={20} color={theme.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={dynamicStyles.backupDelete}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('settings.deleteBackup')} · ${timestamp}`}
                      disabled={isImporting}
                      onPress={() => handleDeleteBackup(fileName, timestamp)}
                    >
                      <Ionicons name="trash-outline" size={20} color={theme.danger} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={dynamicStyles.dataButton}
            onPress={handleExportData}
            disabled={isExporting}
          >
            {isExporting ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="cloud-upload-outline" size={24} color={theme.primary} />
            )}
            <Text style={dynamicStyles.dataButtonText}>
              {t('settings.exportAllData')}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={dynamicStyles.dataButton}
            onPress={handleImportData}
            disabled={isImporting}
          >
            {isImporting ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="cloud-download-outline" size={24} color={theme.primary} />
            )}
            <Text style={dynamicStyles.dataButtonText}>
              {t('settings.importData')}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={dynamicStyles.dataButton}
            onPress={handleCreateBackup}
          >
            <Ionicons name="save-outline" size={24} color={theme.primary} />
            <Text style={dynamicStyles.dataButtonText}>
              {t('settings.createBackup')}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* App Updates */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('settings.appUpdates')}
          </Text>

          <TouchableOpacity
            style={dynamicStyles.dataButton}
            onPress={handleCheckForUpdates}
          >
            <Ionicons name="cloud-download-outline" size={24} color={theme.primary} />
            <Text style={dynamicStyles.dataButtonText}>
              {t('settings.checkUpdates')}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={dynamicStyles.dataButton}
            onPress={handleRestartApp}
          >
            <Ionicons name="refresh-outline" size={24} color={theme.warning} />
            <Text style={dynamicStyles.dataButtonText}>
              {t('settings.restartApp')}
            </Text>
            <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <View style={dynamicStyles.section}>
          <TouchableOpacity
            style={dynamicStyles.logoutButton}
            onPress={handleLogout}
          >
            <Ionicons name="log-out-outline" size={20} color={theme.error} />
            <Text style={dynamicStyles.logoutButtonText}>
              {t('auth.logout')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerContainer: {
    paddingTop: 10,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: theme.border + '20',
  },
  header: {
    paddingHorizontal: 20,
  },
  welcomeText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 14,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginTop: 20,
  },
  sectionTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 16,
  },
  languageOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  languageOptionActive: {
    borderColor: theme.primary,
  },
  languageInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  themeInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  languageFlag: {
    fontSize: 32,
    marginRight: 16,
  },
  languageName: {
    ...typography.h3,
    color: theme.text,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: theme.info + '20',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    alignItems: 'flex-start',
  },
  infoText: {
    ...typography.body,
    color: theme.text,
    marginLeft: 12,
    flex: 1,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
  },
  settingInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  settingLabel: {
    ...typography.h3,
    color: theme.text,
  },
  settingDescription: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 4,
  },
  testButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.primary + '20',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
  },
  testButtonText: {
    ...typography.body,
    color: theme.primary,
    fontWeight: '600',
    marginLeft: 8,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
  },
  userAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: theme.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 60,
    height: 60,
  },
  userInfo: {
    marginLeft: 16,
    flex: 1,
  },
  userName: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 4,
  },
  userEmail: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.error + '10',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.error + '30',
  },
  logoutButtonText: {
    ...typography.body,
    color: theme.error,
    fontWeight: '600',
    marginLeft: 8,
  },
  dataButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
  },
  dataButtonText: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    marginLeft: 16,
    flex: 1,
  },
  backupsList: {
    marginTop: 16,
  },
  backupsListTitle: {
    ...typography.bodyBold,
    color: theme.text,
    marginBottom: 12,
  },
  backupItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingLeft: 16,
    paddingRight: 4,
    paddingVertical: 6,
    marginBottom: 8,
  },
  backupRestore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minHeight: 44,
  },
  backupDelete: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backupText: {
    ...typography.body,
    color: theme.text,
    flex: 1,
  },
});

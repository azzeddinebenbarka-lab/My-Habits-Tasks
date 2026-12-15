import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import { typography } from '../theme/typography';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { focusTimerService } from '../services/focusTimerService';
import { calculateCurrentStreak } from '../utils';
import { authService } from '../services/authService';
import { getUserProfile, getAllTasks, getAllHabits, updateUserProfile } from '../database/queries';

interface Stats {
  tasksCompleted: number;
  currentStreak: number;
  totalXP: number;
}

export default function ProfileScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const dynamicStyles = styles(theme);

  const [userName, setUserName] = useState('');
  const savingProfile = useRef(false);
  const [userLevel, setUserLevel] = useState('');
  const [email, setEmail] = useState('');
  const [bio, setBio] = useState('');
  const [dailyGoal, setDailyGoal] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [stats, setStats] = useState<Stats>({
    tasksCompleted: 0,
    currentStreak: 0,
    totalXP: 0,
  });

  const focusSeconds = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot).focusedSeconds;

  useEffect(() => {
    loadUserProfile();
    loadStats();
  }, []);
  const loadUserProfile = async () => {
    try {
      // Charger les données d'inscription
      const currentUser = authService.getCurrentUser();
      
      // Charger le profil depuis la base de données
      const dbProfile = getUserProfile();
      
      // Charger les préférences additionnelles depuis AsyncStorage
      const extraData = await AsyncStorage.getItem('userProfileExtra');
      const extra = extraData ? JSON.parse(extraData) : {};
      
      setUserName(currentUser?.name || dbProfile?.name || '');
      setUserLevel(dbProfile?.level?.toString() || '1');
      setEmail(currentUser?.email || '');
      setBio(extra.bio || '');
      setDailyGoal(extra.dailyGoal || '');
      setAvatarUri(extra.avatarUri || null);
    } catch (error) {
      console.error('Error loading profile:', error);
    }
  };

  const loadStats = () => {
    try {
      const tasks = getAllTasks();
      const habits = getAllHabits();
      const dbProfile = getUserProfile();

      // Tâches complétées
      const completedTasks = tasks.filter(t => t.status === 'completed').length;

      // Série actuelle (plus longue série parmi toutes les habitudes)
      let maxStreak = 0;
      habits.forEach(habit => {
        const streak = calculateCurrentStreak(habit.id);
        if (streak > maxStreak) maxStreak = streak;
      });

      // Total XP
      const totalXP = dbProfile?.xp || 0;

      setStats({
        tasksCompleted: completedTasks,
        currentStreak: maxStreak,
        totalXP: totalXP,
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const pickImage = async () => {
    try {
      // Demander la permission
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert(
          t('profile.error'),
          t('mealPlan.photoPermission')
        );
        return;
      }

      // Ouvrir la galerie
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setAvatarUri(result.assets[0].uri);
        
        // Sauvegarder immédiatement
        const extraData = await AsyncStorage.getItem('userProfileExtra');
        const extra = extraData ? JSON.parse(extraData) : {};
        extra.avatarUri = result.assets[0].uri;
        await AsyncStorage.setItem('userProfileExtra', JSON.stringify(extra));
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert(t('profile.error'), t('profile.avatarError'));
    }
  };

  const saveProfile = async () => {
    if (savingProfile.current) return;
    const name = userName.trim();
    const level = Number(userLevel);
    if (!name) {
      Alert.alert(t('common.error'), t('forms.profileNameRequired'));
      return;
    }
    if (!/^\d+$/.test(userLevel.trim()) || !Number.isSafeInteger(level) || level < 1) {
      Alert.alert(t('common.error'), t('forms.profileLevelInvalid'));
      return;
    }

    savingProfile.current = true;
    try {
      await authService.updateCurrentProfile(name, email.trim());
      // Mettre à jour le nom et le niveau dans la base de données
      updateUserProfile({
        name,
        level,
      });

      // Sauvegarder les préférences additionnelles
      const extra = {
        bio: bio,
        dailyGoal: dailyGoal,
        avatarUri: avatarUri,
        updatedAt: new Date().toISOString(),
      };
      await AsyncStorage.setItem('userProfileExtra', JSON.stringify(extra));
      
      setIsEditing(false);
      Alert.alert(
        t('profile.success'),
        t('profile.profileUpdated')
      );
      
      // Recharger les données
      loadUserProfile();
    } catch (error) {
      console.error('Error saving profile:', error);
      Alert.alert(
        t('profile.error'),
        t('profile.saveError')
      );
    } finally {
      savingProfile.current = false;
    }
  };

  const renderField = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    icon: string,
    multiline: boolean = false
  ) => (
    <View style={dynamicStyles.fieldContainer}>
      <View style={dynamicStyles.fieldHeader}>
        <Ionicons name={icon as any} size={20} color={theme.primary} />
        <Text style={dynamicStyles.fieldLabel}>{label}</Text>
      </View>
      {isEditing ? (
        <TextInput
          style={[
            dynamicStyles.input,
            multiline && { height: 80, textAlignVertical: 'top' },
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={label}
          placeholderTextColor={theme.textSecondary}
          multiline={multiline}
        />
      ) : (
        <Text style={dynamicStyles.fieldValue}>
          {value || t('profile.notSet')}
        </Text>
      )}
    </View>
  );

  return (
    <SafeAreaView style={dynamicStyles.container} edges={['top']}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <TouchableOpacity
            style={dynamicStyles.backButton}
            onPress={() => navigation.goBack()}
          >
            <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <View style={dynamicStyles.headerCenter}>
            <Text style={dynamicStyles.welcomeText}>{t('profile.myProfile')}</Text>
            <Text style={dynamicStyles.title}>{userName || t('profile.title')}</Text>
          </View>
          <TouchableOpacity
            style={dynamicStyles.editButton}
            onPress={() => {
              if (isEditing) {
                saveProfile();
              } else {
                setIsEditing(true);
              }
            }}
          >
            <Ionicons
              name={isEditing ? 'checkmark' : 'create-outline'}
              size={24}
              color={theme.primary}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={dynamicStyles.content} showsVerticalScrollIndicator={false}>
        {/* Avatar Section */}
        <View style={dynamicStyles.avatarSection}>
          <View style={dynamicStyles.avatarContainer}>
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
          <TouchableOpacity 
            style={dynamicStyles.changeAvatarButton}
            onPress={pickImage}
          >
            <Ionicons name="camera" size={20} color={theme.primary} />
            <Text style={dynamicStyles.changeAvatarText}>
              {t('profile.changeAvatar')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Profile Fields */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('profile.personalInfo')}
          </Text>
          {renderField(
            t('profile.name'),
            userName,
            setUserName,
            'person-outline'
          )}
          {renderField(
            t('profile.level'),
            userLevel,
            setUserLevel,
            'trophy-outline'
          )}
          {renderField(
            t('profile.email'),
            email,
            setEmail,
            'mail-outline'
          )}
        </View>

        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('profile.aboutYou')}
          </Text>
          {renderField(
            t('profile.bio'),
            bio,
            setBio,
            'text-outline',
            true
          )}
        </View>

        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('profile.preferences')}
          </Text>
          {renderField(
            t('profile.dailyGoal'),
            dailyGoal,
            setDailyGoal,
            'flag-outline'
          )}
        </View>

        {/* Statistics Section */}
        <View style={dynamicStyles.section}>
          <Text style={dynamicStyles.sectionTitle}>
            {t('profile.statistics')}
          </Text>
          <View style={dynamicStyles.statsGrid}>
            <View style={dynamicStyles.statCard}>
              <Ionicons name="checkmark-circle" size={32} color={theme.success} />
              <Text style={dynamicStyles.statValue}>{stats.tasksCompleted}</Text>
              <Text style={dynamicStyles.statLabel}>
                {t('profile.tasksCompleted')}
              </Text>
            </View>
            <View style={dynamicStyles.statCard}>
              <Ionicons name="flame" size={32} color={theme.warning} />
              <Text style={dynamicStyles.statValue}>{stats.currentStreak}</Text>
              <Text style={dynamicStyles.statLabel}>
                {t('profile.currentStreak')}
              </Text>
            </View>
            <View style={dynamicStyles.statCard}>
              <Ionicons name="star" size={32} color={theme.primary} />
              <Text style={dynamicStyles.statValue}>{stats.totalXP}</Text>
              <Text style={dynamicStyles.statLabel}>
                {t('profile.totalXP')}
              </Text>
            </View>
            <View style={dynamicStyles.statCard}>
              <Ionicons name="time" size={32} color={theme.info} />
              <Text style={dynamicStyles.statValue}>{(focusSeconds / 3600).toFixed(1)} h</Text>
              <Text style={dynamicStyles.statLabel}>
                {t('profile.focusTime')}
              </Text>
            </View>
          </View>
        </View>

        {/* Danger Zone */}
        <View style={[dynamicStyles.section, { marginBottom: 40 }]}>
          <Text style={[dynamicStyles.sectionTitle, { color: theme.error }]}>
            {t('profile.dangerZone')}
          </Text>
          <TouchableOpacity
            style={dynamicStyles.dangerButton}
            onPress={() => {
              Alert.alert(
                t('profile.resetData'),
                t('profile.resetConfirm'),
                [
                  { text: t('common.cancel'), style: 'cancel' },
                  {
                    text: t('profile.reset'),
                    style: 'destructive',
                    onPress: async () => {
                      try {
                        await AsyncStorage.removeItem('userProfileExtra');
                        setUserName('');
                        setUserLevel('1');
                        setEmail('');
                        setBio('');
                        setDailyGoal('');
                        loadUserProfile();
                        Alert.alert(t('profile.success'), t('profile.dataReset'));
                      } catch (error) {
                        console.error('Error resetting data:', error);
                      }
                    },
                  },
                ]
              );
            }}
          >
            <Ionicons name="trash-outline" size={20} color={theme.error} />
            <Text style={dynamicStyles.dangerButtonText}>
              {t('profile.resetData')}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (theme: any) =>
  StyleSheet.create({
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
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
    },
    headerCenter: {
      flex: 1,
      alignItems: 'center',
    },
    welcomeText: {
      ...typography.caption,
      color: theme.textSecondary,
      fontSize: 12,
      marginBottom: 2,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.cardBackground,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    title: {
      ...typography.h1,
      color: theme.text,
      fontSize: 24,
      fontWeight: '700',
    },
    editButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: theme.cardBackground,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 3,
    },
    content: {
      flex: 1,
    },
    avatarSection: {
      alignItems: 'center',
      paddingVertical: 30,
      backgroundColor: theme.cardBackground,
      marginBottom: 20,
    },
    avatarContainer: {
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 15,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.2,
      shadowRadius: 8,
      elevation: 5,
      overflow: 'hidden',
    },
    avatarImage: {
      width: '100%',
      height: '100%',
    },
    changeAvatarButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 20,
      backgroundColor: theme.primary + '15',
    },
    changeAvatarText: {
      ...typography.body,
      color: theme.primary,
      fontWeight: '600',
    },
    section: {
      marginHorizontal: 20,
      marginBottom: 25,
    },
    sectionTitle: {
      ...typography.h4,
      color: theme.text,
      marginBottom: 15,
    },
    fieldContainer: {
      marginBottom: 20,
    },
    fieldHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
    },
    fieldLabel: {
      ...typography.bodyBold,
      color: theme.text,
    },
    fieldValue: {
      ...typography.body,
      color: theme.textSecondary,
      padding: 15,
      backgroundColor: theme.cardBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.border,
    },
    input: {
      ...typography.body,
      color: theme.text,
      padding: 15,
      backgroundColor: theme.cardBackground,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.primary,
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    statCard: {
      flex: 1,
      minWidth: '45%',
      backgroundColor: theme.cardBackground,
      padding: 20,
      borderRadius: 16,
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
    },
    statValue: {
      ...typography.h3,
      color: theme.text,
      marginTop: 8,
      fontWeight: '700',
    },
    statLabel: {
      ...typography.caption,
      color: theme.textSecondary,
      textAlign: 'center',
      marginTop: 4,
    },
    dangerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      padding: 15,
      backgroundColor: theme.error + '10',
      borderRadius: 12,
      borderWidth: 1,
      borderColor: theme.error + '30',
    },
    dangerButtonText: {
      ...typography.bodyBold,
      color: theme.error,
    },
  });

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  I18nManager,
  Modal,
  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@weekly_challenges_completed';
const CUSTOM_CHALLENGES_KEY = '@custom_weekly_challenges';

interface CustomChallenge {
  weekNumber: number;
  ar: string;
  text: string;
  category: string;
}

export default function WeeklyChallengesScreen() {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const [completedChallenges, setCompletedChallenges] = useState<number[]>([]);
  const [customChallenges, setCustomChallenges] = useState<CustomChallenge[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<CustomChallenge | null>(null);
  const [formWeek, setFormWeek] = useState('');
  const [formArabic, setFormArabic] = useState('');
  const [formText, setFormText] = useState('');
  const [formCategory, setFormCategory] = useState('');

  useEffect(() => {
    loadCompletedChallenges();
    loadCustomChallenges();
  }, []);

  const loadCompletedChallenges = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      if (data) {
        setCompletedChallenges(JSON.parse(data));
      }
    } catch (error) {
      console.error('Error loading completed challenges:', error);
    }
  };

  const loadCustomChallenges = async () => {
    try {
      const data = await AsyncStorage.getItem(CUSTOM_CHALLENGES_KEY);
      if (data) {
        setCustomChallenges(JSON.parse(data));
      }
    } catch (error) {
      console.error('Error loading custom challenges:', error);
    }
  };

  const saveCustomChallenges = async (challenges: CustomChallenge[]) => {
    try {
      await AsyncStorage.setItem(CUSTOM_CHALLENGES_KEY, JSON.stringify(challenges));
      setCustomChallenges(challenges);
    } catch (error) {
      console.error('Error saving custom challenges:', error);
    }
  };

  const handleOpenAddModal = () => {
    setEditingChallenge(null);
    setFormWeek('');
    setFormArabic('');
    setFormText('');
    setFormCategory('');
    setShowAddModal(true);
  };

  const handleOpenEditModal = (challenge: CustomChallenge) => {
    setEditingChallenge(challenge);
    setFormWeek(challenge.weekNumber.toString());
    setFormArabic(challenge.ar);
    setFormText(challenge.text);
    setFormCategory(challenge.category);
    setShowAddModal(true);
  };

  const handleSaveChallenge = async () => {
    const weekNum = parseInt(formWeek);
    if (!formWeek || weekNum < 1 || weekNum > 52) {
      Alert.alert('Erreur', 'Veuillez entrer un numéro de semaine valide (1-52)');
      return;
    }
    if (!formArabic.trim() || !formText.trim()) {
      Alert.alert('Erreur', 'Veuillez remplir tous les champs');
      return;
    }

    const newChallenge: CustomChallenge = {
      weekNumber: weekNum,
      ar: formArabic.trim(),
      text: formText.trim(),
      category: formCategory.trim() || 'Défi personnalisé',
    };

    let updated: CustomChallenge[];
    if (editingChallenge) {
      updated = customChallenges.map(c => 
        c.weekNumber === editingChallenge.weekNumber ? newChallenge : c
      );
    } else {
      // Check if week already has custom challenge
      const existing = customChallenges.find(c => c.weekNumber === weekNum);
      if (existing) {
        Alert.alert('Erreur', 'Cette semaine a déjà un défi personnalisé');
        return;
      }
      updated = [...customChallenges, newChallenge];
    }

    await saveCustomChallenges(updated);
    setShowAddModal(false);
  };

  const handleDeleteChallenge = (weekNumber: number) => {
    Alert.alert(
      'Supprimer le défi',
      'Voulez-vous supprimer ce défi personnalisé ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            const updated = customChallenges.filter(c => c.weekNumber !== weekNumber);
            await saveCustomChallenges(updated);
          },
        },
      ]
    );
  };

  const toggleChallengeCompletion = async (weekNumber: number) => {
    try {
      let updated: number[];
      if (completedChallenges.includes(weekNumber)) {
        updated = completedChallenges.filter(w => w !== weekNumber);
      } else {
        updated = [...completedChallenges, weekNumber];
      }
      setCompletedChallenges(updated);
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch (error) {
      console.error('Error saving challenge completion:', error);
    }
  };

  const getCurrentWeekNumber = () => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1);
    const diff = now.getTime() - start.getTime();
    const oneWeek = 1000 * 60 * 60 * 24 * 7;
    return Math.ceil(diff / oneWeek);
  };

  const currentWeek = getCurrentWeekNumber();
  const isRTL = I18nManager.isRTL;

  const dynamicStyles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 60,
      paddingBottom: 20,
      backgroundColor: theme.primary,
    },
    headerTitle: {
      fontSize: 28,
      fontWeight: 'bold',
      color: '#fff',
      textAlign: isRTL ? 'right' : 'left',
    },
    currentWeekBadge: {
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderRadius: 12,
      padding: 12,
      marginTop: 10,
      gap: 8,
    },
    currentWeekText: {
      fontSize: 16,
      fontWeight: '600',
      color: '#fff',
    },
    content: {
      flex: 1,
    },
    challengesList: {
      padding: 15,
    },
    challengeCard: {
      backgroundColor: theme.cardBackground,
      borderRadius: 12,
      padding: 15,
      marginBottom: 12,
      borderLeftWidth: 4,
      flexDirection: isRTL ? 'row-reverse' : 'row',
      alignItems: 'center',
      gap: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 3,
      elevation: 2,
    },
    currentChallengeCard: {
      borderColor: theme.primary,
      borderWidth: 2,
      borderLeftWidth: 4,
    },
    completedChallengeCard: {
      opacity: 0.7,
    },
    checkboxContainer: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: theme.textSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxCompleted: {
      backgroundColor: '#4CAF50',
      borderColor: '#4CAF50',
    },
    challengeContent: {
      flex: 1,
    },
    weekNumber: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      marginBottom: 4,
      textAlign: isRTL ? 'right' : 'left',
    },
    challengeText: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 2,
      textAlign: isRTL ? 'right' : 'left',
    },
    challengeTextCompleted: {
      textDecorationLine: 'line-through',
      opacity: 0.6,
    },
    categoryText: {
      fontSize: 11,
      color: theme.textSecondary,
      marginTop: 4,
      textAlign: isRTL ? 'right' : 'left',
    },
    currentBadge: {
      backgroundColor: theme.primary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
      alignSelf: 'flex-start',
      marginBottom: 4,
    },
    currentBadgeText: {
      fontSize: 10,
      fontWeight: 'bold',
      color: '#fff',
    },
    fab: {
      position: 'absolute',
      bottom: 30,
      right: 30,
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: theme.primary,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 8,
      elevation: 8,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContainer: {
      width: '90%',
      maxWidth: 400,
      backgroundColor: theme.cardBackground,
      borderRadius: 20,
      padding: 24,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3,
      shadowRadius: 10,
      elevation: 10,
    },
    modalTitle: {
      fontSize: 22,
      fontWeight: 'bold',
      color: theme.text,
      marginBottom: 20,
      textAlign: 'center',
    },
    formGroup: {
      marginBottom: 16,
    },
    label: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 8,
    },
    input: {
      backgroundColor: theme.background,
      borderRadius: 10,
      padding: 12,
      fontSize: 15,
      color: theme.text,
      borderWidth: 1,
      borderColor: theme.border,
    },
    modalButtons: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 20,
    },
    modalButton: {
      flex: 1,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    cancelButton: {
      backgroundColor: theme.border,
    },
    saveButton: {
      backgroundColor: theme.primary,
    },
    buttonText: {
      fontSize: 16,
      fontWeight: '600',
      color: '#fff',
    },
  });

  const renderChallenge = (weekNumber: number) => {
    // Check for custom challenge first
    const customChallenge = customChallenges.find(c => c.weekNumber === weekNumber);
    const defaultChallenge = (t as any)(`weeklyChallenges.challenges.${weekNumber}`);
    
    const isCompleted = completedChallenges.includes(weekNumber);
    const isCurrent = weekNumber === currentWeek;
    const isCustom = !!customChallenge;
    
    // Get the appropriate language text
    let challengeText: string;
    let arabicText: string;
    let category: string;
    
    if (customChallenge) {
      challengeText = customChallenge.text;
      arabicText = customChallenge.ar;
      category = customChallenge.category;
    } else {
      challengeText = language === 'fr' ? defaultChallenge.fr : defaultChallenge.en;
      arabicText = defaultChallenge.ar;
      category = defaultChallenge.category;
    }

    return (
      <View
        key={weekNumber}
        style={[
          dynamicStyles.challengeCard,
          isCurrent && dynamicStyles.currentChallengeCard,
          isCompleted && dynamicStyles.completedChallengeCard,
        ]}
      >
        <TouchableOpacity
          style={[
            dynamicStyles.checkboxContainer,
            isCompleted && dynamicStyles.checkboxCompleted,
          ]}
          onPress={() => toggleChallengeCompletion(weekNumber)}
          activeOpacity={0.7}
        >
          {isCompleted && (
            <Ionicons name="checkmark" size={20} color="#fff" />
          )}
        </TouchableOpacity>
        
        <View style={dynamicStyles.challengeContent}>
          {isCurrent && (
            <View style={dynamicStyles.currentBadge}>
              <Text style={dynamicStyles.currentBadgeText}>
                {t('weeklyChallenges.currentWeek')}
              </Text>
            </View>
          )}
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={dynamicStyles.weekNumber}>
                {t('weeklyChallenges.week')} {weekNumber}
              </Text>
              <Text style={[
                dynamicStyles.challengeText,
                isCompleted && dynamicStyles.challengeTextCompleted,
              ]}>
                {arabicText} | {challengeText}
              </Text>
              <Text style={dynamicStyles.categoryText} numberOfLines={1}>
                {category}
              </Text>
            </View>
            {isCustom && (
              <View style={{ flexDirection: 'row', gap: 8, marginLeft: 8 }}>
                <TouchableOpacity 
                  onPress={() => handleOpenEditModal(customChallenge!)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="create-outline" size={20} color={theme.primary} />
                </TouchableOpacity>
                <TouchableOpacity 
                  onPress={() => handleDeleteChallenge(weekNumber)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <Ionicons name="trash-outline" size={20} color="#FF3B30" />
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <Text style={dynamicStyles.headerTitle}>
          {t('weeklyChallenges.title')}
        </Text>
        <View style={dynamicStyles.currentWeekBadge}>
          <Ionicons name="calendar-outline" size={20} color="#fff" />
          <Text style={dynamicStyles.currentWeekText}>
            {t('weeklyChallenges.week')} {currentWeek} / 52
          </Text>
          <Text style={dynamicStyles.currentWeekText}>•</Text>
          <Text style={dynamicStyles.currentWeekText}>
            {completedChallenges.length} / 52 {t('weeklyChallenges.completed')}
          </Text>
        </View>
      </View>

      {/* Challenges List */}
      <ScrollView 
        style={dynamicStyles.content}
        contentContainerStyle={dynamicStyles.challengesList}
        showsVerticalScrollIndicator={false}
      >
        {Array.from({ length: 52 }, (_, i) => i + 1).map(weekNumber => 
          renderChallenge(weekNumber)
        )}
      </ScrollView>
      {/* FAB */}
      <TouchableOpacity 
        style={dynamicStyles.fab}
        onPress={handleOpenAddModal}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add/Edit Challenge Modal */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContainer}>
            <Text style={dynamicStyles.modalTitle}>
              {editingChallenge ? 'Modifier le défi' : 'Ajouter un défi'}
            </Text>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>Semaine (1-52)</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formWeek}
                onChangeText={setFormWeek}
                placeholder="Ex: 1"
                keyboardType="number-pad"
                placeholderTextColor={theme.textSecondary}
                editable={!editingChallenge}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>Texte en Arabe</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formArabic}
                onChangeText={setFormArabic}
                placeholder="النص بالعربية"
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>Texte (FR/EN)</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formText}
                onChangeText={setFormText}
                placeholder="Texte du défi"
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>Catégorie (optionnel)</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formCategory}
                onChangeText={setFormCategory}
                placeholder="Ex: 🌱 Santé"
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={dynamicStyles.buttonText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={handleSaveChallenge}
              >
                <Text style={dynamicStyles.buttonText}>
                  {editingChallenge ? 'Modifier' : 'Ajouter'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>    </View>
  );
}

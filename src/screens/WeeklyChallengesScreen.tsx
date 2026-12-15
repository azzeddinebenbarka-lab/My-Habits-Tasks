import { lavenderAction, lavenderCard, lavenderTheme } from '../theme/lavender';
import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Image,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,

  TextInput,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import {
  getChallengeWeek,
  getChallengeWeekCount,
  loadCompletedChallenges,
  loadCustomChallenges,
  resolveChallenge,
  saveCustomChallenges,
  toggleCompletedChallenge,
  type CustomChallenge,
} from '../services/weeklyChallenges';

export default function WeeklyChallengesScreen() {
  const { theme: appTheme, isDark } = useTheme();
  const theme = lavenderTheme(appTheme, isDark);
  const { t, language } = useTranslation();
  const [completedChallenges, setCompletedChallenges] = useState<number[]>([]);
  const [customChallenges, setCustomChallenges] = useState<CustomChallenge[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingChallenge, setEditingChallenge] = useState<CustomChallenge | null>(null);
  const [formWeek, setFormWeek] = useState('');
  const [formArabic, setFormArabic] = useState('');
  const [formText, setFormText] = useState('');
  const [formCategory, setFormCategory] = useState('');
  const [filter, setFilter] = useState<'pending' | 'completed' | 'all'>('pending');

  const { year, week: currentWeek } = getChallengeWeek(new Date());
  const weekCount = getChallengeWeekCount(year);
  const completed = new Set(completedChallenges);
  const weeks = Array.from({ length: weekCount }, (_, index) => index + 1)
    .filter(week => filter === 'all' || completed.has(week) === (filter === 'completed'));
  const progress = Math.min(1, completed.size / weekCount);
  const locale = t('common.locale');

  useEffect(() => {
    let active = true;
    loadCompletedChallenges(year).then(challenges => {
      if (active) setCompletedChallenges(challenges);
    }).catch(error => console.error('Error loading challenge completion:', error));
    loadCustomChallenges().then(challenges => {
      if (active) setCustomChallenges(challenges);
    }).catch(error => console.error('Error loading custom challenges:', error));
    return () => { active = false; };
  }, [year]);

  const savingChallenges = useRef(false);

  const persistCustomChallenges = async (challenges: CustomChallenge[]): Promise<boolean> => {
    if (savingChallenges.current) return false;
    savingChallenges.current = true;
    try {
      await saveCustomChallenges(challenges);
      setCustomChallenges(challenges);
      return true;
    } catch (error) {
      console.error('Error saving custom challenges:', error);
      Alert.alert(t('common.error'), t('weeklyChallenges.saveFailed'));
      return false;
    } finally {
      savingChallenges.current = false;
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
    const weekNum = Number(formWeek.trim());
    if (!Number.isInteger(weekNum) || weekNum < 1 || weekNum > weekCount) {
      Alert.alert(t('common.error'), t('weeklyChallenges.weekRange', { max: weekCount }));
      return;
    }
    if (customChallenges.some(challenge => challenge.weekNumber === weekNum
      && challenge.weekNumber !== editingChallenge?.weekNumber)) {
      Alert.alert(t('common.error'), t('weeklyChallenges.duplicateWeek'));
      return;
    }
    if (!formArabic.trim() || !formText.trim()) {
      Alert.alert(t('common.error'), t('forms.challengeTextRequired'));
      return;
    }

    const newChallenge: CustomChallenge = {
      weekNumber: weekNum,
      ar: formArabic.trim(),
      text: formText.trim(),
      category: formCategory.trim() || t('forms.customChallenge'),
    };

    const updated = editingChallenge
      ? customChallenges.map(challenge => challenge.weekNumber === editingChallenge.weekNumber ? newChallenge : challenge)
      : [...customChallenges, newChallenge];
    if (await persistCustomChallenges(updated)) setShowAddModal(false);
  };

  const handleDeleteChallenge = (weekNumber: number) => {
    Alert.alert(
      t('weeklyChallenges.deleteChallenge'),
      t('weeklyChallenges.confirmDeleteChallenge'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            const updated = customChallenges.filter(c => c.weekNumber !== weekNumber);
            await persistCustomChallenges(updated);
          },
        },
      ]
    );
  };

  const toggleChallengeCompletion = async (weekNumber: number) => {
    try {
      setCompletedChallenges(await toggleCompletedChallenge(year, weekNumber));
    } catch (error) {
      console.error('Error saving challenge completion:', error);
      Alert.alert(t('common.error'), t('weeklyChallenges.saveFailed'));
    }
  };

  const isRTL = language === 'ar';

  const dynamicStyles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.background,
    },
    header: {
      paddingHorizontal: 14,
      paddingTop: 13,
      paddingBottom: 8,
      gap: 8,
    },
    headerTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: theme.text,
      textAlign: isRTL ? 'right' : 'left',
    },
    currentWeekBadge: {
      ...lavenderCard,
      backgroundColor: theme.cardBackground,
      borderRadius: 16,
      padding: 11,
      gap: 8,
    },
    currentWeekText: {
      fontSize: 13,
      fontWeight: '600',
      color: theme.text,
    },
    content: {
      flex: 1,
    },
    challengesList: {
      paddingHorizontal: 14,
      paddingBottom: 90,
    },
    challengeCard: {
      ...lavenderCard,
      backgroundColor: theme.cardBackground,
      borderRadius: 12,
      padding: 11,
      marginBottom: 8,
      borderStartWidth: 2,
      borderStartColor: theme.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    currentChallengeCard: {
      borderColor: theme.primary,
      borderWidth: 1,
      borderStartWidth: 3,
    },
    completedChallengeCard: {
      borderStartColor: theme.success,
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
      fontSize: 14,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 2,
      textAlign: isRTL ? 'right' : 'left',
    },
    challengeTextCompleted: {
      color: theme.textSecondary,
    },
    categoryText: {
      fontSize: 11,
      color: theme.textSecondary,
      marginTop: 4,
      textAlign: isRTL ? 'right' : 'left',
    },
    currentBadge: {
      backgroundColor: lavenderAction,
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
      end: 18,
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: lavenderAction,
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
    intro: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingStart: 9 },
    introText: { flex: 1, color: theme.textSecondary, fontSize: 14 },
    trophy: { width: 69, height: 61, resizeMode: 'contain' },
    summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    track: { height: 7, overflow: 'hidden', borderRadius: 5, backgroundColor: theme.border },
    fill: { height: '100%', borderRadius: 5, backgroundColor: lavenderAction },
    summaryTotals: { flexDirection: 'row', justifyContent: 'space-between' },
    filters: { flexDirection: 'row', padding: 3, gap: 3, borderRadius: 19, backgroundColor: theme.cardBackground },
    filter: { flex: 1, minHeight: 37, justifyContent: 'center', alignItems: 'center', borderRadius: 16 },
    filterText: { textAlign: 'center', fontSize: 12, fontWeight: '700', color: theme.text },
  });

  const renderChallenge = (weekNumber: number) => {
    const customChallenge = customChallenges.find(challenge => challenge.weekNumber === weekNumber);
    const isCompleted = completedChallenges.includes(weekNumber);
    const isCurrent = weekNumber === currentWeek;
    const challenge = resolveChallenge(weekNumber, language, customChallenges);
    if (!challenge) return null;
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
          accessibilityRole="checkbox"
          accessibilityLabel={isRTL ? challenge.ar : challenge.text}
          accessibilityState={{ checked: isCompleted }}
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
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={dynamicStyles.weekNumber}>
                {t('weeklyChallenges.week')} {weekNumber}
              </Text>
              <Text style={[
                dynamicStyles.challengeText,
                isCompleted && dynamicStyles.challengeTextCompleted,
              ]}>
                {isRTL ? challenge.ar : challenge.text}
              </Text>
              {!isRTL && challenge.ar !== challenge.text && (
                <Text style={dynamicStyles.challengeText}>{challenge.ar}</Text>
              )}
              <Text style={dynamicStyles.categoryText} numberOfLines={1}>
                {challenge.category}
              </Text>
            </View>
            {customChallenge && (
              <View style={{ flexDirection: 'row', gap: 8, marginStart: 8 }}>
                <TouchableOpacity 
                  onPress={() => handleOpenEditModal(customChallenge)}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <DrawerMenuButton />
          <Text style={[dynamicStyles.headerTitle, { flex: 1 }]}>
            {t('weeklyChallenges.title')}
          </Text>
        </View>
        <View style={dynamicStyles.intro}>
          <Text style={dynamicStyles.introText}>{t('weeklyChallenges.intro')}</Text>
          <Image accessible={false} source={require('../../assets/home-trophy.png')} style={dynamicStyles.trophy} />
        </View>
        <View style={dynamicStyles.currentWeekBadge}>
          <View style={dynamicStyles.summaryRow}>
            <Ionicons name="calendar-outline" size={20} color={theme.primary} />
            <Text style={dynamicStyles.currentWeekText}>
              {t('weeklyChallenges.week')} {currentWeek} / {weekCount} · {year}
            </Text>
          </View>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: weekCount, now: Math.min(completed.size, weekCount) }} style={dynamicStyles.track}>
            <View style={[dynamicStyles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <View style={dynamicStyles.summaryTotals}>
            <Text style={dynamicStyles.currentWeekText}>{completed.size} / {weekCount} {t('weeklyChallenges.completed')}</Text>
            <Text style={dynamicStyles.currentWeekText}>{progress.toLocaleString(locale, { style: 'percent', maximumFractionDigits: 0 })}</Text>
          </View>
        </View>
        <View style={dynamicStyles.filters}>
          {(['pending', 'completed', 'all'] as const).map(option => (
            <TouchableOpacity key={option} accessibilityRole="tab" accessibilityState={{ selected: filter === option }}
              style={[dynamicStyles.filter, filter === option && { backgroundColor: lavenderAction }]} onPress={() => setFilter(option)}>
              <Text style={[dynamicStyles.filterText, filter === option && { color: '#FFF' }]}>
                {t(option === 'pending' ? 'goalHistory.inProgress' : option === 'completed' ? 'weeklyChallenges.completed' : 'tasks.all')}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Challenges List */}
      <ScrollView 
        style={dynamicStyles.content}
        contentContainerStyle={dynamicStyles.challengesList}
        showsVerticalScrollIndicator={false}
      >
        {weeks.map(renderChallenge)}
        {weeks.length === 0 && <Text style={dynamicStyles.introText}>{t('weeklyChallenges.emptyFilter')}</Text>}
      </ScrollView>
      {/* FAB */}
      <TouchableOpacity 
        accessibilityRole="button"
        accessibilityLabel={t('weeklyChallenges.addChallenge')}
        style={dynamicStyles.fab}
        onPress={handleOpenAddModal}
      >
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add/Edit Challenge Modal */}
      <LocalizedModal visible={showAddModal} transparent animationType="fade">
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContainer}>
            <Text style={dynamicStyles.modalTitle}>
              {t(editingChallenge ? 'weeklyChallenges.editChallenge' : 'weeklyChallenges.addChallenge')}
            </Text>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>{t('weeklyChallenges.weekField', { max: weekCount })}</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formWeek}
                onChangeText={setFormWeek}
                placeholder={t('weeklyChallenges.weekExample')}
                keyboardType="number-pad"
                placeholderTextColor={theme.textSecondary}
                editable={!editingChallenge}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>{t('weeklyChallenges.arabicText')}</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formArabic}
                onChangeText={setFormArabic}
                placeholder="النص بالعربية"
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>{t('weeklyChallenges.translationText')}</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formText}
                onChangeText={setFormText}
                placeholder={t('weeklyChallenges.challengeText')}
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.formGroup}>
              <Text style={dynamicStyles.label}>{t('shopping.categoryOptional')}</Text>
              <TextInput
                style={dynamicStyles.input}
                value={formCategory}
                onChangeText={setFormCategory}
                placeholder={t('weeklyChallenges.categoryExample')}
                placeholderTextColor={theme.textSecondary}
              />
            </View>

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowAddModal(false)}
              >
                <Text style={dynamicStyles.buttonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={handleSaveChallenge}
              >
                <Text style={dynamicStyles.buttonText}>
                {t(editingChallenge ? 'common.edit' : 'common.add')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>
    </View>
  );
}

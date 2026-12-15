import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useEffect, useCallback } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,

  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { YearlyGoal, GoalCategory, GoalMilestone, GoalProgressEntry } from '../types';
import { useTranslation } from '../i18n';
import type { RootStackParamList } from '../navigation/types';
import {
  createYearlyGoal,
  getYearlyGoals,
  updateYearlyGoal,
  deleteYearlyGoal,
  updateGoalProgress,
  calculateGoalProgress,
  getGoalProgressHistory,
  toggleGoalCompletion,
  getGoalMilestones,
  getGoalMilestoneCounts,
  addGoalMilestone,
  renameGoalMilestone,
  toggleGoalMilestone,
  deleteGoalMilestone,
  copyYearlyGoal,
} from '../database/queries';

const GOAL_CATEGORIES = [
  { name: 'Voyage', key: 'travel', icon: '✈️', color: '#FF6B6B' },
  { name: 'Finance', key: 'finance', icon: '💰', color: '#4ECDC4' },
  { name: 'Spiritualité', key: 'spirituality', icon: '🤲', color: '#95E1D3' },
  { name: 'Santé', key: 'health', icon: '💪', color: '#F38181' },
  { name: 'Développement', key: 'development', icon: '📚', color: '#AA96DA' },
  { name: 'Carrière', key: 'career', icon: '💼', color: '#FCBAD3' },
  { name: 'Relations', key: 'relationships', icon: '👥', color: '#A8D8EA' },
  { name: 'Loisirs', key: 'leisure', icon: '🎨', color: '#FFD93D' },
  { name: 'Habitudes', key: 'habits', icon: '⚡', color: '#6BCB77' },
  { name: 'Impact', key: 'impact', icon: '❤️', color: '#FF6B9D' },
];

const GOAL_ICONS = [
  '🎯', '✈️', '💰', '🤲', '💪', '📚', '💼', '👥', '🎨', '⚡',
  '❤️', '🏆', '🌟', '🔥', '💡', '🎓', '🏃', '🧘', '🍎', '💻',
  '🎵', '📝', '🏠', '🌍', '🚀', '⭐', '🌈', '🎁', '💎', '🔔',
  '📱', '☀️', '🌙', '🎪', '🎬', '📷', '🎮', '🏋️', '🧠', '💚',
];

export default function GoalsScreen({ route, navigation }: NativeStackScreenProps<RootStackParamList, 'Goals'>) {
  const { theme } = useTheme();
  const { t, language } = useTranslation();
  const [selectedYear, setSelectedYear] = useState(route.params?.createForYear ?? new Date().getFullYear());
  const [selectedCategory, setSelectedCategory] = useState<string>('Tous');
  const [goals, setGoals] = useState<YearlyGoal[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingGoal, setEditingGoal] = useState<YearlyGoal | null>(null);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [selectedGoalForProgress, setSelectedGoalForProgress] = useState<YearlyGoal | null>(null);
  const [history, setHistory] = useState<{ title: string; entries: GoalProgressEntry[] } | null>(null);
  const [milestoneGoal, setMilestoneGoal] = useState<YearlyGoal | null>(null);
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [milestoneCounts, setMilestoneCounts] = useState<Record<number, { total: number; completed: number }>>({});
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [editingMilestone, setEditingMilestone] = useState<number | null>(null);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [goalToCopy, setGoalToCopy] = useState<YearlyGoal | null>(null);
  const [copyToYear, setCopyToYear] = useState(new Date().getFullYear() + 1);

  // Form state
  const [formCategory, setFormCategory] = useState<string>('Voyage');
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [descriptionItems, setDescriptionItems] = useState<Array<{text: string, completed: boolean}>>([]);
  const [newDescriptionItem, setNewDescriptionItem] = useState('');
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [formTargetValue, setFormTargetValue] = useState('');
  const [formCurrentValue, setFormCurrentValue] = useState('0');
  const [formUnit, setFormUnit] = useState('');
  const [formIcon, setFormIcon] = useState('🎯');

  useEffect(() => {
    loadGoals();
  }, [selectedYear]);

  const loadGoals = () => {
    const allGoals = getYearlyGoals(selectedYear);
    setGoals(allGoals);
    setMilestoneCounts(Object.fromEntries(getGoalMilestoneCounts(selectedYear).map(count => [count.goal_id, count])));
  };

  const filteredGoals = selectedCategory === 'Tous' 
    ? goals 
    : goals.filter(g => g.category === selectedCategory);

  const handleOpenCreateModal = useCallback(() => {
    setEditingGoal(null);
    setFormCategory('Voyage');
    setFormTitle('');
    setFormDescription('');
    setDescriptionItems([]);
    setNewDescriptionItem('');
    setFormTargetValue('');
    setFormCurrentValue('0');
    setFormUnit('');
    setFormIcon('🎯');
    setShowModal(true);
  }, []);

  const createForYear = route.params?.createForYear;
  useEffect(() => {
    if (createForYear === undefined) return;
    setSelectedYear(createForYear);
    handleOpenCreateModal();
    navigation.setParams({ createForYear: undefined });
  }, [createForYear, handleOpenCreateModal, navigation]);

  const handleOpenEditModal = (goal: YearlyGoal) => {
    setEditingGoal(goal);
    setFormCategory(goal.category);
    setFormTitle(goal.title);
    setFormDescription(goal.description || '');
    // Parse description items if they exist (stored as JSON)
    try {
      const items = goal.description ? JSON.parse(goal.description) : [];
      if (Array.isArray(items)) {
        // Support both old format (string[]) and new format ({text, completed}[])
        const formattedItems = items.map(item => 
          typeof item === 'string' 
            ? { text: item, completed: false }
            : item
        );
        setDescriptionItems(formattedItems);
      } else {
        setDescriptionItems([]);
      }
    } catch {
      setDescriptionItems([]);
    }
    setNewDescriptionItem('');
    setFormTargetValue(goal.target_value || '');
    setFormCurrentValue(goal.current_value || '0');
    setFormUnit(goal.unit || '');
    setFormIcon(goal.icon || '🎯');
    setShowModal(true);
  };

  const handleAddDescriptionItem = () => {
    if (newDescriptionItem.trim()) {
      setDescriptionItems([...descriptionItems, { text: newDescriptionItem.trim(), completed: false }]);
      setNewDescriptionItem('');
    }
  };

  const handleRemoveDescriptionItem = (index: number) => {
    setDescriptionItems(descriptionItems.filter((_, i) => i !== index));
  };

  const handleToggleDescriptionItem = (index: number) => {
    setDescriptionItems(descriptionItems.map((item, i) => 
      i === index ? { ...item, completed: !item.completed } : item
    ));
  };

  const handleStartEditItem = (index: number) => {
    setEditingItemIndex(index);
    setEditingItemText(descriptionItems[index].text);
  };

  const handleSaveEditItem = () => {
    if (editingItemIndex !== null && editingItemText.trim()) {
      setDescriptionItems(descriptionItems.map((item, i) => 
        i === editingItemIndex ? { ...item, text: editingItemText.trim() } : item
      ));
      setEditingItemIndex(null);
      setEditingItemText('');
    }
  };

  const handleCancelEditItem = () => {
    setEditingItemIndex(null);
    setEditingItemText('');
  };

  const handleSaveGoal = () => {
    if (!formTitle.trim()) {
      Alert.alert(t('common.error'), t('forms.goalTitleRequired'));
      return;
    }

    const categoryData = GOAL_CATEGORIES.find(c => c.name === formCategory);
    // Store description items as JSON string
    const descriptionData = descriptionItems.length > 0 ? JSON.stringify(descriptionItems) : '';

    const target = formTargetValue.trim();
    const shouldRecalculate = editingGoal && (
      target !== (editingGoal.target_value ?? '') || formCurrentValue !== (editingGoal.current_value ?? '0')
    );
    const progress = target ? calculateGoalProgress(formCurrentValue, target) : 0;
    if ((!editingGoal || shouldRecalculate) && progress === null) {
      Alert.alert(t('common.error'), t('goalHistory.invalidProgress'));
      return;
    }

    try {
      if (editingGoal) {
        updateYearlyGoal(editingGoal.id, {
          category: formCategory,
          title: formTitle.trim(),
          description: descriptionData,
          target_value: target,
          current_value: formCurrentValue,
          unit: formUnit.trim(),
          icon: formIcon,
          color: categoryData?.color,
          ...(shouldRecalculate && {
            progress: target ? progress ?? 0 : editingGoal.is_completed ? 100 : 0,
            is_completed: target ? Number(progress === 100) : editingGoal.is_completed,
          }),
        });
      } else {
        createYearlyGoal({
          category: formCategory,
          title: formTitle.trim(),
          description: descriptionData,
          target_value: target,
          current_value: formCurrentValue,
          unit: formUnit.trim(),
          icon: formIcon,
          color: categoryData?.color,
          year: selectedYear,
        });
      }
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }

    loadGoals();
    setShowModal(false);
  };

  const handleDeleteGoal = (goal: YearlyGoal) => {
    Alert.alert(
      t('goals.deleteGoal'),
      t('goals.confirmDelete', { title: goal.title }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteYearlyGoal(goal.id);
            loadGoals();
          },
        },
      ]
    );
  };

  const handleOpenProgressModal = (goal: YearlyGoal) => {
    setSelectedGoalForProgress(goal);
    setFormCurrentValue(goal.current_value || '0');
    setShowProgressModal(true);
  };

  const handleUpdateProgress = () => {
    if (selectedGoalForProgress) {
      if (!updateGoalProgress(selectedGoalForProgress.id, formCurrentValue)) {
        Alert.alert(t('common.error'), t('goalHistory.invalidProgress'));
        return;
      }
      loadGoals();
      setShowProgressModal(false);
    }
  };

  const handleToggleComplete = (goal: YearlyGoal) => {
    toggleGoalCompletion(goal.id, goal.is_completed !== 1);
    loadGoals();
  };

  const handleOpenCopyModal = (goal: YearlyGoal) => {
    setGoalToCopy(goal);
    setCopyToYear(new Date().getFullYear() + 1);
    setShowCopyModal(true);
  };

  const handleCopyGoal = () => {
    if (!goalToCopy) return;

    copyYearlyGoal(goalToCopy, copyToYear);

    Alert.alert(
      t('common.success'),
      t('goals.copied', { title: goalToCopy.title, year: copyToYear }),
      [
        { 
          text: t('goals.view'),
          onPress: () => {
            setShowCopyModal(false);
            setSelectedYear(copyToYear);
          }
        },
        { 
          text: 'OK',
          onPress: () => setShowCopyModal(false)
        }
      ]
    );
  };

  const getCategoryStats = () => {
    const stats: { [key: string]: { total: number; completed: number } } = {};
    goals.forEach(goal => {
      if (!stats[goal.category]) {
        stats[goal.category] = { total: 0, completed: 0 };
      }
      stats[goal.category].total++;
      if (goal.is_completed === 1) {
        stats[goal.category].completed++;
      }
    });
    return stats;
  };

  const categoryStats = getCategoryStats();
  const totalGoals = goals.length;
  const completedGoals = goals.filter(g => g.is_completed === 1).length;
  const overallProgress = totalGoals > 0 ? Math.round((completedGoals / totalGoals) * 100) : 0;

  const openMilestones = (goal: YearlyGoal) => {
    setMilestones(getGoalMilestones(goal.id));
    setMilestoneTitle('');
    setEditingMilestone(null);
    setMilestoneGoal(goal);
  };

  const changeMilestones = (change: (goalId: number) => void): boolean => {
    if (!milestoneGoal) return false;
    try {
      change(milestoneGoal.id);
      setMilestones(getGoalMilestones(milestoneGoal.id));
      loadGoals();
      return true;
    } catch (error) {
      console.error('Error updating goal milestones:', error);
      Alert.alert(t('common.error'), t('milestones.saveError'));
      return false;
    }
  };

  const saveMilestone = () => {
    if (!milestoneTitle.trim()) return;
    if (changeMilestones(goalId => {
      if (editingMilestone === null) addGoalMilestone(goalId, milestoneTitle);
      else renameGoalMilestone(goalId, editingMilestone, milestoneTitle);
    })) {
      setMilestoneTitle('');
      setEditingMilestone(null);
    }
  };

  const confirmDeleteMilestone = (entry: GoalMilestone) => {
    Alert.alert(t('milestones.delete'), entry.title, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        if (changeMilestones(goalId => deleteGoalMilestone(goalId, entry.id)) && editingMilestone === entry.id) {
          setEditingMilestone(null);
          setMilestoneTitle('');
        }
      } },
    ]);
  };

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
      marginBottom: 10,
    },
    yearSelector: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderRadius: 12,
      padding: 12,
      marginBottom: 15,
    },
    yearButton: {
      padding: 8,
    },
    yearText: {
      fontSize: 20,
      fontWeight: '600',
      color: '#fff',
    },
    statsContainer: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      backgroundColor: 'rgba(255,255,255,0.2)',
      borderRadius: 12,
      padding: 15,
    },
    statItem: {
      alignItems: 'center',
    },
    statValue: {
      fontSize: 24,
      fontWeight: 'bold',
      color: '#fff',
    },
    statLabel: {
      fontSize: 12,
      color: '#fff',
      opacity: 0.9,
      marginTop: 4,
    },
    categoryFilters: {
      paddingVertical: 15,
      paddingStart: 20,
      backgroundColor: theme.cardBackground,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
    },
    categoryScroll: {
      flexDirection: 'row',
    },
    categoryChip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      marginEnd: 10,
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
    },
    categoryChipActive: {
      backgroundColor: theme.primary,
      borderColor: theme.primary,
    },
    categoryChipText: {
      fontSize: 14,
      color: theme.text,
      fontWeight: '500',
    },
    categoryChipTextActive: {
      color: '#fff',
    },
    content: {
      flex: 1,
    },
    goalsList: {
      padding: 20,
    },
    goalCard: {
      backgroundColor: theme.cardBackground,
      borderRadius: 12,
      padding: 16,
      marginBottom: 15,
      borderStartWidth: 4,
    },
    goalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 10,
    },
    goalInfo: {
      flex: 1,
      marginEnd: 10,
    },
    goalTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 5,
    },
    goalIcon: {
      fontSize: 24,
      marginEnd: 8,
    },
    goalTitle: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.text,
      flex: 1,
    },
    goalDescription: {
      fontSize: 14,
      color: theme.textSecondary,
      marginTop: 4,
    },
    goalItemsList: {
      marginTop: 8,
      gap: 6,
    },
    goalItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    goalItemText: {
      fontSize: 13,
      color: theme.textSecondary,
      flex: 1,
    },
    goalItemTextCompleted: {
      textDecorationLine: 'line-through',
      opacity: 0.5,
    },
    moreItemsText: {
      fontSize: 12,
      color: theme.primary,
      fontStyle: 'italic',
      marginTop: 4,
    },
    goalActions: {
      flexDirection: 'row',
      gap: 8,
    },
    actionButton: {
      padding: 8,
    },
    progressContainer: {
      marginTop: 12,
    },
    progressHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    progressText: {
      fontSize: 13,
      color: theme.textSecondary,
    },
    progressBar: {
      height: 8,
      backgroundColor: theme.border,
      borderRadius: 4,
      overflow: 'hidden',
    },
    progressFill: {
      height: '100%',
      borderRadius: 4,
    },
    targetInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 8,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: theme.border,
    },
    targetText: {
      fontSize: 14,
      color: theme.text,
      fontWeight: '500',
    },
    emptyState: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    emptyIcon: {
      fontSize: 64,
      marginBottom: 16,
    },
    emptyText: {
      fontSize: 16,
      color: theme.textSecondary,
      textAlign: 'center',
    },
    fab: {
      position: 'absolute',
      right: 20,
      bottom: 20,
      backgroundColor: theme.primary,
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 4,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContainer: {
      backgroundColor: theme.cardBackground,
      borderRadius: 16,
      width: '90%',
      maxHeight: '80%',
      padding: 20,
    },
    modalTitle: {
      fontSize: 22,
      fontWeight: 'bold',
      color: theme.text,
      marginBottom: 20,
    },
    modalScroll: {
      maxHeight: 400,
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
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      color: theme.text,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.background,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 8,
      paddingHorizontal: 12,
    },
    inputIcon: {
      marginEnd: 8,
    },
    inputField: {
      flex: 1,
      padding: 12,
      fontSize: 16,
      color: theme.text,
    },
    textArea: {
      height: 80,
      textAlignVertical: 'top',
    },
    itemsList: {
      marginTop: 12,
      gap: 8,
    },
    descriptionItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: theme.background,
      borderRadius: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: theme.border,
    },
    itemContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    itemText: {
      fontSize: 14,
      color: theme.text,
      flex: 1,
    },
    itemTextCompleted: {
      textDecorationLine: 'line-through',
      color: theme.textSecondary,
      opacity: 0.6,
    },
    categoryGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    categoryOption: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.background,
    },
    categoryOptionActive: {
      borderColor: theme.primary,
      backgroundColor: theme.primary + '20',
    },
    categoryOptionIcon: {
      fontSize: 20,
      marginEnd: 6,
    },
    categoryOptionText: {
      fontSize: 14,
      color: theme.text,
    },
    iconGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    iconOption: {
      width: 50,
      height: 50,
      borderRadius: 25,
      backgroundColor: theme.background,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: theme.border,
    },
    iconOptionSelected: {
      borderColor: theme.primary,
      backgroundColor: theme.primary + '20',
    },
    iconOptionText: {
      fontSize: 24,
    },
    modalButtons: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 20,
    },
    modalButton: {
      flex: 1,
      paddingVertical: 14,
      borderRadius: 8,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'center',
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
    yearPickerContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 20,
      marginVertical: 10,
    },
    yearPickerButton: {
      padding: 10,
      backgroundColor: theme.cardBackground,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.border,
    },
    yearPickerDisplay: {
      paddingHorizontal: 30,
      paddingVertical: 12,
      backgroundColor: theme.primary + '20',
      borderRadius: 12,
      borderWidth: 2,
      borderColor: theme.primary,
      minWidth: 120,
      alignItems: 'center',
    },
    yearPickerText: {
      fontSize: 28,
      fontWeight: 'bold',
      color: theme.primary,
    },
  });

  return (
    <View style={dynamicStyles.container}>
      {/* Header */}
      <View style={dynamicStyles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <DrawerMenuButton color="#FFFFFF" />
          <Text style={[dynamicStyles.headerTitle, { flex: 1 }]}>{t('goals.title')}</Text>
        </View>
        
        {/* Year Selector */}
        <View style={dynamicStyles.yearSelector}>
          <TouchableOpacity
            style={dynamicStyles.yearButton}
            onPress={() => setSelectedYear(selectedYear - 1)}
          >
            <DirectionalIcon name="chevron-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={dynamicStyles.yearText}>{selectedYear}</Text>
          <TouchableOpacity
            style={dynamicStyles.yearButton}
            onPress={() => setSelectedYear(selectedYear + 1)}
          >
            <DirectionalIcon name="chevron-forward" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={dynamicStyles.statsContainer}>
          <View style={dynamicStyles.statItem}>
            <Text style={dynamicStyles.statValue}>{totalGoals}</Text>
            <Text style={dynamicStyles.statLabel}>{t('goals.goalCount')}</Text>
          </View>
          <View style={dynamicStyles.statItem}>
            <Text style={dynamicStyles.statValue}>{completedGoals}</Text>
            <Text style={dynamicStyles.statLabel}>{t('goals.completed')}</Text>
          </View>
          <View style={dynamicStyles.statItem}>
            <Text style={dynamicStyles.statValue}>{overallProgress}%</Text>
            <Text style={dynamicStyles.statLabel}>{t('goals.progress')}</Text>
          </View>
        </View>
      </View>

      {/* Category Filters */}
      <View style={dynamicStyles.categoryFilters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={dynamicStyles.categoryScroll}
        >
          <TouchableOpacity
            style={[
              dynamicStyles.categoryChip,
              selectedCategory === 'Tous' && dynamicStyles.categoryChipActive,
            ]}
            onPress={() => setSelectedCategory('Tous')}
          >
            <Text
              style={[
                dynamicStyles.categoryChipText,
                selectedCategory === 'Tous' && dynamicStyles.categoryChipTextActive,
              ]}
            >
              {t('tasks.all')} ({totalGoals})
            </Text>
          </TouchableOpacity>
          {GOAL_CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.name}
              style={[
                dynamicStyles.categoryChip,
                selectedCategory === cat.name && dynamicStyles.categoryChipActive,
              ]}
              onPress={() => setSelectedCategory(cat.name)}
            >
              <Text
                style={[
                  dynamicStyles.categoryChipText,
                  selectedCategory === cat.name && dynamicStyles.categoryChipTextActive,
                ]}
              >
                {cat.icon} {t('goals.category_' + cat.key)} ({categoryStats[cat.name]?.total || 0})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Goals List */}
      <ScrollView style={dynamicStyles.content} contentContainerStyle={dynamicStyles.goalsList}>
        {filteredGoals.length === 0 ? (
          <View style={dynamicStyles.emptyState}>
            <Text style={dynamicStyles.emptyIcon}>🎯</Text>
            <Text style={dynamicStyles.emptyText}>
              {t('goals.noneForYear', { year: selectedYear })}
              {'\n'}
              {t('goals.createFirst')}
            </Text>
          </View>
        ) : (
          filteredGoals.map((goal) => {
            const categoryData = GOAL_CATEGORIES.find(c => c.name === goal.category);
            return (
              <View
                key={goal.id}
                style={[
                  dynamicStyles.goalCard,
                  { borderStartColor: goal.color || categoryData?.color || theme.primary },
                ]}
              >
                <View style={dynamicStyles.goalHeader}>
                  <View style={dynamicStyles.goalInfo}>
                    <View style={dynamicStyles.goalTitleRow}>
                      <Text style={dynamicStyles.goalIcon}>
                        {goal.icon || categoryData?.icon || '🎯'}
                      </Text>
                      <Text style={dynamicStyles.goalTitle}>{goal.title}</Text>
                      {goal.is_completed === 1 && (
                        <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                      )}
                    </View>
                    {goal.description && (() => {
                      try {
                        const items = JSON.parse(goal.description);
                        if (Array.isArray(items) && items.length > 0) {
                          return (
                            <View style={dynamicStyles.goalItemsList}>
                              {items.slice(0, 5).map((item: any, idx: number) => {
                                const itemText = typeof item === 'string' ? item : item.text;
                                const itemCompleted = typeof item === 'object' ? item.completed : false;
                                return (
                                  <View key={idx} style={dynamicStyles.goalItemRow}>
                                    <Ionicons 
                                      name={itemCompleted ? "checkmark-circle" : "ellipse"} 
                                      size={itemCompleted ? 14 : 6} 
                                      color={itemCompleted ? "#4CAF50" : theme.primary} 
                                    />
                                    <Text 
                                      style={[
                                        dynamicStyles.goalItemText,
                                        itemCompleted && dynamicStyles.goalItemTextCompleted
                                      ]} 
                                      numberOfLines={1}
                                    >
                                      {itemText}
                                    </Text>
                                  </View>
                                );
                              })}
                              {items.length > 5 && (
                                <Text style={dynamicStyles.moreItemsText}>
                                  {t('goals.moreSteps', { count: items.length - 5 })}
                                </Text>
                              )}
                            </View>
                          );
                        }
                      } catch (e) {
                        // Si ce n'est pas du JSON, afficher comme texte simple
                        if (goal.description.trim()) {
                          return (
                            <Text style={dynamicStyles.goalDescription}>
                              {goal.description}
                            </Text>
                          );
                        }
                      }
                      return null;
                    })()}
                  </View>
                  <View style={dynamicStyles.goalActions}>
                    <TouchableOpacity
                      style={dynamicStyles.actionButton}
                      onPress={() => handleToggleComplete(goal)}
                    >
                      <Ionicons
                        name={goal.is_completed === 1 ? "checkbox" : "square-outline"}
                        size={24}
                        color={goal.is_completed === 1 ? '#4CAF50' : theme.textSecondary}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={dynamicStyles.actionButton}
                      onPress={() => handleOpenCopyModal(goal)}
                    >
                      <Ionicons name="copy-outline" size={24} color={theme.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={dynamicStyles.actionButton}
                      onPress={() => handleOpenEditModal(goal)}
                    >
                      <Ionicons name="create-outline" size={24} color={theme.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={dynamicStyles.actionButton}
                      onPress={() => handleDeleteGoal(goal)}
                    >
                      <Ionicons name="trash-outline" size={24} color="#FF3B30" />
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  accessibilityRole="button"
                  style={dynamicStyles.targetInfo}
                  onPress={() => setHistory({ title: goal.title, entries: getGoalProgressHistory(goal.id) })}
                >
                  <Ionicons name="time-outline" size={17} color={theme.primary} />
                  <Text style={[dynamicStyles.targetText, { marginStart: 8 }]}>{t('goalHistory.title')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  accessibilityRole="button"
                  style={dynamicStyles.targetInfo}
                  onPress={() => openMilestones(goal)}
                >
                  <Ionicons name="flag-outline" size={17} color={theme.primary} />
                  <Text style={[dynamicStyles.targetText, { marginStart: 8 }]}>
                    {t('milestones.title')}
                    {milestoneCounts[goal.id] ? ` · ${milestoneCounts[goal.id].completed}/${milestoneCounts[goal.id].total}` : ''}
                  </Text>
                </TouchableOpacity>

                {goal.target_value && (
                  <>
                    <View style={dynamicStyles.progressContainer}>
                      <View style={dynamicStyles.progressHeader}>
                        <Text style={dynamicStyles.progressText}>{t('goals.progress')}</Text>
                        <Text style={dynamicStyles.progressText}>{goal.progress}%</Text>
                      </View>
                      <View style={dynamicStyles.progressBar}>
                        <View
                          style={[
                            dynamicStyles.progressFill,
                            {
                              width: `${goal.progress}%`,
                              backgroundColor: goal.color || categoryData?.color || theme.primary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                    <TouchableOpacity
                      style={dynamicStyles.targetInfo}
                      onPress={() => handleOpenProgressModal(goal)}
                    >
                      <Text style={dynamicStyles.targetText}>
                        {goal.current_value} / {goal.target_value} {goal.unit}
                      </Text>
                      <Ionicons name="create-outline" size={16} color={theme.primary} style={{ marginStart: 8 }} />
                    </TouchableOpacity>
                  </>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* FAB */}
      <TouchableOpacity style={dynamicStyles.fab} onPress={handleOpenCreateModal}>
        <Ionicons name="add" size={32} color="#fff" />
      </TouchableOpacity>

      {/* Create/Edit Modal */}
      <LocalizedModal visible={showModal} transparent animationType="fade">
        <View style={dynamicStyles.modalOverlay}>
          <View style={dynamicStyles.modalContainer}>
            <Text style={dynamicStyles.modalTitle}>
              {editingGoal ? t('goals.editGoal') : t('goals.newGoal')}
            </Text>

            <ScrollView style={dynamicStyles.modalScroll}>
              {/* Category */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.label}>{t('tasks.category')}</Text>
                <View style={dynamicStyles.categoryGrid}>
                  {GOAL_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat.name}
                      style={[
                        dynamicStyles.categoryOption,
                        formCategory === cat.name && dynamicStyles.categoryOptionActive,
                      ]}
                      onPress={() => setFormCategory(cat.name)}
                    >
                      <Text style={dynamicStyles.categoryOptionIcon}>{cat.icon}</Text>
                      <Text style={dynamicStyles.categoryOptionText}>{t('goals.category_' + cat.key)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Title */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.label}>{t('goals.titleRequired')}</Text>
                <View style={dynamicStyles.inputContainer}>
                  <Ionicons name="create-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                  <TextInput
                    style={dynamicStyles.inputField}
                    value={formTitle}
                    onChangeText={setFormTitle}
                    placeholder={t('goals.titleExample')}
                    placeholderTextColor={theme.textSecondary}
                  />
                </View>
              </View>

              {/* Description Items */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.label}>{t('goals.subgoals')}</Text>
                
                {/* Add Item Input */}
                <View style={dynamicStyles.inputContainer}>
                  <Ionicons name="add-circle-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                  <TextInput
                    style={dynamicStyles.inputField}
                    value={newDescriptionItem}
                    onChangeText={setNewDescriptionItem}
                    placeholder={t('goals.addStep')}
                    placeholderTextColor={theme.textSecondary}
                    onSubmitEditing={handleAddDescriptionItem}
                    returnKeyType="done"
                  />
                  {newDescriptionItem.trim() && (
                    <TouchableOpacity onPress={handleAddDescriptionItem} style={{ marginStart: 8 }}>
                      <Ionicons name="checkmark-circle" size={24} color={theme.primary} />
                    </TouchableOpacity>
                  )}
                </View>

                {/* Items List */}
                {descriptionItems.length > 0 && (
                  <View style={dynamicStyles.itemsList}>
                    {descriptionItems.map((item, index) => (
                      <View key={index} style={dynamicStyles.descriptionItem}>
                        {editingItemIndex === index ? (
                          <>
                            <View style={[dynamicStyles.inputContainer, { flex: 1 }]}>
                              <Ionicons name="create-outline" size={20} color={theme.primary} style={dynamicStyles.inputIcon} />
                              <TextInput
                                style={dynamicStyles.inputField}
                                value={editingItemText}
                                onChangeText={setEditingItemText}
                                autoFocus
                                onSubmitEditing={handleSaveEditItem}
                                returnKeyType="done"
                                placeholderTextColor={theme.textSecondary}
                              />
                            </View>
                            <TouchableOpacity onPress={handleSaveEditItem} style={{ marginStart: 8 }}>
                              <Ionicons name="checkmark-circle" size={24} color="#4CAF50" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={handleCancelEditItem} style={{ marginStart: 4 }}>
                              <Ionicons name="close-circle" size={24} color="#FF3B30" />
                            </TouchableOpacity>
                          </>
                        ) : (
                          <>
                            <TouchableOpacity 
                              style={dynamicStyles.itemContent}
                              onPress={() => handleToggleDescriptionItem(index)}
                            >
                              <Ionicons 
                                name={item.completed ? "checkmark-circle" : "checkmark-circle-outline"} 
                                size={22} 
                                color={item.completed ? "#4CAF50" : theme.textSecondary} 
                              />
                              <Text style={[
                                dynamicStyles.itemText,
                                item.completed && dynamicStyles.itemTextCompleted
                              ]}>
                                {item.text}
                              </Text>
                            </TouchableOpacity>
                            <View style={{ flexDirection: 'row', gap: 4 }}>
                              <TouchableOpacity onPress={() => handleStartEditItem(index)}>
                                <Ionicons name="create-outline" size={20} color={theme.primary} />
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => handleRemoveDescriptionItem(index)}>
                                <Ionicons name="close-circle" size={20} color="#FF3B30" />
                              </TouchableOpacity>
                            </View>
                          </>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* Target & Unit */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={[dynamicStyles.formGroup, { flex: 1 }]}>
                  <Text style={dynamicStyles.label}>{t('goals.target')}</Text>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="flag-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      value={formTargetValue}
                      onChangeText={setFormTargetValue}
                      placeholder={t('goals.targetExample')}
                      placeholderTextColor={theme.textSecondary}
                      keyboardType="numeric"
                    />
                  </View>
                </View>
                <View style={[dynamicStyles.formGroup, { flex: 1 }]}>
                  <Text style={dynamicStyles.label}>{t('goals.unit')}</Text>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="pricetag-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      value={formUnit}
                      onChangeText={setFormUnit}
                      placeholder={t('goals.unitExample')}
                      placeholderTextColor={theme.textSecondary}
                    />
                  </View>
                </View>
              </View>

              {/* Icon */}
              <View style={dynamicStyles.formGroup}>
                <Text style={dynamicStyles.label}>{t('habits.icon')}</Text>
                <View style={dynamicStyles.iconGrid}>
                  {GOAL_ICONS.map((icon) => (
                    <TouchableOpacity
                      key={icon}
                      style={[
                        dynamicStyles.iconOption,
                        formIcon === icon && dynamicStyles.iconOptionSelected,
                      ]}
                      onPress={() => setFormIcon(icon)}
                    >
                      <Text style={dynamicStyles.iconOptionText}>{icon}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowModal(false)}
              >
                <Text style={dynamicStyles.buttonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={handleSaveGoal}
              >
                <Text style={dynamicStyles.buttonText}>
                  {t(editingGoal ? 'common.edit' : 'goals.create')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>

      <LocalizedModal visible={milestoneGoal !== null} transparent animationType="fade" onRequestClose={() => setMilestoneGoal(null)}>
        <View style={dynamicStyles.modalOverlay}>
          <View style={[dynamicStyles.modalContainer, { padding: 24 }]}>
            <Text style={dynamicStyles.modalTitle}>{t('milestones.title')}</Text>
            <Text style={dynamicStyles.goalTitle}>{milestoneGoal?.title}</Text>
            <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 260, marginTop: 12 }}>
              {milestones.length === 0 && <Text style={dynamicStyles.progressText}>{t('milestones.empty')}</Text>}
              {milestones.map(entry => (
                <View key={entry.id} style={[dynamicStyles.targetInfo, { paddingVertical: 8 }]}>
                  <TouchableOpacity
                    accessibilityRole="checkbox"
                    accessibilityLabel={entry.title}
                    accessibilityState={{ checked: entry.completed_at !== null }}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                    onPress={() => changeMilestones(goalId => toggleGoalMilestone(goalId, entry.id))}
                  >
                    <Ionicons name={entry.completed_at ? 'checkbox' : 'square-outline'} color={theme.primary} size={22} />
                    <Text style={[dynamicStyles.targetText, { flex: 1, textDecorationLine: entry.completed_at ? 'line-through' : 'none' }]}>
                      {entry.title}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('milestones.edit')}
                    style={dynamicStyles.actionButton}
                    onPress={() => { setEditingMilestone(entry.id); setMilestoneTitle(entry.title); }}
                  >
                    <Ionicons name="create-outline" size={20} color={theme.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={t('milestones.delete')}
                    style={dynamicStyles.actionButton}
                    onPress={() => confirmDeleteMilestone(entry)}
                  >
                    <Ionicons name="trash-outline" size={20} color={theme.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
            <View style={[dynamicStyles.inputContainer, { marginTop: 16 }]}>
              <TextInput
                style={dynamicStyles.inputField}
                value={milestoneTitle}
                onChangeText={setMilestoneTitle}
                onSubmitEditing={saveMilestone}
                accessibilityLabel={t('milestones.name')}
                placeholder={t('milestones.name')}
                placeholderTextColor={theme.textSecondary}
                maxLength={160}
                returnKeyType="done"
              />
            </View>
            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]} onPress={() => setMilestoneGoal(null)}>
                <Text style={dynamicStyles.buttonText}>{t('goalHistory.close')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton, !milestoneTitle.trim() && { opacity: 0.5 }]}
                onPress={saveMilestone}
                disabled={!milestoneTitle.trim()}
              >
                <Text style={dynamicStyles.buttonText}>{t(editingMilestone === null ? 'milestones.add' : 'common.save')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>

      <LocalizedModal visible={history !== null} transparent animationType="fade" onRequestClose={() => setHistory(null)}>
        <View style={dynamicStyles.modalOverlay}>
          <View style={[dynamicStyles.modalContainer, { padding: 24 }]}>
            <Text style={dynamicStyles.modalTitle}>{t('goalHistory.title')}</Text>
            <Text style={dynamicStyles.goalTitle}>{history?.title}</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {history?.entries.length ? history.entries.map(entry => (
                <View key={entry.id} style={{ paddingVertical: 10 }}>
                  <Text style={dynamicStyles.goalTitle}>
                    {entry.current_value != null
                      ? `${[entry.current_value, entry.unit].filter(Boolean).join(' ')} · `
                      : ''}{entry.progress}%
                  </Text>
                  <Text style={dynamicStyles.progressText}>
                    {new Date(entry.recorded_at).toLocaleString(language)} · {t(entry.is_completed ? 'goalHistory.completed' : 'goalHistory.inProgress')}
                  </Text>
                </View>
              )) : <Text style={dynamicStyles.progressText}>{t('goalHistory.empty')}</Text>}
            </ScrollView>
            <TouchableOpacity
              accessibilityRole="button"
              style={[dynamicStyles.modalButton, dynamicStyles.saveButton, { marginTop: 16 }]}
              onPress={() => setHistory(null)}
            >
              <Text style={dynamicStyles.buttonText}>{t('goalHistory.close')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </LocalizedModal>

      {/* Progress Update Modal */}
      <LocalizedModal visible={showProgressModal} transparent animationType="fade">
        <View style={dynamicStyles.modalOverlay}>
          <View style={[dynamicStyles.modalContainer, { padding: 30 }]}>
            <Text style={dynamicStyles.modalTitle}>{t('goals.updateProgress')}</Text>
            
            {selectedGoalForProgress && (
              <>
                <Text style={[dynamicStyles.goalTitle, { marginBottom: 20 }]}>
                  {selectedGoalForProgress.title}
                </Text>
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.label}>{t('goals.currentValue')}</Text>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="trending-up-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      value={formCurrentValue}
                      onChangeText={setFormCurrentValue}
                      placeholder="0"
                      placeholderTextColor={theme.textSecondary}
                      keyboardType="numeric"
                    />
                  </View>
                  <Text style={[dynamicStyles.progressText, { marginTop: 8 }]}>
                    {t('goals.targetLabel')} {selectedGoalForProgress.target_value} {selectedGoalForProgress.unit}
                  </Text>
                </View>
              </>
            )}

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowProgressModal(false)}
              >
                <Text style={dynamicStyles.buttonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={handleUpdateProgress}
              >
                <Text style={dynamicStyles.buttonText}>{t('goals.update')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>

      {/* Copy to Year Modal */}
      <LocalizedModal visible={showCopyModal} transparent animationType="fade">
        <View style={dynamicStyles.modalOverlay}>
          <View style={[dynamicStyles.modalContainer, { padding: 30 }]}>
            <Text style={dynamicStyles.modalTitle}>{t('goals.copyToYear')}</Text>
            
            {goalToCopy && (
              <>
                <Text style={[dynamicStyles.goalTitle, { marginBottom: 20, textAlign: 'center' }]}>
                  {goalToCopy.icon || '🎯'} {goalToCopy.title}
                </Text>
                
                <View style={dynamicStyles.formGroup}>
                  <Text style={dynamicStyles.label}>{t('goals.chooseYear')}</Text>
                  <View style={dynamicStyles.yearPickerContainer}>
                    <TouchableOpacity
                      style={dynamicStyles.yearPickerButton}
                      onPress={() => setCopyToYear(copyToYear - 1)}
                    >
                      <DirectionalIcon name="chevron-back" size={24} color={theme.primary} />
                    </TouchableOpacity>
                    <View style={dynamicStyles.yearPickerDisplay}>
                      <Text style={dynamicStyles.yearPickerText}>{copyToYear}</Text>
                    </View>
                    <TouchableOpacity
                      style={dynamicStyles.yearPickerButton}
                      onPress={() => setCopyToYear(copyToYear + 1)}
                    >
                      <DirectionalIcon name="chevron-forward" size={24} color={theme.primary} />
                    </TouchableOpacity>
                  </View>
                  <Text style={[dynamicStyles.progressText, { marginTop: 8, textAlign: 'center' }]}>
                    {t('goals.copyReset')}
                  </Text>
                </View>
              </>
            )}

            <View style={dynamicStyles.modalButtons}>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.cancelButton]}
                onPress={() => setShowCopyModal(false)}
              >
                <Text style={dynamicStyles.buttonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[dynamicStyles.modalButton, dynamicStyles.saveButton]}
                onPress={handleCopyGoal}
              >
                <Ionicons name="copy-outline" size={18} color="#fff" style={{ marginEnd: 6 }} />
                <Text style={dynamicStyles.buttonText}>{t('goals.copy')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </LocalizedModal>
    </View>
  );
}

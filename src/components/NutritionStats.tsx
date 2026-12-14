import { useTranslation } from '../i18n';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { typography } from '../theme';
import {
  getWeeklyNutritionStats,
  getNutritionStatsByMealType,
  getMostPopularMeals,
} from '../database';

interface NutritionStatsProps {
  weekStartDate: string;
}

export const NutritionStats: React.FC<NutritionStatsProps> = ({ weekStartDate }) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [weeklyStats, setWeeklyStats] = useState<any>(null);
  const [statsByMealType, setStatsByMealType] = useState<any[]>([]);
  const [popularMeals, setPopularMeals] = useState<any[]>([]);

  useEffect(() => {
    loadStats();
  }, [weekStartDate]);

  const loadStats = () => {
    const weekly = getWeeklyNutritionStats(weekStartDate);
    setWeeklyStats(weekly);

    const byType = getNutritionStatsByMealType(weekStartDate);
    setStatsByMealType(byType as any[]);

    const popular = getMostPopularMeals(undefined, 5);
    setPopularMeals(popular as any[]);
  };

  const mealTypeLabels: Record<string, { label: string; icon: string; color: string }> = {
    breakfast: { label: t('mealPlan.breakfast'), icon: '🌅', color: '#FF9800' },
    lunch: { label: t('mealPlan.lunch'), icon: '🍽️', color: '#4CAF50' },
    dinner: { label: t('mealPlan.dinner'), icon: '🌙', color: '#2196F3' },
    snack: { label: t('mealPlan.snack'), icon: '🍎', color: '#9C27B0' },
  };

  const dynamicStyles = styles(theme);

  const screenWidth = Dimensions.get('window').width;
  const maxCalories = Math.max(...statsByMealType.map(s => s.total_calories || 0), 1);

  return (
    <ScrollView style={dynamicStyles.container} showsVerticalScrollIndicator={false}>
      {/* Weekly Overview */}
      <View style={dynamicStyles.section}>
        <Text style={dynamicStyles.sectionTitle}>{t('nutrition.weeklyOverview')}</Text>
        <View style={dynamicStyles.statsGrid}>
          <View style={dynamicStyles.statCard}>
            <View style={[dynamicStyles.statIcon, { backgroundColor: '#FF9800' + '20' }]}>
              <Text style={dynamicStyles.statEmoji}>🔥</Text>
            </View>
            <Text style={dynamicStyles.statValue}>
              {weeklyStats?.total_calories ? Math.round(weeklyStats.total_calories).toLocaleString(t('common.locale')) : 0}
            </Text>
            <Text style={dynamicStyles.statLabel}>{t('nutrition.totalCalories')}</Text>
          </View>

          <View style={dynamicStyles.statCard}>
            <View style={[dynamicStyles.statIcon, { backgroundColor: '#4CAF50' + '20' }]}>
              <Text style={dynamicStyles.statEmoji}>⏱️</Text>
            </View>
            <Text style={dynamicStyles.statValue}>
              {weeklyStats?.total_prep_time ? Math.round(weeklyStats.total_prep_time) : 0}
            </Text>
            <Text style={dynamicStyles.statLabel}>{t('nutrition.prepTime')}</Text>
          </View>

          <View style={dynamicStyles.statCard}>
            <View style={[dynamicStyles.statIcon, { backgroundColor: '#2196F3' + '20' }]}>
              <Text style={dynamicStyles.statEmoji}>🍽️</Text>
            </View>
            <Text style={dynamicStyles.statValue}>
              {weeklyStats?.meal_count || 0}
            </Text>
            <Text style={dynamicStyles.statLabel}>{t('nutrition.plannedMeals')}</Text>
          </View>

          <View style={dynamicStyles.statCard}>
            <View style={[dynamicStyles.statIcon, { backgroundColor: '#9C27B0' + '20' }]}>
              <Text style={dynamicStyles.statEmoji}>📊</Text>
            </View>
            <Text style={dynamicStyles.statValue}>
              {weeklyStats?.avg_calories ? Math.round(weeklyStats.avg_calories) : 0}
            </Text>
            <Text style={dynamicStyles.statLabel}>{t('nutrition.averageCalories')}</Text>
          </View>
        </View>
      </View>

      {/* Calories by Meal Type */}
      <View style={dynamicStyles.section}>
        <Text style={dynamicStyles.sectionTitle}>{t('nutrition.breakdown')}</Text>
        {statsByMealType.length > 0 ? (
          statsByMealType.map((stat) => {
            const mealInfo = mealTypeLabels[stat.meal_type] || { label: stat.meal_type, icon: '🍴', color: '#999' };
            const percentage = maxCalories > 0 ? (stat.total_calories / maxCalories) * 100 : 0;
            
            return (
              <View key={stat.meal_type} style={dynamicStyles.mealTypeRow}>
                <View style={dynamicStyles.mealTypeHeader}>
                  <Text style={dynamicStyles.mealTypeIcon}>{mealInfo.icon}</Text>
                  <Text style={dynamicStyles.mealTypeLabel}>{mealInfo.label}</Text>
                  <Text style={dynamicStyles.mealTypeCount}>({stat.meal_count})</Text>
                </View>
                
                <View style={dynamicStyles.progressBarContainer}>
                  <View 
                    style={[
                      dynamicStyles.progressBar, 
                      { 
                        width: `${percentage}%`,
                        backgroundColor: mealInfo.color 
                      }
                    ]} 
                  />
                </View>
                
                <View style={dynamicStyles.mealTypeStats}>
                  <Text style={dynamicStyles.mealTypeCal}>
                    🔥 {Math.round(stat.total_calories).toLocaleString(t('common.locale'))} kcal
                  </Text>
                </View>
              </View>
            );
          })
        ) : (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="bar-chart-outline" size={48} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('nutrition.noData')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('nutrition.planForStats')}</Text>
          </View>
        )}
      </View>

      {/* Popular Meals */}
      <View style={dynamicStyles.section}>
        <Text style={dynamicStyles.sectionTitle}>{t('nutrition.favorites')}</Text>
        {popularMeals.length > 0 ? (
          popularMeals.map((meal, index) => (
            <View key={meal.id} style={dynamicStyles.popularMealCard}>
              <View style={dynamicStyles.popularMealRank}>
                <Text style={dynamicStyles.popularMealRankText}>#{index + 1}</Text>
              </View>
              <View style={dynamicStyles.popularMealInfo}>
                <Text style={dynamicStyles.popularMealName}>{meal.name}</Text>
                <Text style={dynamicStyles.popularMealCount}>
                  {t('nutrition.timesUsed', { count: meal.usage_count })}
                </Text>
              </View>
              {meal.calories && (
                <Text style={dynamicStyles.popularMealCal}>
                  🔥 {meal.calories} kcal
                </Text>
              )}
            </View>
          ))
        ) : (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="trending-up-outline" size={48} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('nutrition.noFavorites')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('nutrition.startPlanning')}</Text>
          </View>
        )}
      </View>

      {/* Health Tips */}
      <View style={dynamicStyles.section}>
        <Text style={dynamicStyles.sectionTitle}>{t('nutrition.healthTips')}</Text>
        <View style={dynamicStyles.tipCard}>
          <Ionicons name="water" size={24} color="#2196F3" />
          <View style={dynamicStyles.tipContent}>
            <Text style={dynamicStyles.tipTitle}>{t('nutrition.hydration')}</Text>
            <Text style={dynamicStyles.tipText}>
              {t('nutrition.hydrationTip')}
            </Text>
          </View>
        </View>
        
        <View style={dynamicStyles.tipCard}>
          <Ionicons name="fitness" size={24} color="#4CAF50" />
          <View style={dynamicStyles.tipContent}>
            <Text style={dynamicStyles.tipTitle}>{t('nutrition.balance')}</Text>
            <Text style={dynamicStyles.tipText}>
              {t('nutrition.balanceTip')}
            </Text>
          </View>
        </View>

        <View style={dynamicStyles.tipCard}>
          <Ionicons name="time" size={24} color="#FF9800" />
          <View style={dynamicStyles.tipContent}>
            <Text style={dynamicStyles.tipTitle}>{t('nutrition.regularity')}</Text>
            <Text style={dynamicStyles.tipText}>
              {t('nutrition.regularityTip')}
            </Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    padding: 20,
    paddingBottom: 0,
  },
  sectionTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statEmoji: {
    fontSize: 24,
  },
  statValue: {
    ...typography.h2,
    color: theme.text,
    marginBottom: 4,
  },
  statLabel: {
    ...typography.caption,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  mealTypeRow: {
    marginBottom: 20,
  },
  mealTypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  mealTypeIcon: {
    fontSize: 20,
  },
  mealTypeLabel: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    flex: 1,
  },
  mealTypeCount: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: theme.background,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  mealTypeStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  mealTypeCal: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  popularMealCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  popularMealRank: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.primary + '20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  popularMealRankText: {
    ...typography.caption,
    color: theme.primary,
    fontWeight: '700',
  },
  popularMealInfo: {
    flex: 1,
  },
  popularMealName: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    marginBottom: 2,
  },
  popularMealCount: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  popularMealCal: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 16,
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tipContent: {
    flex: 1,
  },
  tipTitle: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
    marginBottom: 4,
  },
  tipText: {
    ...typography.caption,
    color: theme.textSecondary,
    lineHeight: 18,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyText: {
    ...typography.h4,
    color: theme.textSecondary,
    marginTop: 12,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 4,
    textAlign: 'center',
  },
});

import { LocalizedModal } from './LocalizedModal';
import { useTranslation } from '../i18n';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,

  TouchableOpacity,
  ScrollView,
  Alert,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { typography } from '../theme';
import { getShoppingListFromWeeklyMeals } from '../database';

interface ShoppingListGeneratorProps {
  visible: boolean;
  weekStartDate: string;
  onClose: () => void;
}

export const ShoppingListGenerator: React.FC<ShoppingListGeneratorProps> = ({
  visible,
  weekStartDate,
  onClose,
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [ingredients, setIngredients] = useState<ReturnType<typeof getShoppingListFromWeeklyMeals>>([]);
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (visible) {
      loadIngredients();
      setCheckedItems(new Set());
    }
  }, [visible, weekStartDate]);

  const loadIngredients = () => {
    const items = getShoppingListFromWeeklyMeals(weekStartDate);
    setIngredients(items);
  };

  const toggleCheck = (name: string) => {
    const newChecked = new Set(checkedItems);
    if (newChecked.has(name)) {
      newChecked.delete(name);
    } else {
      newChecked.add(name);
    }
    setCheckedItems(newChecked);
  };

  const handleShare = async () => {
    const list = ingredients
      .map(item => {
        const qty = item.quantity;
        return `${item.name}${qty ? ' - ' + qty : ''}${item.unit ? ' ' + item.unit : ''}`;
      })
      .join('\n');

    if (!list) return;
    try {
      await Share.share({ title: t('mealPlan.shoppingList'), message: list });
    } catch {
      Alert.alert(t('mealPlan.shoppingList'), t('shopping.shareError'));
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <LocalizedModal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={dynamicStyles.overlay}>
        <View style={dynamicStyles.modalContainer}>
          {/* Header */}
          <View style={dynamicStyles.header}>
            <Text style={dynamicStyles.title}>{t('shopping.title')}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>

          <Text style={dynamicStyles.subtitle}>
            {t('mealPlan.shoppingGenerated')}
          </Text>

          {/* Ingredients List */}
          <ScrollView style={dynamicStyles.list}>
            {ingredients.length > 0 ? (
              ingredients.map(item => {
                const key = JSON.stringify([item.name, item.unit, item.quantity]);
                const isChecked = checkedItems.has(key);
                const displayQuantity = item.quantity;

                return (
                  <TouchableOpacity
                    key={key}
                    style={dynamicStyles.ingredientItem}
                    onPress={() => toggleCheck(key)}
                  >
                    <View style={dynamicStyles.checkbox}>
                      {isChecked && (
                        <Ionicons name="checkmark" size={18} color={theme.primary} />
                      )}
                    </View>
                    <View style={dynamicStyles.ingredientInfo}>
                      <Text 
                        style={[
                          dynamicStyles.ingredientName,
                          isChecked && dynamicStyles.ingredientNameChecked
                        ]}
                      >
                        {item.name}
                      </Text>
                      {(displayQuantity || item.unit) && (
                        <Text style={dynamicStyles.ingredientQuantity}>
                          {displayQuantity} {item.unit}
                          {item.count > 1 && ` (×${item.count} recettes)`}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })
            ) : (
              <View style={dynamicStyles.emptyState}>
                <Ionicons name="cart-outline" size={64} color={theme.textSecondary} />
                <Text style={dynamicStyles.emptyText}>{t('shopping.empty')}</Text>
                <Text style={dynamicStyles.emptySubtext}>
                  {t('mealPlan.shoppingEmptyHint')}
                </Text>
              </View>
            )}
          </ScrollView>

          {/* Actions */}
          {ingredients.length > 0 && (
            <View style={dynamicStyles.actions}>
              <View style={dynamicStyles.progress}>
                <Ionicons name="checkmark-circle" size={20} color={theme.primary} />
                <Text style={dynamicStyles.progressText}>
                  {t('mealPlan.shoppingChecked', { done: checkedItems.size, total: ingredients.length })}
                </Text>
              </View>
              <TouchableOpacity
                style={dynamicStyles.shareButton}
                onPress={handleShare}
              >
                <Ionicons name="share-outline" size={20} color="#FFF" />
                <Text style={dynamicStyles.shareButtonText}>{t('shopping.share')}</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </LocalizedModal>
  );
};

const styles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: theme.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    paddingBottom: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  title: {
    ...typography.h2,
    color: theme.text,
  },
  subtitle: {
    ...typography.caption,
    color: theme.textSecondary,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  list: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  ingredientItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
  },
  ingredientNameChecked: {
    textDecorationLine: 'line-through',
    color: theme.textSecondary,
  },
  ingredientQuantity: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 2,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    ...typography.h3,
    color: theme.textSecondary,
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  actions: {
    padding: 20,
    paddingBottom: 0,
    gap: 12,
  },
  progress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
  },
  progressText: {
    ...typography.body,
    color: theme.text,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: theme.primary,
    borderRadius: 12,
    padding: 16,
  },
  shareButtonText: {
    ...typography.body,
    color: '#FFF',
    fontWeight: '600',
  },
});

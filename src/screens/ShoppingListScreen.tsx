import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { typography } from '../theme';
import type { Theme } from '../theme';
import { lavenderAction, lavenderCard, lavenderTheme } from '../theme/lavender';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { RootStackParamList } from '../navigation/types';
import * as ShoppingDB from '../services/shoppingDatabase';
import { importList } from '../services/exportService';
import { shoppingTemplateLabel } from '../i18n/defaultLabels';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const LIST_COLORS = ['#E53935', '#D81B60', '#8E24AA', '#5E35B1', '#3949AB', '#1E88E5', '#00ACC1', '#00897B'];

export default function ShoppingListScreen() {
  const { t } = useTranslation();
  const { theme: appTheme, isDark } = useTheme();
  const theme = lavenderTheme(appTheme, isDark);
  const navigation = useNavigation<NavigationProp>();
  const [lists, setLists] = useState<ShoppingDB.ShoppingList[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [loading, setLoading] = useState(true);
  const [templates, setTemplates] = useState<ShoppingDB.ShoppingTemplate[] | null>(null);

  // Load lists on mount and when screen focuses
  useFocusEffect(
    React.useCallback(() => {
      loadLists();
    }, [])
  );

  const loadLists = async () => {
    try {
      const loadedLists = await ShoppingDB.getAllLists();
      setLists(loadedLists);
    } catch (error) {
      console.error('Error loading lists:', error);
    } finally {
      setLoading(false);
    }
  };

  const addingList = useRef(false);

  const addList = async () => {
    if (addingList.current) return;
    if (!newListName.trim()) {
      Alert.alert(t('common.error'), t('shopping.enterListName'));
      return;
    }

    addingList.current = true;
    try {
      await ShoppingDB.insertList({
        name: newListName.trim(),
        itemsCount: 0,
        completedCount: 0,
        color: LIST_COLORS[lists.length % LIST_COLORS.length],
        totalPrice: 0,
      });
      
      setNewListName('');
      setIsAdding(false);
      await loadLists();
    } catch (error) {
      console.error('Error adding list:', error);
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    } finally {
      addingList.current = false;
    }
  };

  const deleteList = (id: string) => {
    Alert.alert(
      t('shopping.deleteList'),
      t('shopping.deleteListMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.deleteList(id);
              await loadLists();
            } catch (error) {
              console.error('Error deleting list:', error);
              Alert.alert(t('common.error'), t('shopping.deleteListError'));
            }
          },
        },
      ]
    );
  };

  const openListDetails = (listId: string) => {
    navigation.navigate('ShoppingListDetails', { listId });
  };

  const openTemplates = async () => {
    try {
      setTemplates(await ShoppingDB.getAllTemplates());
    } catch {
      Alert.alert(t('common.error'), t('shopping.templateLoadError'));
    }
  };

  const useTemplate = async (id: string) => {
    if (addingList.current) return;
    addingList.current = true;
    try {
      const list = await ShoppingDB.createListFromTemplate(id);
      setTemplates(null);
      openListDetails(list.id);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
    } finally {
      addingList.current = false;
    }
  };

  const handleImportList = async () => {
    try {
      const success = await importList();
      if (success) {
        Alert.alert(t('common.success'), t('shopping.importSuccess'));
        await loadLists();
      }
      // Si success est false, c'est que l'utilisateur a annulé - pas d'alerte
    } catch (error) {
      console.error('Error importing list:', error);
      const errorMessage = error instanceof Error ? error.message : t('shopping.importError');
      Alert.alert(t('common.error'), errorMessage);
    }
  };

  const resetAllLists = () => {
    Alert.alert(
      t('shopping.resetAllLists'),
      t('shopping.resetAllListsMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await ShoppingDB.clearAllData();
              await loadLists();
              Alert.alert(t('common.success'), t('shopping.resetSuccess'));
            } catch (error) {
              console.error('Error resetting lists:', error);
              Alert.alert(t('common.error'), t('shopping.resetListsError'));
            }
          },
        },
      ]
    );
  };

  const dynamicStyles = styles(theme);
  const counts = lists.reduce((total, list) => ({
    checked: total.checked + Math.min(list.completedCount, list.itemsCount),
    items: total.items + list.itemsCount,
  }), { checked: 0, items: 0 });
  const format = (value: number) => value.toLocaleString(t('common.locale'));

  return (
    <SafeAreaView style={dynamicStyles.container} edges={['bottom']}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <DrawerMenuButton />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={dynamicStyles.title}>{t('shopping.myLists')}</Text>
          </View>
          <View style={dynamicStyles.headerButtons}>
            <TouchableOpacity 
              accessibilityRole="button" accessibilityLabel={t('shopping.resetAllLists')}
              style={dynamicStyles.iconButton}
              onPress={resetAllLists}
            >
              <Ionicons name="trash-outline" size={20} color={theme.error} />
            </TouchableOpacity>
            <TouchableOpacity 
              accessibilityRole="button" accessibilityLabel={t('shopping.importList')}
              style={dynamicStyles.iconButton}
              onPress={handleImportList}
            >
              <Ionicons name="cloud-download-outline" size={20} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity 
              accessibilityRole="button" accessibilityLabel={t(isAdding ? 'common.cancel' : 'shopping.addList')}
              style={dynamicStyles.addButton}
              onPress={() => setIsAdding(!isAdding)}
            >
              <Ionicons name={isAdding ? "close" : "add"} size={24} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <ScrollView style={dynamicStyles.content} keyboardShouldPersistTaps="handled">
        {!loading && lists.length > 0 && (
          <View style={dynamicStyles.overview}>
            <View style={dynamicStyles.overviewStat}>
              <Ionicons name="list-outline" size={21} color={theme.primary} />
              <Text style={dynamicStyles.overviewValue}>{format(lists.length)}</Text>
              <Text style={dynamicStyles.statText}>{t('shopping.myLists')}</Text>
            </View>
            <View style={dynamicStyles.overviewDivider} />
            <View style={dynamicStyles.overviewStat}>
              <Ionicons name="checkmark-circle-outline" size={21} color={theme.primary} />
              <Text style={dynamicStyles.overviewValue}>{format(counts.checked)} / {format(counts.items)}</Text>
              <Text style={dynamicStyles.statText}>{t('shopping.checkedProgress')}</Text>
            </View>
          </View>
        )}
        <TouchableOpacity accessibilityRole="button" style={dynamicStyles.templatesButton} onPress={openTemplates}>
          <Ionicons name="bookmark-outline" size={19} color={theme.primary} />
          <Text style={dynamicStyles.templatesButtonLabel}>{t('shopping.chooseTemplate')}</Text>
          <DirectionalIcon name="chevron-forward" size={18} color={theme.primary} />
        </TouchableOpacity>
        {isAdding && (
          <View style={dynamicStyles.newListCard}>
            <TextInput
              style={dynamicStyles.newListInput}
              placeholder={t('shopping.listNamePlaceholder')}
              placeholderTextColor={theme.textSecondary}
              value={newListName}
              onChangeText={setNewListName}
              accessibilityLabel={t('shopping.listNamePlaceholder')}
              onSubmitEditing={addList}
              returnKeyType="done"
              autoFocus
            />
            <TouchableOpacity style={dynamicStyles.saveButton} onPress={addList}>
              <Text style={dynamicStyles.saveButtonText}>{t('common.add')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {lists.map(list => {
          const checked = Math.min(list.completedCount, list.itemsCount);
          const progress = list.itemsCount > 0 ? checked / list.itemsCount : 0;
          return (
            <TouchableOpacity
              key={list.id}
              style={dynamicStyles.listCard}
              onPress={() => openListDetails(list.id)}
              onLongPress={() => deleteList(list.id)}
              accessibilityRole="button"
              accessibilityLabel={`${list.name}. ${t('home.agendaProgress', { done: format(checked), total: format(list.itemsCount) })}`}
            >
              <View style={[
              dynamicStyles.listIcon,
              /^#[0-9a-f]{6}$/i.test(list.color) && { backgroundColor: list.color + '24' },
            ]}>
                <Ionicons name={progress === 1 ? 'checkmark-done-outline' : 'cart-outline'} size={23} color={theme.primary} />
              </View>
              <View style={dynamicStyles.listContent}>
                <View style={dynamicStyles.listHeader}>
                  <Text numberOfLines={2} style={dynamicStyles.listName}>{list.name}</Text>
                  <DirectionalIcon name="chevron-forward" size={20} color={theme.textSecondary} />
                </View>
                <View style={dynamicStyles.listStats}>
                  <View style={dynamicStyles.statItem}>
                    <Text style={dynamicStyles.statText}>
                      {format(checked)} / {format(list.itemsCount)} {t('shopping.items')}
                    </Text>
                    {list.itemsCount > 0 && <Text style={dynamicStyles.progressLabel}>
                      {progress.toLocaleString(t('common.locale'), { style: 'percent', maximumFractionDigits: 0 })}
                    </Text>}
                  </View>
                  {list.itemsCount > 0 && (
                    <View style={dynamicStyles.progressBar}>
                      <View
                        style={[
                          dynamicStyles.progressFill,
                          {
                            width: `${progress * 100}%`,
                            backgroundColor: progress === 1 ? theme.success : lavenderAction
                          }
                        ]}
                      />
                    </View>
                  )}
                </View>
              </View>
            </TouchableOpacity>
          );
        })}

        {lists.length === 0 && !isAdding && !loading && (
          <View style={dynamicStyles.emptyState}>
            <Ionicons name="list-outline" size={64} color={theme.textSecondary} />
            <Text style={dynamicStyles.emptyText}>{t('shopping.noLists')}</Text>
            <Text style={dynamicStyles.emptySubtext}>{t('shopping.createFirstList')}</Text>
            <TouchableOpacity accessibilityRole="button" style={dynamicStyles.emptyAction} onPress={() => setIsAdding(true)}>
              <Ionicons name="add" size={20} color="#FFF" />
              <Text style={dynamicStyles.saveButtonText}>{t('shopping.addList')}</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
      <LocalizedModal visible={templates !== null} transparent animationType="slide" onRequestClose={() => setTemplates(null)}>
        <View style={dynamicStyles.templateOverlay}>
          <SafeAreaView edges={['bottom']} style={dynamicStyles.templateSheet}>
            <View style={dynamicStyles.templateHeader}>
              <Text accessibilityRole="header" style={dynamicStyles.templateHeading}>{t('shopping.chooseTemplate')}</Text>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.cancel')}
                style={dynamicStyles.iconButton} onPress={() => setTemplates(null)}>
                <Ionicons name="close" size={23} color={theme.text} />
              </TouchableOpacity>
            </View>
            <ScrollView>
              {templates?.length ? templates.map(template => (
                <TouchableOpacity key={template.id} accessibilityRole="button" style={dynamicStyles.templateRow}
                  onPress={() => void useTemplate(template.id)}>
                  <Text style={dynamicStyles.templateRowIcon}>{template.icon}</Text>
                  <Text style={dynamicStyles.templateRowName}>{shoppingTemplateLabel(template)}</Text>
                  <Text style={dynamicStyles.templateRowCount}>{template.itemsCount}</Text>
                  <DirectionalIcon name="chevron-forward" size={18} color={theme.primary} />
                </TouchableOpacity>
              )) : <Text style={dynamicStyles.emptySubtext}>{t('shopping.noTemplates')}</Text>}
            </ScrollView>
          </SafeAreaView>
        </View>
      </LocalizedModal>
    </SafeAreaView>
  );
}

const styles = (theme: Theme) => StyleSheet.create({
  templatesButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 14, marginBottom: 10, borderRadius: 13, backgroundColor: theme.border },
  templatesButtonLabel: { flex: 1, color: theme.primary, fontWeight: '600' },
  templateOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  templateSheet: { maxHeight: '75%', backgroundColor: theme.cardBackground, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  templateHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  templateHeading: { flex: 1, color: theme.text, fontSize: 18, fontWeight: '700' },
  templateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8, borderBottomColor: theme.border, borderBottomWidth: StyleSheet.hairlineWidth },
  templateRowIcon: { fontSize: 20 },
  templateRowName: { flex: 1, color: theme.text },
  templateRowCount: { color: theme.textSecondary },
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  headerContainer: {
    paddingTop: 10,
    paddingBottom: 9,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 13,
    gap: 5,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 21,
    fontWeight: '700',
  },
  headerButtons: {
    flexDirection: 'row',
    gap: 5,
  },
  iconButton: {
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
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: lavenderAction,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  content: {
    flex: 1,
    paddingHorizontal: 13,
  },
  overview: { ...lavenderCard, flexDirection: 'row', alignItems: 'stretch', backgroundColor: theme.cardBackground, borderRadius: 17, padding: 10, gap: 8, marginBottom: 10 },
  overviewStat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 3 },
  overviewValue: { color: theme.text, fontSize: 21, fontWeight: '800', fontVariant: ['tabular-nums'] },
  overviewDivider: { width: 1, backgroundColor: theme.border },
  templatesSection: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.text,
    marginBottom: 12,
  },
  templatesScroll: {
    marginBottom: 8,
  },
  templateCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 16,
    marginEnd: 12,
    width: 140,
    alignItems: 'center',
    borderWidth: 2,
  },
  templateIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  templateName: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  templateCount: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  newListCard: {
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  newListInput: {
    backgroundColor: theme.background,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    fontSize: 16,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  saveButton: {
    backgroundColor: lavenderAction,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  saveButtonText: {
    ...typography.bodyBold,
    color: '#FFFFFF',
  },
  listCard: {
    ...lavenderCard,
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    marginBottom: 9,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 10,
  },
  listIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: theme.border, alignItems: 'center', justifyContent: 'center' },
  listContent: {
    flex: 1,
    minWidth: 0,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  listHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  deleteButton: {
    padding: 4,
  },
  listName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.text,
    flex: 1,
  },
  listStats: {
    gap: 8,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  statText: {
    fontSize: 12,
    color: theme.textSecondary,
  },
  progressLabel: { fontSize: 12, fontWeight: '700', color: theme.primary },
  progressBar: {
    height: 6,
    backgroundColor: theme.border,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 34,
  },
  emptyText: {
    ...typography.h3,
    color: theme.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    ...typography.body,
    color: theme.textSecondary,
  },
  emptyAction: { marginTop: 14, paddingHorizontal: 13, minHeight: 44, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: lavenderAction },
});

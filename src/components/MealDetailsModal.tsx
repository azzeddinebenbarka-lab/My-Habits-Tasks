import { DirectionalIcon } from './DirectionalIcon';
import { LocalizedModal } from './LocalizedModal';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,

  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import { typography } from '../theme';
import {
  getIngredientsByMealTemplate,
  createIngredient,
  deleteIngredient,
  getPhotosByMealTemplate,
  createMealPhoto,
  deleteMealPhoto,
  getAllTags,
  getTagsByMealTemplate,
  addTagToMealTemplate,
  removeTagFromMealTemplate,
  updateMealTemplate,
} from '../database';
import { generateId } from '../utils';

interface MealDetailsModalProps {
  visible: boolean;
  mealTemplate: any;
  onClose: () => void;
  onUpdate?: () => void;
}

export const MealDetailsModal: React.FC<MealDetailsModalProps> = ({
  visible,
  mealTemplate,
  onClose,
  onUpdate,
}) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<'info' | 'ingredients' | 'steps' | 'photos' | 'tags'>('info');
  const [ingredients, setIngredients] = useState<any[]>([]);
  const [photos, setPhotos] = useState<any[]>([]);
  const [selectedTags, setSelectedTags] = useState<any[]>([]);
  const [allTags, setAllTags] = useState<any[]>([]);
  const [steps, setSteps] = useState<string[]>([]);
  
  // Ingredient form
  const [newIngredientName, setNewIngredientName] = useState('');
  const [newIngredientQuantity, setNewIngredientQuantity] = useState('');
  const [newIngredientUnit, setNewIngredientUnit] = useState('');
  const [showIngredientForm, setShowIngredientForm] = useState(false);

  // Step form
  const [newStep, setNewStep] = useState('');
  const [editingStepIndex, setEditingStepIndex] = useState<number | null>(null);

  useEffect(() => {
    setNewIngredientName('');
    setNewIngredientQuantity('');
    setNewIngredientUnit('');
    setShowIngredientForm(false);
    setNewStep('');
    setEditingStepIndex(null);
  }, [visible, mealTemplate?.id]);

  useEffect(() => {
    if (visible && mealTemplate) {
      loadData();
    }
  }, [visible, mealTemplate]);

  const loadData = () => {
    // Load ingredients
    const ingredientsData = getIngredientsByMealTemplate(mealTemplate.id);
    setIngredients(ingredientsData as any[]);

    // Load photos
    const photosData = getPhotosByMealTemplate(mealTemplate.id);
    setPhotos(photosData as any[]);

    // Load tags
    const allTagsData = getAllTags();
    setAllTags(allTagsData as any[]);
    const mealTagsData = getTagsByMealTemplate(mealTemplate.id);
    setSelectedTags(mealTagsData as any[]);

    // Load steps
    if (mealTemplate.steps) {
      try {
        setSteps(JSON.parse(mealTemplate.steps));
      } catch {
        setSteps([]);
      }
    } else {
      setSteps([]);
    }
  };

  // ===== INGREDIENTS =====
  const handleAddIngredient = () => {
    if (!newIngredientName.trim()) {
      Alert.alert(t('common.error'), t('mealPlan.ingredientRequired'));
      return;
    }

    const ingredient = {
      id: generateId('ingredient_'),
      meal_template_id: mealTemplate.id,
      name: newIngredientName.trim(),
      quantity: newIngredientQuantity.trim(),
      unit: newIngredientUnit.trim(),
    };

    try {
      createIngredient(ingredient);
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    setNewIngredientName('');
    setNewIngredientQuantity('');
    setNewIngredientUnit('');
    setShowIngredientForm(false);
    loadData();
    onUpdate?.();
  };

  const handleDeleteIngredient = (id: string) => {
    Alert.alert(
      t('mealPlan.deleteIngredient'),
      t('mealPlan.confirmDelete'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteIngredient(id);
            loadData();
            onUpdate?.();
          },
        },
      ]
    );
  };

  // ===== STEPS =====
  const handleAddStep = () => {
    if (!newStep.trim()) return;

    const updatedSteps = editingStepIndex !== null
      ? steps.map((s, i) => i === editingStepIndex ? newStep.trim() : s)
      : [...steps, newStep.trim()];

    try {
      updateMealTemplate(mealTemplate.id, { steps: JSON.stringify(updatedSteps) });
    } catch {
      Alert.alert(t('common.error'), t('forms.saveFailed'));
      return;
    }
    setSteps(updatedSteps);
    setNewStep('');
    setEditingStepIndex(null);
    onUpdate?.();
  };

  const handleDeleteStep = (index: number) => {
    const updatedSteps = steps.filter((_, i) => i !== index);
    setSteps(updatedSteps);
    updateMealTemplate(mealTemplate.id, { steps: JSON.stringify(updatedSteps) });
    onUpdate?.();
  };

  // ===== PHOTOS =====
  const handlePickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('mealPlan.permissionDenied'), t('mealPlan.photoPermission'));
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const photo = {
        id: generateId('photo_'),
        meal_template_id: mealTemplate.id,
        photo_uri: result.assets[0].uri,
        created_at: new Date().toISOString(),
      };
      createMealPhoto(photo);
      loadData();
      onUpdate?.();
    }
  };

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(t('mealPlan.permissionDenied'), t('mealPlan.cameraPermission'));
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      const photo = {
        id: generateId('photo_'),
        meal_template_id: mealTemplate.id,
        photo_uri: result.assets[0].uri,
        created_at: new Date().toISOString(),
      };
      createMealPhoto(photo);
      loadData();
      onUpdate?.();
    }
  };

  const handleDeletePhoto = (id: string) => {
    Alert.alert(
      t('mealPlan.deletePhoto'),
      t('mealPlan.confirmDelete'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            deleteMealPhoto(id);
            loadData();
            onUpdate?.();
          },
        },
      ]
    );
  };

  // ===== TAGS =====
  const handleToggleTag = (tag: any) => {
    const isSelected = selectedTags.some(t => t.id === tag.id);
    if (isSelected) {
      removeTagFromMealTemplate(mealTemplate.id, tag.id);
    } else {
      addTagToMealTemplate(mealTemplate.id, tag.id);
    }
    loadData();
    onUpdate?.();
  };

  const dynamicStyles = styles(theme);

  if (!mealTemplate) return null;

  return (
    <LocalizedModal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={dynamicStyles.container}>
        {/* Header */}
        <View style={dynamicStyles.header}>
          <TouchableOpacity onPress={onClose}>
            <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={dynamicStyles.headerTitle}>{mealTemplate.name}</Text>
          <View style={{ width: 24 }} />
        </View>

        {/* Tabs */}
        <View style={dynamicStyles.tabs}>
          <TouchableOpacity
            style={[dynamicStyles.tab, activeTab === 'info' && dynamicStyles.tabActive]}
            onPress={() => setActiveTab('info')}
          >
            <Ionicons name="information-circle" size={20} color={activeTab === 'info' ? theme.primary : theme.textSecondary} />
            <Text style={[dynamicStyles.tabText, activeTab === 'info' && dynamicStyles.tabTextActive]}>{t('common.info')}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[dynamicStyles.tab, activeTab === 'ingredients' && dynamicStyles.tabActive]}
            onPress={() => setActiveTab('ingredients')}
          >
            <Ionicons name="nutrition" size={20} color={activeTab === 'ingredients' ? theme.primary : theme.textSecondary} />
            <Text style={[dynamicStyles.tabText, activeTab === 'ingredients' && dynamicStyles.tabTextActive]}>
              {t('mealPlan.ingredients')} ({ingredients.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[dynamicStyles.tab, activeTab === 'steps' && dynamicStyles.tabActive]}
            onPress={() => setActiveTab('steps')}
          >
            <Ionicons name="list" size={20} color={activeTab === 'steps' ? theme.primary : theme.textSecondary} />
            <Text style={[dynamicStyles.tabText, activeTab === 'steps' && dynamicStyles.tabTextActive]}>
              {t('mealPlan.steps')} ({steps.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[dynamicStyles.tab, activeTab === 'photos' && dynamicStyles.tabActive]}
            onPress={() => setActiveTab('photos')}
          >
            <Ionicons name="camera" size={20} color={activeTab === 'photos' ? theme.primary : theme.textSecondary} />
            <Text style={[dynamicStyles.tabText, activeTab === 'photos' && dynamicStyles.tabTextActive]}>
              {t('mealPlan.photos')} ({photos.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[dynamicStyles.tab, activeTab === 'tags' && dynamicStyles.tabActive]}
            onPress={() => setActiveTab('tags')}
          >
            <Ionicons name="pricetag" size={20} color={activeTab === 'tags' ? theme.primary : theme.textSecondary} />
            <Text style={[dynamicStyles.tabText, activeTab === 'tags' && dynamicStyles.tabTextActive]}>{t('mealPlan.tags')}</Text>
          </TouchableOpacity>
        </View>

        {/* Content */}
        <ScrollView style={dynamicStyles.content}>
          {/* INFO TAB */}
          {activeTab === 'info' && (
            <View style={dynamicStyles.section}>
              <Text style={dynamicStyles.sectionTitle}>{t('mealPlan.generalInfo')}</Text>
              {mealTemplate.description && (
                <View style={dynamicStyles.infoRow}>
                  <Ionicons name="document-text" size={20} color={theme.textSecondary} />
                  <Text style={dynamicStyles.infoText}>{mealTemplate.description}</Text>
                </View>
              )}
              {mealTemplate.calories && (
                <View style={dynamicStyles.infoRow}>
                  <Text style={dynamicStyles.infoIcon}>🔥</Text>
                  <Text style={dynamicStyles.infoText}>{mealTemplate.calories} kcal</Text>
                </View>
              )}
              {mealTemplate.prepTime && (
                <View style={dynamicStyles.infoRow}>
                  <Text style={dynamicStyles.infoIcon}>⏱️</Text>
                  <Text style={dynamicStyles.infoText}>{mealTemplate.prepTime} {t('mealPlan.prepMinutes')}</Text>
                </View>
              )}
            </View>
          )}

          {/* INGREDIENTS TAB */}
          {activeTab === 'ingredients' && (
            <View style={dynamicStyles.section}>
              <Text style={dynamicStyles.sectionTitle}>{t('mealPlan.ingredientList')}</Text>
              {ingredients.map((ingredient) => (
                <View key={ingredient.id} style={dynamicStyles.ingredientCard}>
                  <View style={dynamicStyles.ingredientInfo}>
                    <Text style={dynamicStyles.ingredientName}>{ingredient.name}</Text>
                    {(ingredient.quantity || ingredient.unit) && (
                      <Text style={dynamicStyles.ingredientQuantity}>
                        {ingredient.quantity} {ingredient.unit}
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity onPress={() => handleDeleteIngredient(ingredient.id)}>
                    <Ionicons name="trash-outline" size={20} color="#F44336" />
                  </TouchableOpacity>
                </View>
              ))}

              {showIngredientForm ? (
                <View style={dynamicStyles.form}>
                  <View style={dynamicStyles.inputContainer}>
                    <Ionicons name="nutrition-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                    <TextInput
                      style={dynamicStyles.inputField}
                      placeholder={t('mealPlan.ingredientName')}
                      placeholderTextColor={theme.textSecondary}
                      value={newIngredientName}
                      onChangeText={setNewIngredientName}
                    />
                  </View>
                  <View style={dynamicStyles.formRow}>
                    <View style={dynamicStyles.inputContainer}>
                      <Ionicons name="calculator-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                      <TextInput
                        style={dynamicStyles.inputField}
                        placeholder={t('mealPlan.quantity')}
                        placeholderTextColor={theme.textSecondary}
                        value={newIngredientQuantity}
                        onChangeText={setNewIngredientQuantity}
                      />
                    </View>
                    <View style={dynamicStyles.inputContainer}>
                      <Ionicons name="scale-outline" size={20} color={theme.textSecondary} style={dynamicStyles.inputIcon} />
                      <TextInput
                        style={dynamicStyles.inputField}
                        placeholder={t('mealPlan.unitExample')}
                        placeholderTextColor={theme.textSecondary}
                        value={newIngredientUnit}
                        onChangeText={setNewIngredientUnit}
                      />
                    </View>
                  </View>
                  <View style={dynamicStyles.formButtons}>
                    <TouchableOpacity
                      style={[dynamicStyles.button, dynamicStyles.buttonSecondary]}
                      onPress={() => {
                        setShowIngredientForm(false);
                        setNewIngredientName('');
                        setNewIngredientQuantity('');
                        setNewIngredientUnit('');
                      }}
                    >
                      <Text style={dynamicStyles.buttonSecondaryText}>{t('common.cancel')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[dynamicStyles.button, dynamicStyles.buttonPrimary]}
                      onPress={handleAddIngredient}
                    >
                      <Text style={dynamicStyles.buttonPrimaryText}>{t('common.add')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  style={dynamicStyles.addButton}
                  onPress={() => setShowIngredientForm(true)}
                >
                  <Ionicons name="add-circle" size={20} color={theme.primary} />
                  <Text style={dynamicStyles.addButtonText}>{t('mealPlan.addIngredient')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* STEPS TAB */}
          {activeTab === 'steps' && (
            <View style={dynamicStyles.section}>
              <Text style={dynamicStyles.sectionTitle}>{t('mealPlan.prepSteps')}</Text>
              {steps.map((step, index) => (
                <View key={index} style={dynamicStyles.stepCard}>
                  <View style={dynamicStyles.stepNumber}>
                    <Text style={dynamicStyles.stepNumberText}>{index + 1}</Text>
                  </View>
                  <Text style={dynamicStyles.stepText}>{step}</Text>
                  <View style={dynamicStyles.stepActions}>
                    <TouchableOpacity
                      onPress={() => {
                        setNewStep(step);
                        setEditingStepIndex(index);
                      }}
                    >
                      <Ionicons name="pencil" size={18} color={theme.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteStep(index)}>
                      <Ionicons name="trash-outline" size={18} color="#F44336" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))}

              <View style={dynamicStyles.form}>
                <View style={[dynamicStyles.inputContainer, { alignItems: 'flex-start' }]}>
                  <Ionicons name="list-outline" size={20} color={theme.textSecondary} style={[dynamicStyles.inputIcon, { marginTop: 12 }]} />
                  <TextInput
                    style={[dynamicStyles.inputField, dynamicStyles.textArea]}
                    placeholder={editingStepIndex !== null ? t('mealPlan.editStep') : t('mealPlan.newStep')}
                    placeholderTextColor={theme.textSecondary}
                    value={newStep}
                    onChangeText={setNewStep}
                    multiline
                    numberOfLines={3}
                  />
                </View>
                {newStep.trim() && (
                  <View style={dynamicStyles.formButtons}>
                    <TouchableOpacity
                      style={[dynamicStyles.button, dynamicStyles.buttonSecondary]}
                      onPress={() => {
                        setNewStep('');
                        setEditingStepIndex(null);
                      }}
                    >
                      <Text style={dynamicStyles.buttonSecondaryText}>{t('common.cancel')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[dynamicStyles.button, dynamicStyles.buttonPrimary]}
                      onPress={handleAddStep}
                    >
                      <Text style={dynamicStyles.buttonPrimaryText}>
                        {t(editingStepIndex !== null ? 'common.edit' : 'common.add')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          )}

          {/* PHOTOS TAB */}
          {activeTab === 'photos' && (
            <View style={dynamicStyles.section}>
              <Text style={dynamicStyles.sectionTitle}>{t('mealPlan.mealPhotos')}</Text>
              <View style={dynamicStyles.photoButtons}>
                <TouchableOpacity
                  style={[dynamicStyles.button, dynamicStyles.buttonPrimary, { flex: 1 }]}
                  onPress={handleTakePhoto}
                >
                  <Ionicons name="camera" size={20} color="#FFF" />
                  <Text style={dynamicStyles.buttonPrimaryText}>{t('mealPlan.takePhoto')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[dynamicStyles.button, dynamicStyles.buttonSecondary, { flex: 1 }]}
                  onPress={handlePickImage}
                >
                  <Ionicons name="images" size={20} color={theme.text} />
                  <Text style={dynamicStyles.buttonSecondaryText}>{t('mealPlan.gallery')}</Text>
                </TouchableOpacity>
              </View>

              <View style={dynamicStyles.photoGrid}>
                {photos.map((photo) => (
                  <View key={photo.id} style={dynamicStyles.photoCard}>
                    <Image source={{ uri: photo.photo_uri }} style={dynamicStyles.photo} />
                    <TouchableOpacity
                      style={dynamicStyles.photoDeleteButton}
                      onPress={() => handleDeletePhoto(photo.id)}
                    >
                      <Ionicons name="close-circle" size={24} color="#FFF" />
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              {photos.length === 0 && (
                <View style={dynamicStyles.emptyState}>
                  <Ionicons name="camera-outline" size={48} color={theme.textSecondary} />
                  <Text style={dynamicStyles.emptyText}>{t('mealPlan.noPhotos')}</Text>
                  <Text style={dynamicStyles.emptySubtext}>{t('mealPlan.addPhotoPrompt')}</Text>
                </View>
              )}
            </View>
          )}

          {/* TAGS TAB */}
          {activeTab === 'tags' && (
            <View style={dynamicStyles.section}>
              <Text style={dynamicStyles.sectionTitle}>{t('mealPlan.tagsAndCategories')}</Text>
              <View style={dynamicStyles.tagsContainer}>
                {allTags.map((tag) => {
                  const isSelected = selectedTags.some(t => t.id === tag.id);
                  return (
                    <TouchableOpacity
                      key={tag.id}
                      style={[
                        dynamicStyles.tagChip,
                        isSelected && { backgroundColor: tag.color + '30', borderColor: tag.color }
                      ]}
                      onPress={() => handleToggleTag(tag)}
                    >
                      <Text style={dynamicStyles.tagIcon}>{tag.icon}</Text>
                      <Text style={[dynamicStyles.tagText, isSelected && { color: tag.color }]}>
                        {tag.name}
                      </Text>
                      {isSelected && (
                        <Ionicons name="checkmark-circle" size={16} color={tag.color} />
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </ScrollView>
      </View>
    </LocalizedModal>
  );
};

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  headerTitle: {
    ...typography.h2,
    color: theme.text,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
    backgroundColor: theme.cardBackground,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 4,
  },
  tabActive: {
    borderBottomWidth: 2,
    borderBottomColor: theme.primary,
  },
  tabText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 11,
  },
  tabTextActive: {
    color: theme.primary,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  section: {
    padding: 20,
  },
  sectionTitle: {
    ...typography.h3,
    color: theme.text,
    marginBottom: 16,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
  },
  infoIcon: {
    fontSize: 20,
  },
  infoText: {
    ...typography.body,
    color: theme.text,
    flex: 1,
  },
  ingredientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    marginBottom: 8,
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
  },
  ingredientQuantity: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 2,
  },
  stepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    marginBottom: 8,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumberText: {
    ...typography.caption,
    color: '#FFF',
    fontWeight: '600',
  },
  stepText: {
    ...typography.body,
    color: theme.text,
    flex: 1,
  },
  stepActions: {
    flexDirection: 'row',
    gap: 12,
  },
  form: {
    marginTop: 12,
  },
  input: {
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    ...typography.body,
    color: theme.text,
    borderWidth: 1,
    borderColor: theme.border,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  inputIcon: {
    marginEnd: 8,
  },
  inputField: {
    flex: 1,
    padding: 12,
    ...typography.body,
    color: theme.text,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  formRow: {
    flexDirection: 'row',
    gap: 8,
  },
  formButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    borderRadius: 8,
    gap: 6,
  },
  buttonPrimary: {
    backgroundColor: theme.primary,
  },
  buttonPrimaryText: {
    ...typography.body,
    color: '#FFF',
    fontWeight: '600',
  },
  buttonSecondary: {
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
  },
  buttonSecondaryText: {
    ...typography.body,
    color: theme.text,
    fontWeight: '600',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    marginTop: 12,
    borderRadius: 8,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: theme.border,
  },
  addButtonText: {
    ...typography.body,
    color: theme.primary,
    fontWeight: '600',
  },
  photoButtons: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  photoCard: {
    width: '48%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoDeleteButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 12,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tagIcon: {
    fontSize: 16,
  },
  tagText: {
    ...typography.caption,
    color: theme.text,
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
  },
  emptySubtext: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 4,
  },
});

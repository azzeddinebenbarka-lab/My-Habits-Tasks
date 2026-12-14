import { DirectionalIcon } from '../components/DirectionalIcon';
import React, { useState, useRef } from 'react';
import {
  View,
  Image,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { authService } from '../services/authService';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const profiles = authService.getProfiles();

  const openingProfile = useRef(false);

  const handleOpenProfile = async (id?: string) => {
    if (openingProfile.current) return;
    if (!id && !name.trim()) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }

    openingProfile.current = true;
    setBusy(true);
    try {
      if (id) await authService.openProfile(id);
      else await authService.createProfile(name);
    } catch (error) {
      console.error('Error opening local profile:', error);
      Alert.alert(t('common.error'), t('auth.openProfileError'));
    } finally {
      openingProfile.current = false;
      setBusy(false);
    }
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={dynamicStyles.keyboardView}
      >
        <ScrollView contentContainerStyle={dynamicStyles.scrollContent}>
          <View style={dynamicStyles.header}>
            <View style={dynamicStyles.iconContainer}>
              <Image source={require('../../assets/icon.png')} style={dynamicStyles.brandIcon} />
            </View>
            <Text style={dynamicStyles.title}>{t('auth.appTitle')}</Text>
            <Text style={dynamicStyles.subtitle}>
              {t('auth.localProfileDescription')}
            </Text>
          </View>

          <View style={dynamicStyles.form}>
            {profiles.length > 0 ? profiles.map(profile => (
              <TouchableOpacity
                key={profile.id}
                accessibilityRole="button"
                accessibilityLabel={profile.email ? `${profile.name}, ${profile.email}` : profile.name}
                style={dynamicStyles.profileButton}
                disabled={busy}
                onPress={() => void handleOpenProfile(profile.id)}
              >
                <Ionicons name="person-circle-outline" size={24} color={theme.primary} />
                <View style={dynamicStyles.profileText}>
                  <Text style={dynamicStyles.profileName}>{profile.name}</Text>
                  {profile.email ? <Text style={dynamicStyles.subtitle}>{profile.email}</Text> : null}
                </View>
                <DirectionalIcon name="chevron-forward" size={18} color={theme.textSecondary} />
              </TouchableOpacity>
            )) : (
              <>
                <View style={dynamicStyles.inputContainer}>
                  <Ionicons name="person-outline" size={20} color={theme.textSecondary} />
                  <TextInput
                    style={dynamicStyles.input}
                    accessibilityLabel={t('auth.name')}
                    placeholder={t('auth.name')}
                    placeholderTextColor={theme.textSecondary}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                    editable={!busy}
                    returnKeyType="done"
                    onSubmitEditing={() => void handleOpenProfile()}
                  />
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={dynamicStyles.submitButton}
                  disabled={busy}
                  onPress={() => void handleOpenProfile()}
                >
                  <Text style={dynamicStyles.submitButtonText}>{t('auth.createLocalProfile')}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  iconContainer: {
    marginBottom: 20,
  },
  brandIcon: {
    width: 80,
    height: 80,
    borderRadius: 18,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    marginBottom: 8,
    fontWeight: '700',
  },
  subtitle: {
    ...typography.body,
    color: theme.textSecondary,
    textAlign: 'center',
  },
  form: {
    width: '100%',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  input: {
    flex: 1,
    marginStart: 12,
    ...typography.body,
    color: theme.text,
  },
  submitButton: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
  },
  submitButtonText: {
    ...typography.bodyBold,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  profileButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    backgroundColor: theme.cardBackground,
  },
  profileText: {
    flex: 1,
    marginHorizontal: 12,
    alignItems: 'flex-start',
  },
  profileName: {
    ...typography.bodyBold,
    color: theme.text,
  },
});

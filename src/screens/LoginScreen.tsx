import React, { useState } from 'react';
import {
  View,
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
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import { authService } from '../services/authService';

interface Props {
  onSuccess: () => void;
}

export default function LoginScreen({ onSuccess }: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert(t('common.error'), t('auth.fillAllFields'));
      return;
    }

    if (!isLogin) {
      if (!name.trim()) {
        Alert.alert(t('common.error'), t('auth.fillAllFields'));
        return;
      }
      if (password !== confirmPassword) {
        Alert.alert(t('common.error'), t('auth.passwordMismatch'));
        return;
      }
      if (password.length < 6) {
        Alert.alert(t('common.error'), t('auth.passwordTooShort'));
        return;
      }
    }

    const result = isLogin
      ? await authService.login(email, password)
      : await authService.register(email, password, name);

    if (result.success) {
      onSuccess();
    } else {
      Alert.alert(t('common.error'), t(result.error || 'auth.unknownError'));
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
              <Ionicons name="checkmark-circle" size={60} color={theme.primary} />
            </View>
            <Text style={dynamicStyles.title}>{t('auth.appTitle')}</Text>
            <Text style={dynamicStyles.subtitle}>
              {isLogin ? t('auth.welcomeBack') : t('auth.createAccount')}
            </Text>
          </View>

          <View style={dynamicStyles.form}>
            {!isLogin && (
              <View style={dynamicStyles.inputContainer}>
                <Ionicons name="person-outline" size={20} color={theme.textSecondary} />
                <TextInput
                  style={dynamicStyles.input}
                  placeholder={t('auth.name')}
                  placeholderTextColor={theme.textSecondary}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                />
              </View>
            )}

            <View style={dynamicStyles.inputContainer}>
              <Ionicons name="mail-outline" size={20} color={theme.textSecondary} />
              <TextInput
                style={dynamicStyles.input}
                placeholder={t('auth.email')}
                placeholderTextColor={theme.textSecondary}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={dynamicStyles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color={theme.textSecondary} />
              <TextInput
                style={dynamicStyles.input}
                placeholder={t('auth.password')}
                placeholderTextColor={theme.textSecondary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color={theme.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {!isLogin && (
              <View style={dynamicStyles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color={theme.textSecondary} />
                <TextInput
                  style={dynamicStyles.input}
                  placeholder={t('auth.confirmPassword')}
                  placeholderTextColor={theme.textSecondary}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                />
              </View>
            )}

            <TouchableOpacity style={dynamicStyles.submitButton} onPress={handleSubmit}>
              <Text style={dynamicStyles.submitButtonText}>
                {isLogin ? t('auth.login') : t('auth.register')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={dynamicStyles.switchButton}
              onPress={() => {
                setIsLogin(!isLogin);
                setEmail('');
                setPassword('');
                setName('');
                setConfirmPassword('');
              }}
            >
              <Text style={dynamicStyles.switchButtonText}>
                {isLogin ? t('auth.noAccount') : t('auth.haveAccount')}
              </Text>
            </TouchableOpacity>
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
    marginLeft: 12,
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
  switchButton: {
    marginTop: 16,
    alignItems: 'center',
  },
  switchButtonText: {
    ...typography.body,
    color: theme.primary,
  },
});

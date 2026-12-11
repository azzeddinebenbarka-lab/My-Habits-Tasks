import React, { useState, useEffect, useSyncExternalStore } from 'react';
import { AppState, View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, typography } from '../theme';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';

import { focusSecondsRemaining, focusTimerService } from '../services/focusTimerService';

export default function FocusScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const timer = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot);
  const { mode, sessions } = timer;
  const isRunning = timer.endsAt !== null;
  const [now, setNow] = useState(Date.now);
  const timeLeft = focusSecondsRemaining(timer, now);
  const [isEditing, setIsEditing] = useState(false);
  const [editMinutes, setEditMinutes] = useState('25');

  useEffect(() => {
    setNow(Date.now());
    if (!isRunning) return;
    const tick = () => setNow(Date.now());
    const interval = setInterval(tick, 250);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') tick();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [isRunning]);

  const updateTimer = (operation: Promise<void>) => {
    void operation.catch(error => console.error('Error updating focus timer:', error));
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleTimerTap = () => {
    if (!isRunning) {
      setIsEditing(true);
      const currentMinutes = Math.floor(timeLeft / 60);
      setEditMinutes(currentMinutes.toString());
    }
  };

  const handleMinutesChange = (text: string) => {
    const numericText = text.replace(/[^0-9]/g, '');
    setEditMinutes(numericText);
  };

  const handleMinutesSubmit = () => {
    const minutes = Number(editMinutes);
    if (!editMinutes || !Number.isSafeInteger(minutes) || minutes < 1) {
      setIsEditing(false);
      return;
    }
    const clampedMinutes = Math.max(1, Math.min(minutes, 180)); // Entre 1 et 180 minutes
    updateTimer(focusTimerService.changeDuration(clampedMinutes * 60));
    setIsEditing(false);
  };

  const dynamicStyles = styles(theme);

  return (
    <SafeAreaView style={dynamicStyles.container}>
      <View style={dynamicStyles.headerContainer}>
        <View style={dynamicStyles.header}>
          <View>
            <Text style={dynamicStyles.welcomeText}>{t('focus.pomodoro')}</Text>
            <Text style={dynamicStyles.title}>{t('focus.title')}</Text>
          </View>
          <View style={dynamicStyles.sessionsContainer}>
            <Ionicons name="flame" size={22} color={theme.streak} />
            <Text style={dynamicStyles.sessionsText}>{sessions}</Text>
          </View>
        </View>
      </View>

      <ScrollView 
        style={dynamicStyles.scrollView}
        contentContainerStyle={dynamicStyles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={dynamicStyles.modeSelector}>
        <TouchableOpacity
          style={[dynamicStyles.modeButton, mode === 'focus' && dynamicStyles.modeButtonActive]}
          onPress={() => updateTimer(focusTimerService.changeMode('focus'))}
        >
          <Text style={[dynamicStyles.modeButtonText, mode === 'focus' && dynamicStyles.modeButtonTextActive]}>
            {t('focus.focus')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[dynamicStyles.modeButton, mode === 'shortBreak' && dynamicStyles.modeButtonActive]}
          onPress={() => updateTimer(focusTimerService.changeMode('shortBreak'))}
        >
          <Text style={[dynamicStyles.modeButtonText, mode === 'shortBreak' && dynamicStyles.modeButtonTextActive]}>
            {t('focus.shortBreak')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[dynamicStyles.modeButton, mode === 'longBreak' && dynamicStyles.modeButtonActive]}
          onPress={() => updateTimer(focusTimerService.changeMode('longBreak'))}
        >
          <Text style={[dynamicStyles.modeButtonText, mode === 'longBreak' && dynamicStyles.modeButtonTextActive]}>
            {t('focus.longBreak')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={dynamicStyles.timerContainer}>
        <View style={dynamicStyles.circleContainer}>
          <TouchableOpacity 
            style={[dynamicStyles.progressCircle, { 
              borderColor: mode === 'focus' ? colors.primary : colors.success,
              borderWidth: 8,
            }]}
            onPress={handleTimerTap}
            disabled={isRunning}
            activeOpacity={isRunning ? 1 : 0.7}
          >
            {isEditing ? (
              <View style={dynamicStyles.editContainer}>
                <TextInput
                  style={dynamicStyles.timerInput}
                  value={editMinutes}
                  onChangeText={handleMinutesChange}
                  onSubmitEditing={handleMinutesSubmit}
                  onBlur={handleMinutesSubmit}
                  keyboardType="number-pad"
                  maxLength={3}
                  autoFocus
                  selectTextOnFocus
                />
                <Text style={dynamicStyles.minutesLabel}>{t('focus.minutes')}</Text>
              </View>
            ) : (
              <>
                <Text style={dynamicStyles.timerText}>{formatTime(timeLeft)}</Text>
                <Text style={dynamicStyles.timerLabel}>
                  {isRunning 
                    ? (mode === 'focus' ? t('focus.stayFocused') : t('focus.takeBreak'))
                    : t('focus.tapToEdit')
                  }
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={dynamicStyles.controls}>
          <TouchableOpacity
            style={[dynamicStyles.controlButton, dynamicStyles.mainButton]}
            onPress={() => updateTimer(focusTimerService.toggle())}
          >
            <Ionicons 
              name={isRunning ? 'pause' : 'play'} 
              size={32} 
              color="#FFFFFF" 
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={dynamicStyles.controlButton}
            onPress={() => updateTimer(focusTimerService.reset())}
          >
            <Ionicons name="refresh" size={28} color={theme.primary} />
          </TouchableOpacity>
        </View>

        <View style={dynamicStyles.tips}>
          <Text style={dynamicStyles.tipsTitle}>{t('focus.tips')}</Text>
          {mode === 'focus' ? (
            <>
              <Text style={dynamicStyles.tipsText}>{t('focus.focusTips.tip1')}</Text>
              <Text style={dynamicStyles.tipsText}>{t('focus.focusTips.tip2')}</Text>
              <Text style={dynamicStyles.tipsText}>{t('focus.focusTips.tip3')}</Text>
            </>
          ) : (
            <>
              <Text style={dynamicStyles.tipsText}>{t('focus.breakTips.tip1')}</Text>
              <Text style={dynamicStyles.tipsText}>{t('focus.breakTips.tip2')}</Text>
              <Text style={dynamicStyles.tipsText}>{t('focus.breakTips.tip3')}</Text>
            </>
          )}
        </View>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = (theme: any) => StyleSheet.create({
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  welcomeText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 14,
    marginBottom: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    ...typography.h1,
    color: theme.text,
    fontSize: 28,
    fontWeight: '700',
  },
  sessionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.cardBackground,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sessionsText: {
    ...typography.bodyBold,
    color: theme.text,
    marginLeft: 8,
    fontSize: 16,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 40,
  },
  modeSelector: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 8,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: theme.primary,
  },
  modeButtonText: {
    ...typography.caption,
    fontSize: 13,
    color: theme.textSecondary,
  },
  modeButtonTextActive: {
    color: '#FFFFFF',
  },
  timerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  circleContainer: {
    marginVertical: 40,
    alignItems: 'center',
    position: 'relative',
  },
  progressCircle: {
    width: 260,
    height: 260,
    borderRadius: 130,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.cardBackground,
  },
  editContainer: {
    alignItems: 'center',
  },
  timerInput: {
    fontSize: 56,
    color: theme.text,
    fontWeight: '300',
    textAlign: 'center',
    minWidth: 120,
  },
  minutesLabel: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: 8,
  },
  timerText: {
    fontSize: 56,
    color: theme.text,
    fontWeight: '300',
  },
  timerLabel: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: 8,
  },
  controls: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 20,
  },
  controlButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.primary,
  },
  tips: {
    marginTop: 40,
    backgroundColor: theme.cardBackground,
    borderRadius: 16,
    padding: 20,
    width: '100%',
  },
  tipsTitle: {
    ...typography.h4,
    color: theme.text,
    marginBottom: 12,
  },
  tipsText: {
    ...typography.body,
    color: theme.textSecondary,
    marginBottom: 6,
  },
});

import { DrawerMenuButton } from '../components/DrawerMenuButton';
import { DirectionalIcon } from '../components/DirectionalIcon';
import { LocalizedModal } from '../components/LocalizedModal';
import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { useTranslation } from '../i18n';
import { useTheme } from '../contexts/ThemeContext';
import type { TabParamList } from '../navigation/types';
import type { Theme } from '../theme/themes';
import {
  focusSecondsRemaining,
  focusTimeUnits,
  focusTimerService,
  wrapFocusValue,
  type FocusTimeUnit,
} from '../services/focusTimerService';

const units = ['hours', 'minutes', 'seconds'] as const;
const rowHeight = 66;
const unitHeight = 38;
const formatPart = (value: number) => String(value).padStart(2, '0');
const stepsForDrag = (dy: number) => Math.sign(-dy) * Math.floor((Math.abs(dy) + rowHeight / 2) / rowHeight);
const ringRadius = 109;
const circumference = 2 * Math.PI * ringRadius;

function SessionDial({ remaining, duration, theme, label, onEdit }: {
  remaining: number;
  duration: number;
  theme: Theme;
  label: string;
  onEdit?: () => void;
}) {
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor(remaining / 60) % 60;
  const seconds = remaining % 60;
  const time = (hours ? [hours, minutes, seconds] : [minutes, seconds]).map(formatPart).join(':');
  const progress = duration > 0 ? Math.min(1, Math.max(0, remaining / duration)) : 0;

  const Dial = onEdit ? TouchableOpacity : View;
  return (
    <Dial style={styles.dial} accessible accessibilityRole={onEdit ? 'button' : 'timer'}
      accessibilityLabel={label} accessibilityValue={{ text: time }} onPress={onEdit}>
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox="0 0 248 248">
          <Defs>
            <LinearGradient id="focusRing" x1="10%" y1="0%" x2="95%" y2="90%">
              <Stop offset="0" stopColor="#59B7FF" />
              <Stop offset="1" stopColor="#1757D2" />
            </LinearGradient>
          </Defs>
          <Circle cx={124} cy={124} r={ringRadius} stroke={theme.primary} strokeOpacity={0.17} strokeWidth={11} fill="none" />
          {progress > 0 && (
            <Circle cx={124} cy={124} r={ringRadius} stroke="url(#focusRing)" strokeWidth={11}
              strokeLinecap="round" fill="none" rotation={-90} origin="124, 124"
              strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - progress)} />
          )}
        </Svg>
      </View>
      <Text style={[styles.dialTime, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
      {onEdit && <Ionicons name="pencil-outline" size={17} color={theme.primary} />}
    </Dial>
  );
}

function TimeWheel({ label, value, count, onAdjust, theme }: {
  label: string;
  value: number;
  count: number;
  onAdjust: (steps: number) => void;
  theme: Theme;
}) {
  const [steps, setSteps] = useState(0);
  const gesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => Math.abs(dy) > Math.max(8, Math.abs(dx)),
    onPanResponderMove: (_, { dy }) => setSteps(stepsForDrag(dy)),
    onPanResponderRelease: (_, { dy }) => {
      const moved = stepsForDrag(dy);
      if (moved) onAdjust(moved);
      else if (Math.abs(dy) >= 10) onAdjust(Math.sign(-dy));
      setSteps(0);
    },
    onPanResponderTerminate: () => setSteps(0),
  }), [onAdjust]);

  const displayed = wrapFocusValue(value + steps, count);
  const valueText = (offset: number) => formatPart(wrapFocusValue(displayed + offset, count));
  const renderNeighbor = (offset: -1 | 1) => (
    <TouchableOpacity style={styles.wheelRow} onPress={() => onAdjust(offset)}>
      <Text style={[styles.digit, styles.neighbor, { color: theme.textSecondary, opacity: 0.32 }]}
        adjustsFontSizeToFit numberOfLines={1}>{valueText(offset)}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.wheel} {...gesture.panHandlers}
      accessible accessibilityLabel={label} accessibilityRole="adjustable"
      accessibilityValue={{ min: 0, max: count - 1, now: value, text: formatPart(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName === 'increment') onAdjust(1);
        if (event.nativeEvent.actionName === 'decrement') onAdjust(-1);
      }}>
      <Text style={[styles.unit, { color: theme.textSecondary }]}>{label}</Text>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {renderNeighbor(-1)}
        <View style={styles.wheelRow}>
          <Text style={[styles.digit, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={1}>{valueText(0)}</Text>
        </View>
        {renderNeighbor(1)}
      </View>
    </View>
  );
}

export default function FocusScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const navigation = useNavigation<BottomTabNavigationProp<TabParamList, 'Focus'>>();
  const timer = useSyncExternalStore(focusTimerService.subscribe, focusTimerService.getSnapshot);
  const isRunning = timer.endsAt !== null;
  const [now, setNow] = useState(Date.now);
  const [draftDuration, setDraftDuration] = useState<number | null>(null);
  const timeLeft = focusSecondsRemaining(timer, now);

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

  const update = (operation: Promise<void>) => {
    void operation.catch(() => Alert.alert(t('common.error'), t('forms.saveFailed')));
  };

  const back = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Home');
  };
  const paused = !isRunning && (timer.pausedMs !== undefined || timer.remaining < timer.duration);
  const sessionOpen = isRunning || paused;
  const phase = t(`focus.${timer.mode}`);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <DrawerMenuButton />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')}
          style={styles.iconButton} onPress={back}>
          <DirectionalIcon name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{t('focus.title')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.sessionContent} showsVerticalScrollIndicator={false}>
        <View style={styles.phase}>
          <View style={[styles.phaseDot, { backgroundColor: theme.primary }]} />
          <Text style={[styles.mode, { color: theme.textSecondary }]}>{phase}</Text>
        </View>
        <SessionDial remaining={timeLeft} duration={timer.duration} theme={theme}
          label={t(isRunning ? 'focus.timeRemaining' : 'focus.editDuration')}
          onEdit={isRunning ? undefined : () => setDraftDuration(timer.duration)} />
        <View style={styles.sessionActions}>
          {([
            {
              icon: isRunning ? 'pause' : 'play',
              label: isRunning ? 'focus.pauseTimer' : paused ? 'focus.resumeTimer' : 'focus.startTimer',
              action: isRunning ? focusTimerService.pause : focusTimerService.start,
              disabled: !isRunning && timeLeft === 0,
            },
            { icon: 'stop', label: 'focus.stopTimer', action: focusTimerService.reset, disabled: !sessionOpen },
          ] as const).map(({ icon, label, action, disabled }) => (
            <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={t(label)}
              accessibilityState={{ disabled }} disabled={disabled}
              style={[styles.sessionAction, disabled && { opacity: 0.4 }]} onPress={() => update(action())}>
              <View style={[styles.roundAction, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                <Ionicons name={icon} color={theme.text} size={23} />
              </View>
              <Text style={[styles.sessionLabel, { color: theme.textSecondary }]}>{t(label)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
      <LocalizedModal visible={draftDuration !== null} transparent animationType="fade" onRequestClose={() => setDraftDuration(null)}>
        <View style={styles.overlay}>
          <ScrollView contentContainerStyle={styles.editorContent} bounces={false}>
            <View accessibilityViewIsModal style={[styles.editor, { backgroundColor: theme.background }]}>
              <Text accessibilityRole="header" style={[styles.editorTitle, { color: theme.text }]}>{t('focus.editDuration')}</Text>
              <View style={styles.wheels}>
                <View pointerEvents="none" style={[styles.selectionBand, {
                  backgroundColor: theme.cardBackground,
                  borderColor: theme.border,
                }]} />
                {units.map(unit => {
                  const { count, seconds } = focusTimeUnits[unit];
                  const value = Math.floor((draftDuration ?? 0) / seconds) % count;
                  return (
                    <TimeWheel key={unit} label={t(`focus.timerUnits.${unit}`)} value={value} count={count} theme={theme}
                      onAdjust={steps => setDraftDuration(current => {
                        if (current === null) return null;
                        const part = Math.floor(current / seconds) % count;
                        return current + (wrapFocusValue(part + steps, count) - part) * seconds;
                      })} />
                  );
                })}
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('focus.tenMinutePreset')}
                style={[styles.quickPreset, { backgroundColor: theme.cardBackground }]} onPress={() => setDraftDuration(600)}>
                <Text style={[styles.sessionLabel, { color: theme.primary }]}>00:10:00</Text>
              </TouchableOpacity>
              <View style={styles.editorActions}>
                <TouchableOpacity accessibilityRole="button" style={styles.editorButton} onPress={() => setDraftDuration(null)}>
                  <Text style={[styles.sessionLabel, { color: theme.textSecondary }]}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" style={[styles.editorButton, { backgroundColor: '#1757D2' }]}
                  onPress={async () => {
                    if (draftDuration === null) return;
                    try {
                      await focusTimerService.changeDuration(draftDuration);
                      setDraftDuration(null);
                    } catch {
                      Alert.alert(t('common.error'), t('forms.saveFailed'));
                    }
                  }}>
                  <Text style={[styles.sessionLabel, { color: '#FFF', fontWeight: '700' }]}>{t('common.save')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </LocalizedModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '700', flex: 1 },
  sessionContent: { flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 30 },
  phase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  phaseDot: { width: 8, height: 8, borderRadius: 4 },
  dial: { width: '100%', maxWidth: 300, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dialTime: { width: '76%', textAlign: 'center', fontSize: 53, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sessionActions: { width: '100%', maxWidth: 300, flexDirection: 'row', justifyContent: 'space-around', gap: 16 },
  sessionAction: { flex: 1, alignItems: 'center', gap: 8 },
  roundAction: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sessionLabel: { fontSize: 14, textAlign: 'center' },
  mode: { textAlign: 'center', marginBottom: 12, fontSize: 15 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: '#0008' },
  editorContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  editor: { width: '100%', maxWidth: 410, borderRadius: 24, padding: 16, gap: 14 },
  editorTitle: { fontSize: 19, fontWeight: '700', textAlign: 'center' },
  quickPreset: { alignSelf: 'center', minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  editorActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  editorButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12 },
  selectionBand: {
    position: 'absolute',
    top: unitHeight + rowHeight,
    left: 0,
    right: 0,
    height: rowHeight,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  wheel: { flex: 1, minWidth: 0, alignItems: 'stretch' },
  unit: { height: unitHeight, textAlign: 'center', fontSize: 14, fontWeight: '500' },
  wheelRow: { height: rowHeight, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 50, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center', width: '100%' },
  neighbor: { fontWeight: '400' },
});

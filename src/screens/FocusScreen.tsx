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

function SessionDial({ remaining, duration, theme, label }: {
  remaining: number;
  duration: number;
  theme: Theme;
  label: string;
}) {
  const hours = Math.floor(remaining / 3600);
  const minutes = Math.floor(remaining / 60) % 60;
  const seconds = remaining % 60;
  const time = (hours ? [hours, minutes, seconds] : [minutes, seconds]).map(formatPart).join(':');
  const progress = duration > 0 ? Math.min(1, Math.max(0, remaining / duration)) : 0;

  return (
    <View style={styles.dial} accessible accessibilityRole="timer" accessibilityLabel={label} accessibilityValue={{ text: time }}>
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" viewBox="0 0 248 248">
          <Defs>
            <LinearGradient id="focusRing" x1="10%" y1="0%" x2="95%" y2="90%">
              <Stop offset="0" stopColor={theme.purple} />
              <Stop offset="1" stopColor="#6322CC" />
            </LinearGradient>
          </Defs>
          <Circle cx={124} cy={124} r={ringRadius} stroke={theme.purple} strokeOpacity={0.17} strokeWidth={11} fill="none" />
          {progress > 0 && (
            <Circle cx={124} cy={124} r={ringRadius} stroke="url(#focusRing)" strokeWidth={11}
              strokeLinecap="round" fill="none" rotation={-90} origin="124, 124"
              strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - progress)} />
          )}
        </Svg>
      </View>
      <Text style={[styles.dialTime, { color: theme.text }]} adjustsFontSizeToFit numberOfLines={1}>{time}</Text>
    </View>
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
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')}
          style={styles.iconButton} onPress={back}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{t('focus.title')}</Text>
      </View>
      {sessionOpen ? (
        <ScrollView contentContainerStyle={styles.sessionContent} showsVerticalScrollIndicator={false}>
          <View style={styles.phase}>
            <View style={[styles.phaseDot, { backgroundColor: theme.purple }]} />
            <Text style={[styles.mode, { color: theme.textSecondary }]}>{phase}</Text>
          </View>
          <SessionDial remaining={timeLeft} duration={timer.duration} theme={theme} label={t('focus.timeRemaining')} />
          <View style={styles.sessionActions}>
            {([
              [isRunning ? 'pause' : 'play', isRunning ? 'focus.pauseTimer' : 'focus.resumeTimer',
                isRunning ? focusTimerService.pause : focusTimerService.start],
              ['stop', 'focus.stopTimer', focusTimerService.reset],
            ] as const).map(([icon, label, action]) => (
              <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={t(label)}
                style={styles.sessionAction} onPress={() => update(action())}>
                <View style={[styles.roundAction, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}>
                  <Ionicons name={icon} color={theme.text} size={23} />
                </View>
                <Text style={[styles.sessionLabel, { color: theme.textSecondary }]}>{t(label)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.timer}>
            {timer.mode !== 'focus' && (
              <Text style={[styles.mode, { color: theme.textSecondary }]}>{t(`focus.${timer.mode}`)}</Text>
            )}
            <View style={styles.wheels}>
              <View pointerEvents="none" style={[styles.selectionBand, {
                backgroundColor: theme.cardBackground,
                borderColor: theme.border,
              }]} />
              {units.map((unit, index) => {
                const { count, seconds } = focusTimeUnits[unit];
                return (
                  <React.Fragment key={unit}>
                    {index > 0 && <Text accessible={false} importantForAccessibility="no"
                      style={[styles.separator, { color: theme.text }]}>:</Text>}
                    <TimeWheel label={t(`focus.timerUnits.${unit}`)} value={Math.floor(timeLeft / seconds) % count}
                      count={count} theme={theme}
                      onAdjust={steps => update(focusTimerService.adjustDuration(unit, steps))} />
                  </React.Fragment>
                );
              })}
            </View>
          </View>

          <View style={styles.presetArea}>
            <TouchableOpacity accessibilityRole="button"
              accessibilityLabel={t('focus.tenMinutePreset')}
              style={[styles.preset, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
              onPress={() => update(focusTimerService.changeDuration(600))}>
              <Text style={[styles.presetText, { color: theme.text }]}>00:10:00</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: timeLeft === 0 }} disabled={timeLeft === 0}
            onPress={() => update(focusTimerService.start())}
            style={[styles.action, { backgroundColor: '#6322CC', opacity: timeLeft > 0 ? 1 : 0.5 }]}>
            <Ionicons name="play" color="#FFF" size={20} />
            <Text style={styles.actionText}>{t('focus.startTimer')}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '700', flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 28, alignItems: 'center', justifyContent: 'space-between', gap: 28 },
  sessionContent: { flexGrow: 1, padding: 24, alignItems: 'center', justifyContent: 'center', gap: 30 },
  phase: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  phaseDot: { width: 8, height: 8, borderRadius: 4 },
  dial: { width: '100%', maxWidth: 300, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dialTime: { width: '76%', textAlign: 'center', fontSize: 53, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sessionActions: { width: '100%', maxWidth: 300, flexDirection: 'row', justifyContent: 'space-around', gap: 16 },
  sessionAction: { flex: 1, alignItems: 'center', gap: 8 },
  roundAction: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sessionLabel: { fontSize: 14, textAlign: 'center' },
  timer: { width: '100%', maxWidth: 420 },
  mode: { textAlign: 'center', marginBottom: 12, fontSize: 15 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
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
  separator: { fontSize: 38, fontWeight: '700', marginTop: unitHeight, paddingHorizontal: 2 },
  presetArea: { alignItems: 'center', minHeight: 104, justifyContent: 'center' },
  preset: { width: 96, height: 96, borderRadius: 48, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  presetText: { fontSize: 16, fontWeight: '500', fontVariant: ['tabular-nums'] },
  action: { flexDirection: 'row', gap: 9, minHeight: 54, minWidth: 160, paddingVertical: 14, paddingHorizontal: 26, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#FFF', fontSize: 19, fontWeight: '700', textAlign: 'center' },
});

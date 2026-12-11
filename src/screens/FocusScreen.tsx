import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Alert, AppState, PanResponder, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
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

function TimeWheel({ label, value, count, disabled, onAdjust, theme }: {
  label: string;
  value: number;
  count: number;
  disabled: boolean;
  onAdjust: (steps: number) => void;
  theme: Theme;
}) {
  const [steps, setSteps] = useState(0);
  const gesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, { dx, dy }) => !disabled && Math.abs(dy) > Math.max(8, Math.abs(dx)),
    onPanResponderMove: (_, { dy }) => setSteps(stepsForDrag(dy)),
    onPanResponderRelease: (_, { dy }) => {
      const moved = stepsForDrag(dy);
      if (moved) onAdjust(moved);
      else if (Math.abs(dy) >= 10) onAdjust(Math.sign(-dy));
      setSteps(0);
    },
    onPanResponderTerminate: () => setSteps(0),
  }), [disabled, onAdjust]);

  const displayed = wrapFocusValue(value + steps, count);
  const valueText = (offset: number) => formatPart(wrapFocusValue(displayed + offset, count));
  const renderNeighbor = (offset: -1 | 1) => (
    <TouchableOpacity style={styles.wheelRow} disabled={disabled} onPress={() => onAdjust(offset)}>
      <Text style={[styles.digit, styles.neighbor, { color: theme.textSecondary, opacity: disabled ? 0 : 0.32 }]}
        adjustsFontSizeToFit numberOfLines={1}>{valueText(offset)}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.wheel} {...gesture.panHandlers}
      accessible accessibilityLabel={label} accessibilityRole={disabled ? 'text' : 'adjustable'}
      accessibilityValue={{ min: 0, max: count - 1, now: value, text: formatPart(value) }}
      accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event => {
        if (disabled) return;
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
  const canStart = isRunning || timeLeft > 0;
  const actionLabel = t(isRunning ? 'focus.pauseTimer' : paused ? 'focus.resumeTimer' : 'focus.startTimer');

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('common.back')}
          style={styles.iconButton} onPress={back}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{t('focus.title')}</Text>
      </View>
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
                    count={count} disabled={isRunning} theme={theme}
                    onAdjust={steps => update(focusTimerService.adjustDuration(unit, steps))} />
                </React.Fragment>
              );
            })}
          </View>
        </View>

        <View style={styles.presetArea}>
          <TouchableOpacity accessibilityRole="button"
            accessibilityLabel={t(isRunning ? 'focus.resetTimer' : 'focus.tenMinutePreset')}
            style={[styles.preset, { backgroundColor: theme.cardBackground, borderColor: theme.border }]}
            onPress={() => update(isRunning ? focusTimerService.reset() : focusTimerService.changeDuration(600))}>
            {isRunning
              ? <Ionicons name="refresh-outline" size={26} color={theme.text} />
              : <Text style={[styles.presetText, { color: theme.text }]}>00:10:00</Text>}
          </TouchableOpacity>
          {paused && (
            <TouchableOpacity accessibilityRole="button" onPress={() => update(focusTimerService.reset())}
              style={styles.iconButton} accessibilityLabel={t('focus.resetTimer')}>
              <Ionicons name="refresh-outline" size={21} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !canStart }} disabled={!canStart}
          onPress={() => update(isRunning ? focusTimerService.pause() : focusTimerService.start())}
          style={[styles.action, { backgroundColor: theme.primary, opacity: canStart ? 1 : 0.5 }]}>
          <Ionicons name={isRunning ? 'pause' : 'play'} color="#FFF" size={20} />
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, fontWeight: '700', flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 28, alignItems: 'center', justifyContent: 'space-between', gap: 28 },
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

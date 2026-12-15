import { DrawerMenuButton } from '../components/DrawerMenuButton';
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, usePreventRemove } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { LocalizedModal } from '../components/LocalizedModal';
import { TasbihFace } from '../components/TasbihFace';
import { useTranslation } from '../i18n';
import type { RootStackParamList } from '../navigation/types';
import { canFloatAutomaticTasbih, canFloatTasbih, floatTasbih } from '../services/floatingTasbih';
import { syncTasbihReminders } from '../services/tasbihReminders';
import {
  parseTasbihNumber, TASBIH_ACCENTS, TASBIH_VIEWS, tasbihCounters, tasbihProgress,
  type TasbihAccent, type TasbihView,
} from '../services/tasbihCounters';
import { lightTheme, type Theme } from '../theme/themes';

interface Draft {
  id?: string;
  name: string;
  repetitions: string;
  rounds: string;
  vibrate: boolean;
  accent: TasbihAccent;
}

const newDraft: Draft = {
  name: '', repetitions: '', rounds: '1', vibrate: false, accent: 'default',
};
const AUTO_TAP_COUNT = 3;
const tasbihTheme: Theme = {
  ...lightTheme, background: '#F7F5EB', cardBackground: '#FFFEF8',
  text: '#351D4B', textSecondary: '#604568', primary: '#753BC2', border: '#E6DAEE',
  green: '#07845C',
};
const dialTheme: Theme = {
  ...tasbihTheme, background: '#281438', cardBackground: '#382247',
  text: '#FFF3D6', textSecondary: '#E9DDF0', primary: '#ECC56E', border: '#614775',
  danger: '#FFA399',
};
const modeIcons = { dial: 'scan-circle-outline', beads: 'aperture-outline', classic: 'list-outline' } as const;

export default function TasbihScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Tasbih'>) {
  const { t, direction } = useTranslation();
  const focused = useIsFocused();
  const { bottom } = useSafeAreaInsets();
  const { activeId, counters } = useSyncExternalStore(tasbihCounters.subscribe, tasbihCounters.getSnapshot);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showCounters, setShowCounters] = useState(false);
  const [emptyDisplay, setEmptyDisplay] = useState<TasbihView>('dial');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [canFloat, setCanFloat] = useState(false);
  const [openingFloat, setOpeningFloat] = useState(false);
  const [calibratingId, setCalibratingId] = useState<string | null>(null);
  const [savingCalibration, setSavingCalibration] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [delay, setDelay] = useState<number | null>(null);
  const [automatic, setAutomatic] = useState<{ id: string; delay: number } | null>(null);
  const tapTimes = useRef<number[]>([]);
  const savingCalibrationRef = useRef(false);
  const interrupted = useRef(false);
  const transferringToFloat = useRef(false);
  const savingDraft = useRef(false);
  const counterId = route.params?.counterId;
  const reminderKey = route.params?.reminderKey;

  const load = React.useCallback(() => {
    setLoadStatus('loading');
    const ready = counterId ? tasbihCounters.select(counterId) : tasbihCounters.load();
    void ready.then(() => setLoadStatus('ready'), () => setLoadStatus('failed'));
  }, [counterId]);
  useEffect(load, [load, reminderKey]);
  useEffect(() => {
    let mounted = true;
    void canFloatTasbih().then(available => {
      if (mounted) setCanFloat(available);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const active = counters.find(counter => counter.id === activeId);
  const orderedCounters = [...counters].sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)));
  const savedDelay = active?.autoDelayMs;
  const progress = active ? tasbihProgress(active) : null;
  const display = active ? active.display ?? 'dial' : emptyDisplay;
  const isDial = display === 'dial';
  const theme = isDial ? dialTheme : tasbihTheme;
  const styles = makeStyles(theme, isDial);
  const locale = t('common.locale');
  const format = (value: number) => value.toLocaleString(locale);
  const formatRatio = (count: number, target: number) =>
    t('tasbih.ratio', { count: format(count), target: format(target) });
  const progressPercent = progress
    ? (progress.percent / 100).toLocaleString(locale, { style: 'percent' })
    : '';
  const accents: Record<TasbihAccent, string> = {
    default: tasbihTheme.primary, emerald: theme.green, violet: theme.purple, amber: theme.orange,
    sky: '#63B8FF', mint: '#54E1C1', rose: '#F29AC8', coral: '#FF8071', gold: '#F6CD55',
  };
  const accent = accents[active?.accent ?? 'default'] ?? accents.default;

  const reportError = React.useCallback(() => Alert.alert(t('common.error'), t('tasbih.saveError')), [t]);
  const run = (operation: Promise<unknown>) => { void operation.catch(reportError); };

  usePreventRemove(automatic !== null, ({ data }) => {
    Alert.alert(t('tasbih.autoExitTitle'), t('tasbih.autoExitMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('tasbih.autoStopAndLeave'),
        onPress: () => {
          setAutomatic(null);
          navigation.dispatch(data.action);
        },
      },
    ]);
  });

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active' || !interrupted.current) return;
      interrupted.current = false;
      Alert.alert(t('tasbih.autoExitTitle'), t('tasbih.autoInterrupted'));
    });
    return () => subscription.remove();
  }, [t]);

  useEffect(() => {
    if (!automatic) return;
    if (!focused || activeId !== automatic.id || AppState.currentState === 'background') {
      setAutomatic(null);
      return;
    }

    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
    };
    const tick = async () => {
      if (stopped || transferringToFloat.current || tasbihCounters.getSnapshot().activeId !== automatic.id) {
        if (!stopped) setAutomatic(null);
        return;
      }
      const startedAt = performance.now();
      try {
        const vibrate = await tasbihCounters.changeCount(automatic.id, 1);
        if (stopped) return;
        if (vibrate && Platform.OS !== 'web') Vibration.vibrate(100);
        timer = setTimeout(tick, Math.max(0, automatic.delay - (performance.now() - startedAt)));
      } catch {
        if (stopped) return;
        setAutomatic(null);
        reportError();
      }
    };
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') return;
      if (!transferringToFloat.current) interrupted.current = true;
      stop();
      setAutomatic(null);
    });
    timer = setTimeout(tick, automatic.delay);
    return () => {
      stop();
      subscription.remove();
    };
  }, [activeId, automatic, focused, reportError]);

  const clearCalibration = () => {
    tapTimes.current = [];
    setTapCount(0);
    setDelay(null);
  };

  const openCalibration = (id: string) => {
    clearCalibration();
    setCalibratingId(id);
  };

  const closeCalibration = () => {
    if (!savingCalibrationRef.current) setCalibratingId(null);
  };

  const saveCalibration = async (id: string, measuredDelay: number) => {
    if (savingCalibrationRef.current) return;
    savingCalibrationRef.current = true;
    setSavingCalibration(true);
    try {
      await tasbihCounters.setAutoDelay(id, measuredDelay);
      setCalibratingId(null);
      if (tasbihCounters.getSnapshot().activeId === id && navigation.isFocused()
        && (!AppState.currentState || AppState.currentState === 'active')) {
        setAutomatic({ id, delay: measuredDelay });
      }
    } catch {
      reportError();
    } finally {
      savingCalibrationRef.current = false;
      setSavingCalibration(false);
    }
  };

  const recordTap = () => {
    const times = tapTimes.current;
    if (times.length >= AUTO_TAP_COUNT) return;
    times.push(performance.now());
    setTapCount(times.length);
    if (times.length === AUTO_TAP_COUNT) {
      const average = (times[2] - times[0]) / 2;
      setDelay(Math.min(2_147_483_647, Math.max(1, Math.round(average))));
    }
  };

  const openFloat = async (id: string) => {
    if (openingFloat || transferringToFloat.current) return;
    const running = automatic?.id === id ? automatic : null;
    if (running && !canFloatAutomaticTasbih()) {
      Alert.alert(t('tasbih.float'), t('tasbih.floatAutoUpdate'));
      return;
    }
    transferringToFloat.current = true;
    if (running) setAutomatic(null);
    setOpeningFloat(true);
    try {
      if (await floatTasbih(id, running !== null)) return;
    } catch {
      // The system may decline PiP while the app is transitioning.
    } finally {
      transferringToFloat.current = false;
      setOpeningFloat(false);
    }
    if (running && tasbihCounters.getSnapshot().activeId === id && navigation.isFocused()
      && (!AppState.currentState || AppState.currentState === 'active')) {
      setAutomatic({ ...running });
    }
    Alert.alert(t('tasbih.float'), t('tasbih.floatUnavailable'));
  };

  const refreshReminders = async () => {
    try {
      await syncTasbihReminders();
    } catch {
      Alert.alert(t('common.error'), t('tasbih.reminderError'));
    }
  };

  const confirm = (title: string, message: string, label: string, action: () => Promise<void>) => {
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => run(action()) },
    ]);
  };

  const openEditor = (value: Draft) => {
    setShowCounters(false);
    setValidationError(null);
    setDraft(value);
  };

  const openCounterMenu = () => {
    Alert.alert(t('tasbih.counterMenu'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('tasbih.newCounter'), onPress: () => openEditor(newDraft) },
      { text: t('tasbih.counters'), onPress: () => setShowCounters(true) },
    ]);
  };

  const increment = () => {
    if (!active) {
      openEditor(newDraft);
      return;
    }
    run(tasbihCounters.changeCount(active.id, 1).then(vibrate => {
      if (vibrate && Platform.OS !== 'web') Vibration.vibrate(100);
    }));
  };

  const save = async () => {
    if (!draft || savingDraft.current) return;
    const name = draft.name.trim();
    const hasTarget = draft.repetitions.trim() !== '';
    const repetitions = parseTasbihNumber(draft.repetitions);
    const rounds = hasTarget ? parseTasbihNumber(draft.rounds) : 1;
    if (!name || (hasTarget && repetitions === null) || rounds === null) {
      setValidationError('tasbih.invalid');
      return;
    }
    savingDraft.current = true;
    setSaving(true);
    try {
      const settings = { name, repetitions, rounds, vibrate: draft.vibrate, accent: draft.accent };
      if (draft.id) await tasbihCounters.edit(draft.id, settings);
      else await tasbihCounters.create({ ...settings, display: emptyDisplay });
      setDraft(null);
    } catch {
      reportError();
    } finally {
      savingDraft.current = false;
      setSaving(false);
    }
  };

  if (loadStatus !== 'ready') {
    return (
      <View style={styles.loading}>
        {loadStatus === 'loading' ? <ActivityIndicator color={theme.primary} /> : (
          <>
            <Text accessibilityRole="alert" style={styles.secondary}>{t('tasbih.loadError')}</Text>
            <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={load}>
              <Text style={styles.buttonLabel}>{t('common.retry')}</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  return (
    <>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 46 + bottom }]}>
        <Image source={require('../../assets/tasbih-landscape-mauve.jpg')} resizeMode="stretch"
          accessible={false} style={styles.wallpaper} />
        {isDial && (
          <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
            <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
              <Defs>
                <LinearGradient id="dialBackdrop" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0" stopColor="#1E102C" stopOpacity={0.55} />
                  <Stop offset="0.21" stopColor="#261235" />
                  <Stop offset="0.91" stopColor="#281438" />
                  <Stop offset="1" stopColor="#20102D" stopOpacity={0.55} />
                </LinearGradient>
              </Defs>
              <Rect width={100} height={100} fill="url(#dialBackdrop)" />
              <Path d="M0 94 Q50 106 100 94" fill="none" stroke="#B89249" strokeWidth={0.32} />
            </Svg>
          </View>
        )}
        <View style={styles.hero}>
          <View style={styles.masthead}>
            <View style={styles.headerActions}>
              <DrawerMenuButton color={theme.text} style={styles.headerButton} />
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} style={styles.headerButton}
                onPress={() => navigation.goBack()}>
                <Ionicons name={direction === 'rtl' ? 'arrow-forward' : 'arrow-back'} color={theme.text} size={22} />
              </Pressable>
            </View>
            <View pointerEvents="none" style={styles.titleBlock}>
              <Svg width={50} height={29} viewBox="0 0 54 31" accessible={false}>
                <Path d="M 4 28 V 19 Q 4 13 12 11 Q 21 8 27 2 Q 33 8 42 11 Q 50 13 50 19 V 28"
                  stroke="#AD8034" strokeWidth={1.5} fill="none" />
                <Path d="M 15 28 H 39 V 26 H 36 V 15 L 34 12 L 32 15 V 24 H 31 V 21 Q 31 17 27 14 Q 23 17 23 21 V 24 H 22 V 15 L 20 12 L 18 15 V 26 H 15 Z"
                  fill={theme.text} />
              </Svg>
              <Text accessibilityRole="header" style={styles.title}>{t('tasbih.title')}</Text>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(active?.favorite ? 'tasbih.removeFavorite' : 'tasbih.addFavorite')}
                accessibilityState={{ selected: !!active?.favorite, disabled: !active }}
                disabled={!active}
                style={[styles.headerButton, !active && styles.disabled]}
                onPress={() => active && run(tasbihCounters.toggleFavorite(active.id))}
              >
                <Ionicons name={active?.favorite ? 'star' : 'star-outline'} color={theme.text} size={21} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t('tasbih.counterMenu')}
                style={styles.headerButton} onPress={openCounterMenu}>
                <Ionicons name="ellipsis-vertical" color={theme.text} size={21} />
              </Pressable>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={active ? t('tasbih.activeCounter', { name: active.name }) : t('tasbih.counters')}
            onPress={() => setShowCounters(true)}
            style={styles.counterPicker}
          >
            <View style={[styles.counterMark, { backgroundColor: accent }]} />
            <View style={styles.counterPickerText}>
              <Text numberOfLines={2} style={styles.counterName}>{active?.name ?? t('tasbih.counters')}</Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={theme.textSecondary} />
          </Pressable>
          <View style={styles.displayChoices}>
            {TASBIH_VIEWS.map(mode => (
              <Pressable
                key={mode}
                accessibilityRole="radio"
                accessibilityState={{ checked: display === mode }}
                onPress={() => {
                  if (active) run(tasbihCounters.setDisplay(active.id, mode));
                  else setEmptyDisplay(mode);
                }}
                style={[styles.displayOption, display === mode && styles.selectedMode]}
              >
                <Ionicons name={modeIcons[mode]} size={21} color={display === mode ? '#FFFFFF' : theme.text} />
                <Text style={[styles.modeLabel, display === mode && styles.inverseLabel]}>{t(`tasbih.view_${mode}`)}</Text>
              </Pressable>
            ))}
          </View>
          {active && (
            <View style={styles.autoControls}>
              <View style={styles.autoButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(automatic ? 'tasbih.autoStop' : savedDelay === undefined ? 'tasbih.autoSetup' : 'tasbih.autoStart')}
                  style={({ pressed }) => [
                    styles.autoButton, styles.primaryButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => {
                    if (automatic) setAutomatic(null);
                    else if (savedDelay === undefined) openCalibration(active.id);
                    else setAutomatic({ id: active.id, delay: savedDelay });
                  }}
                >
                  <Ionicons name={automatic ? 'stop' : 'play'} size={20} color="#FFFFFF" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasbih.autoSetup')}
                  disabled={automatic !== null}
                  style={({ pressed }) => [styles.autoButton, automatic && styles.disabled, pressed && styles.pressed]}
                  onPress={() => openCalibration(active.id)}
                >
                  <Ionicons name="speedometer-outline" size={23} color={theme.text} />
                </Pressable>
              </View>
              {savedDelay !== undefined && (
                <View style={styles.delayPill}>
                  <Ionicons name="speedometer-outline" size={17} color={theme.text} />
                  <Text style={styles.delayLabel}>{t('tasbih.autoIntervalShort', { delay: format(savedDelay / 1000) })}</Text>
                </View>
              )}
            </View>
          )}
          <TasbihFace
            key={active?.id ?? 'new'}
            mode={display}
            count={active?.count ?? 0}
            progress={progress?.percent ?? 0}
            roundTarget={active?.repetitions}
            accent={accent}
            onCount={increment}
            actionLabel={!active ? t('tasbih.newCounter') : undefined}
          />

          {active && progress && (
            <View style={styles.progress}>
              <View
                accessibilityRole="progressbar"
                accessibilityLabel={t('tasbih.goal')}
                accessibilityValue={{ min: 0, max: progress.target, now: Math.min(active.count, progress.target) }}
                style={isDial ? styles.dialMetrics : styles.spread}
              >
                {isDial ? (
                  <>
                    <View style={styles.dialMetric}>
                      <Ionicons name="stats-chart-outline" size={19} color={theme.primary} />
                      <Text style={styles.metricLabel}>{t('tasbih.progressLabel')}</Text>
                      <Text style={styles.metricValue}>{progressPercent}</Text>
                    </View>
                    <View style={[styles.dialMetric, styles.metricDivider]}>
                      <Ionicons name="locate-outline" size={19} color={theme.primary} />
                      <Text style={styles.metricLabel}>{t('tasbih.roundLabel')}</Text>
                      <Text style={styles.metricValue}>{formatRatio(progress.inRound, active.repetitions ?? 0)}</Text>
                    </View>
                    <View style={[styles.dialMetric, styles.metricDivider]}>
                      <Ionicons name="flag-outline" size={19} color={theme.primary} />
                      <Text style={styles.metricLabel}>{t('tasbih.roundsLabel')}</Text>
                      <Text style={styles.metricValue}>{formatRatio(progress.completedRounds, active.rounds)}</Text>
                    </View>
                  </>
                ) : (
                  <>
                    <View style={styles.progressLabel}>
                      <Ionicons name="locate-outline" size={22} color={theme.primary} />
                      <Text style={styles.secondary}>
                        {t('tasbih.roundProgress', { count: format(progress.inRound), target: format(active.repetitions ?? 0) })}
                      </Text>
                    </View>
                    <Text style={styles.buttonLabel}>{progressPercent}</Text>
                  </>
                )}
              </View>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progress.percent}%`, backgroundColor: isDial ? theme.primary : accent }]} />
              </View>
              {!isDial && <View style={[styles.progressLabel, styles.progressFooter]}>
                <Ionicons name="flag-outline" size={20} color={theme.primary} />
                <Text style={styles.secondary}>
                  {t('tasbih.completedRounds', { count: format(progress.completedRounds), target: format(active.rounds) })}
                </Text>
              </View>}
            </View>
          )}

          {active && <View style={styles.counterActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbih.decrement')}
              disabled={active.count === 0}
              onPress={() => run(tasbihCounters.changeCount(active.id, -1))}
              style={[styles.dialAction, active.count === 0 && styles.disabled]}
            >
              <Ionicons name="remove" size={22} color={theme.text} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbih.addOne')}
              onPress={increment}
              style={[styles.dialAction, styles.addAction, styles.primaryButton]}
            >
              <Ionicons name="add" size={28} color="#FFFFFF" />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbih.reset')}
              disabled={active.count === 0}
              style={[styles.dialAction, active.count === 0 && styles.disabled]}
              onPress={() => confirm(t('tasbih.reset'), t('tasbih.confirmReset', { name: active.name }),
                t('tasbih.reset'), () => {
                  setAutomatic(null);
                  return tasbihCounters.reset(active.id);
                })}
            >
              <Ionicons name="refresh-outline" size={18} color={theme.text} />
            </Pressable>
            {canFloat && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tasbih.float')}
                disabled={openingFloat}
                style={styles.dialAction}
                onPress={() => void openFloat(active.id)}
              >
                <Ionicons name="albums-outline" size={20} color={theme.text} />
              </Pressable>
            )}
          </View>}
        </View>
        {active?.reminderTime && Platform.OS !== 'web' && (
          <View style={styles.panel}>
            <Text style={styles.secondary}>{t('tasbih.reminderAt', { time: active.reminderTime })}</Text>
          </View>
        )}
      </ScrollView>

      {active && calibratingId === active.id && (
        <LocalizedModal transparent animationType="fade" onRequestClose={closeCalibration}>
          <ScrollView style={styles.overlay} contentContainerStyle={styles.editorContent}>
            <View accessibilityViewIsModal style={[styles.panel, styles.calibrationPanel]}>
              <Text accessibilityRole="header" style={[styles.listTitle, styles.centerText]}>
                {t('tasbih.autoSetup')}
              </Text>
              <Text style={[styles.secondary, styles.centerText]}>{t('tasbih.autoInstructions')}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tasbih.autoTap', { count: format(tapCount), target: format(AUTO_TAP_COUNT) })}
                disabled={delay !== null}
                onPress={recordTap}
                style={({ pressed }) => [
                  styles.tapPad, { borderColor: accent + 'B3', backgroundColor: accent + '12' },
                  pressed && { backgroundColor: accent + '30' },
                ]}
              >
                <Text style={styles.tapNumber}>{format(tapCount)}</Text>
                <View style={styles.tapDots} importantForAccessibility="no-hide-descendants">
                  {Array.from({ length: AUTO_TAP_COUNT }, (_, index) => (
                    <View key={index} style={[styles.tapDot, { backgroundColor: accent + (index < tapCount ? 'FF' : '40') }]} />
                  ))}
                </View>
              </Pressable>
              {delay !== null && (
                <Text accessibilityLiveRegion="polite" style={[styles.secondary, styles.centerText]}>
                  {t('tasbih.autoDelay', { delay: format(delay / 1000) })}
                </Text>
              )}
              <View style={styles.calibrationActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasbih.autoRetry')}
                  disabled={tapCount === 0 || savingCalibration}
                  style={[styles.autoButton, (tapCount === 0 || savingCalibration) && styles.disabled]}
                  onPress={clearCalibration}
                >
                  <Ionicons name="refresh-outline" size={22} color={theme.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('common.cancel')}
                  disabled={savingCalibration}
                  style={[styles.autoButton, savingCalibration && styles.disabled]}
                  onPress={closeCalibration}
                >
                  <Ionicons name="close" size={22} color={theme.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasbih.autoStart')}
                  disabled={delay === null || savingCalibration}
                  style={[
                    styles.autoButton, { backgroundColor: accent + '26', borderColor: accent + '75' },
                    (delay === null || savingCalibration) && styles.disabled,
                  ]}
                  onPress={() => {
                    if (delay === null) return;
                    void saveCalibration(active.id, delay);
                  }}
                >
                  <Ionicons name="play" size={18} color={theme.text} />
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </LocalizedModal>
      )}

      {showCounters && (
        <LocalizedModal transparent animationType="slide" onRequestClose={() => setShowCounters(false)}>
          <View style={styles.sheetBackdrop}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => setShowCounters(false)} />
            <View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: Math.max(20, bottom) }]}>
              <View style={styles.spread}>
                <Text accessibilityRole="header" style={styles.listTitle}>{t('tasbih.counters')}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t('tasbih.closeCounters')}
                  onPress={() => setShowCounters(false)} style={styles.iconButton}>
                  <Ionicons name="close" size={22} color={theme.text} />
                </Pressable>
              </View>
              <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.counterList}>
                {counters.length === 0 && <Text style={styles.secondary}>{t('tasbih.empty')}</Text>}
                {orderedCounters.map(counter => {
                  const savedProgress = tasbihProgress(counter);
                  return (
                    <View key={counter.id} style={[styles.row, counter.id === activeId && styles.selectedRow]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: counter.id === activeId }}
                        onPress={() => run(tasbihCounters.select(counter.id).then(() => setShowCounters(false)))}
                        style={styles.rowName}
                      >
                        <View style={styles.savedHeader}>
                          {counter.favorite && <Ionicons name="star" size={15} color={theme.primary} />}
                          <Text numberOfLines={2} style={[styles.buttonLabel, styles.savedName]}>{counter.name}</Text>
                          <Text numberOfLines={1} style={styles.savedCount}>{format(counter.count)}</Text>
                        </View>
                        <View style={styles.savedDetails}>
                          {savedProgress && (
                            <Text style={styles.secondary}>{t('tasbih.completedRounds', {
                              count: format(savedProgress.completedRounds), target: format(counter.rounds),
                            })}</Text>
                          )}
                        </View>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('tasbih.editNamed', { name: counter.name })}
                        style={styles.iconButton}
                        onPress={() => openEditor({
                          id: counter.id,
                          name: counter.name,
                          repetitions: counter.repetitions?.toString() ?? '',
                          rounds: String(counter.rounds),
                          vibrate: counter.vibrate ?? false,
                          accent: counter.accent ?? 'default',
                        })}
                      >
                        <Ionicons name="create-outline" size={20} color={theme.textSecondary} />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('tasbih.deleteNamed', { name: counter.name })}
                        style={styles.iconButton}
                        onPress={() => confirm(t('common.delete'), t('tasbih.confirmDelete', { name: counter.name }),
                          t('common.delete'), async () => {
                            await tasbihCounters.remove(counter.id);
                            if (counter.reminderTime) await refreshReminders();
                          })}
                      >
                        <Ionicons name="trash-outline" size={20} color={theme.danger} />
                      </Pressable>
                    </View>
                  );
                })}
              </ScrollView>
              <Pressable accessibilityRole="button" onPress={() => openEditor(newDraft)} style={styles.secondaryButton}>
                <Ionicons name="add" size={20} color={theme.text} />
                <Text style={styles.buttonLabel}>{t('tasbih.newCounter')}</Text>
              </Pressable>
            </View>
          </View>
        </LocalizedModal>
      )}

      {draft && (
        <LocalizedModal transparent animationType="fade" onRequestClose={() => !saving && setDraft(null)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.editorContent}>
              <View accessibilityViewIsModal style={styles.panel}>
                <Text accessibilityRole="header" style={styles.listTitle}>{t(draft.id ? 'tasbih.editCounter' : 'tasbih.newCounter')}</Text>
                <TextInput
                  accessibilityLabel={t('tasbih.name')}
                  placeholder={t('tasbih.name')}
                  placeholderTextColor={theme.textSecondary}
                  value={draft.name}
                  maxLength={80}
                  autoFocus
                  style={[styles.input, { textAlign: direction === 'rtl' ? 'right' : 'left' }]}
                  onChangeText={name => setDraft({ ...draft, name })}
                />
                <TextInput
                  accessibilityLabel={t('tasbih.repetitions')}
                  placeholder={t('tasbih.repetitions')}
                  placeholderTextColor={theme.textSecondary}
                  value={draft.repetitions}
                  keyboardType="number-pad"
                  style={styles.input}
                  onChangeText={repetitions => setDraft({ ...draft, repetitions })}
                />
                {draft.repetitions.trim() !== '' && (
                  <View style={styles.spread}>
                    <Text style={styles.secondary}>{t('tasbih.rounds')}</Text>
                    <TextInput
                      accessibilityLabel={t('tasbih.rounds')}
                      value={draft.rounds}
                      keyboardType="number-pad"
                      style={[styles.input, styles.roundsInput]}
                      onChangeText={rounds => setDraft({ ...draft, rounds })}
                    />
                  </View>
                )}
                {draft.repetitions.trim() !== '' && Platform.OS !== 'web' && (
                  <View style={styles.spread}>
                    <Text style={styles.secondary}>{t('tasbih.vibrate')}</Text>
                    <Switch
                      accessibilityLabel={t('tasbih.vibrate')}
                      value={draft.vibrate}
                      onValueChange={vibrate => setDraft({ ...draft, vibrate })}
                    />
                  </View>
                )}
                <Text style={styles.secondary}>{t('tasbih.accent')}</Text>
                <View style={styles.timerActions}>
                  {TASBIH_ACCENTS.map(color => (
                    <Pressable
                      key={color}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: draft.accent === color }}
                      accessibilityLabel={t('tasbih.accent_' + color)}
                      onPress={() => setDraft({ ...draft, accent: color })}
                      style={styles.iconButton}
                    >
                      <View style={[
                        styles.swatch,
                        { backgroundColor: accents[color], borderColor: draft.accent === color ? theme.text : accents[color] },
                      ]} />
                    </Pressable>
                  ))}
                </View>
                {validationError && <Text accessibilityRole="alert" style={styles.error}>{t(validationError)}</Text>}
                <View style={styles.spread}>
                  <Pressable accessibilityRole="button" disabled={saving} style={styles.secondaryButton} onPress={() => setDraft(null)}>
                    <Text style={styles.buttonLabel}>{t('common.cancel')}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={saving} style={styles.secondaryButton} onPress={() => void save()}>
                    <Text style={styles.buttonLabel}>{t('common.save')}</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </LocalizedModal>
      )}
    </>
  );
}

const raisedSurface = {
  shadowColor: '#563369', shadowOpacity: 0.17, shadowRadius: 11,
  shadowOffset: { width: 0, height: 5 }, elevation: 4,
};

const makeStyles = (theme: Theme, isDial: boolean) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { flexGrow: 1, width: '100%', maxWidth: 540, alignSelf: 'center', padding: 14, gap: 14 },
  wallpaper: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  masthead: {
    minHeight: 84, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  titleBlock: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 2 },
  title: { color: theme.text, fontSize: 29, fontWeight: '900' },
  headerActions: { flexDirection: 'row', gap: 6 },
  headerButton: {
    ...raisedSurface, width: 42, height: 42, borderRadius: 21,
    alignItems: 'center', justifyContent: 'center', backgroundColor: theme.cardBackground,
  },
  loading: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.background },
  hero: { gap: 14 },
  panel: { backgroundColor: theme.cardBackground, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12 },
  counterPicker: {
    ...raisedSurface, minHeight: 49, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.cardBackground, paddingHorizontal: 17, borderRadius: 28,
    borderWidth: 1, borderColor: theme.border,
  },
  counterMark: { width: 8, height: 8, borderRadius: 4 },
  counterPickerText: { flex: 1, minWidth: 0, paddingVertical: 6 },
  counterName: { color: theme.text, fontSize: 21, fontWeight: '700' },
  displayChoices: {
    ...raisedSurface, flexDirection: 'row', gap: 3, backgroundColor: theme.cardBackground,
    padding: 4, borderRadius: 28, borderWidth: 1, borderColor: theme.border,
  },
  displayOption: { flex: 1, minHeight: 52, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2, gap: 2 },
  selectedMode: { backgroundColor: '#6630A9', borderColor: '#D4AB56', borderWidth: isDial ? 1.5 : 0, borderBottomWidth: 2 },
  modeLabel: { fontSize: 13, color: theme.text, fontWeight: '600', textAlign: 'center' },
  inverseLabel: { color: '#FFFFFF' },
  progress: {
    ...raisedSurface, marginTop: 3, gap: 8, padding: 14, borderRadius: 22,
    backgroundColor: theme.cardBackground, borderColor: theme.border, borderWidth: 1,
  },
  progressLabel: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, gap: 7 },
  progressTrack: { height: 9, borderRadius: 6, backgroundColor: isDial ? '#624B74' : '#E4D7EF', overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 6 },
  progressFooter: { borderTopWidth: 1, borderColor: theme.border, paddingTop: 8 },
  dialMetrics: { width: '100%', flexDirection: 'row', alignItems: 'stretch' },
  dialMetric: { width: '33.333333%', minWidth: 0, alignItems: 'center', gap: 3, paddingHorizontal: 4 },
  metricDivider: { borderStartWidth: 1, borderColor: theme.border },
  metricLabel: { color: theme.textSecondary, fontSize: 11, textAlign: 'center' },
  metricValue: { marginTop: 'auto', color: theme.primary, fontSize: 14, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  counterActions: {
    ...raisedSurface, flexDirection: 'row', justifyContent: 'center', gap: 8,
    padding: 8, borderRadius: 26, borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBackground,
  },
  dialAction: {
    flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 21,
    backgroundColor: isDial ? '#2E1940' : '#F4EDF8',
  },
  addAction: { flex: 1.22 },
  primaryButton: { backgroundColor: '#7436C4', borderColor: '#DBBA68', borderBottomWidth: 2 },
  autoControls: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  },
  autoButtons: { flexDirection: 'row', gap: 8 },
  autoButton: {
    ...raisedSurface,
    width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: theme.cardBackground, borderColor: theme.border, borderWidth: 1,
  },
  pressed: { opacity: 0.73 },
  delayPill: {
    ...raisedSurface, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22,
    paddingHorizontal: 11, paddingVertical: 8, backgroundColor: theme.cardBackground,
  },
  delayLabel: { color: theme.text, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '600' },
  calibrationPanel: { width: '100%', maxWidth: 400, alignSelf: 'center', padding: 20, gap: 16, borderRadius: 24 },
  calibrationActions: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 14 },
  centerText: { textAlign: 'center' },
  tapPad: {
    width: 148, height: 148, borderRadius: 74, borderWidth: 2,
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  tapNumber: { color: theme.text, fontSize: 44, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tapDots: { flexDirection: 'row', gap: 6 },
  tapDot: { width: 7, height: 7, borderRadius: 4 },
  spread: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  listTitle: { color: theme.text, fontSize: 18, fontWeight: '700' },
  secondary: { color: theme.textSecondary, fontSize: 14 },
  secondaryButton: {
    minHeight: 44, minWidth: 44, paddingHorizontal: 12, borderRadius: 10,
    backgroundColor: theme.cardBackground, borderColor: theme.border, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  buttonLabel: { color: theme.text, fontSize: 15, fontWeight: '600' },
  disabled: { opacity: 0.45 },
  row: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, borderRadius: 12,
    borderWidth: 1, borderColor: theme.border, backgroundColor: theme.cardBackground,
  },
  selectedRow: { borderColor: theme.primary },
  rowName: { flex: 1, minHeight: 56, justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 6, gap: 3 },
  savedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  savedName: { flex: 1, minWidth: 0 },
  savedCount: { color: theme.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'], maxWidth: '50%' },
  savedDetails: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 3 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  timerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  swatch: { width: 26, height: 26, borderWidth: 2, borderRadius: 13 },
  overlay: { flex: 1, backgroundColor: '#0006' },
  sheetBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  sheet: {
    maxHeight: '78%', width: '100%', maxWidth: 540, alignSelf: 'center',
    borderTopStartRadius: 24, borderTopEndRadius: 24,
    backgroundColor: theme.cardBackground, padding: 16, gap: 12,
  },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  counterList: { gap: 8 },
  editorContent: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  input: {
    minHeight: 48, paddingHorizontal: 12, color: theme.text, backgroundColor: theme.background,
    borderColor: theme.border, borderWidth: 1, borderRadius: 10, fontSize: 16,
  },
  roundsInput: { minWidth: 100 },
  error: { color: theme.danger },
});

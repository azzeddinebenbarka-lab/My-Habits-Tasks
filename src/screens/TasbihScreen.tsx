import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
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
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { LocalizedModal } from '../components/LocalizedModal';
import { TasbihFace } from '../components/TasbihFace';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import type { RootStackParamList } from '../navigation/types';
import { getHabitReminderPlan, notificationService } from '../services/notificationService';
import { canFloatTasbih, floatTasbih } from '../services/floatingTasbih';
import { syncTasbihReminders } from '../services/tasbihReminders';
import {
  normalizeTasbihDigits, parseTasbihNumber, TASBIH_ACCENTS, TASBIH_VIEWS, tasbihCounters, tasbihElapsed, tasbihProgress,
  type TasbihAccent, type TasbihView,
} from '../services/tasbihCounters';
import type { Theme } from '../theme/themes';

interface Draft {
  id?: string;
  name: string;
  repetitions: string;
  rounds: string;
  reminderTime: string;
  vibrate: boolean;
  accent: TasbihAccent;
}

const newDraft: Draft = {
  name: '', repetitions: '', rounds: '1', reminderTime: '', vibrate: false, accent: 'default',
};
const formatDuration = (seconds: number) => [
  Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60,
].map(part => String(part).padStart(2, '0')).join(':');
const AUTO_TAP_COUNT = 3;

export default function TasbihScreen({ route }: NativeStackScreenProps<RootStackParamList, 'Tasbih'>) {
  const { t, direction } = useTranslation();
  const focused = useIsFocused();
  const { bottom } = useSafeAreaInsets();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { activeId, counters } = useSyncExternalStore(tasbihCounters.subscribe, tasbihCounters.getSnapshot);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [showCounters, setShowCounters] = useState(false);
  const [emptyDisplay, setEmptyDisplay] = useState<TasbihView>('dial');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [canFloat, setCanFloat] = useState(false);
  const [openingFloat, setOpeningFloat] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [calibrating, setCalibrating] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [delay, setDelay] = useState<number | null>(null);
  const [automatic, setAutomatic] = useState<{ id: string; delay: number } | null>(null);
  const tapTimes = useRef<number[]>([]);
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
  const runningSince = active?.runningSince;
  const showLiveTime = runningSince !== undefined
    || (showCounters && counters.some(counter => counter.runningSince !== undefined));
  useEffect(() => {
    if (!showLiveTime) return;
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [showLiveTime]);
  const progress = active ? tasbihProgress(active) : null;
  const display = active ? active.display ?? 'dial' : emptyDisplay;
  const elapsed = active ? Math.floor(tasbihElapsed(active, now) / 1000) : 0;
  const elapsedLabel = formatDuration(elapsed);
  const format = (value: number) => value.toLocaleString(t('common.locale'));
  const accents = { default: theme.primary, emerald: theme.green, violet: theme.purple, amber: theme.orange };
  const accent = accents[active?.accent ?? 'default'] ?? accents.default;

  const reportError = React.useCallback(() => Alert.alert(t('common.error'), t('tasbih.saveError')), [t]);
  const run = (operation: Promise<unknown>) => { void operation.catch(reportError); };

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
      if (stopped || tasbihCounters.getSnapshot().activeId !== automatic.id) {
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
    if (openingFloat) return;
    setOpeningFloat(true);
    try {
      if (await floatTasbih(id)) return;
    } catch {
      // The system may decline PiP while the app is transitioning.
    } finally {
      setOpeningFloat(false);
    }
    Alert.alert(t('tasbih.float'), t('tasbih.floatUnavailable'));
  };

  const refreshReminders = async (needsPermission = false) => {
    try {
      if (needsPermission && (!notificationService.areRemindersEnabled()
        || !(await notificationService.requestPermissions()))) {
        Alert.alert(t('common.info'), t('tasbih.reminderPermission'));
        return;
      }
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
    const reminder = normalizeTasbihDigits(draft.reminderTime);
    const plan = reminder ? getHabitReminderPlan(reminder) : null;
    if (reminder && !plan) {
      setValidationError('tasbih.invalidTime');
      return;
    }

    savingDraft.current = true;
    setSaving(true);
    try {
      const reminderTime = plan?.time;
      const previous = counters.find(counter => counter.id === draft.id);
      const settings = { name, repetitions, rounds, reminderTime, vibrate: draft.vibrate, accent: draft.accent };
      if (draft.id) await tasbihCounters.edit(draft.id, settings);
      else await tasbihCounters.create({ ...settings, display: emptyDisplay });
      setDraft(null);
      if (reminderTime || previous?.reminderTime) {
        await refreshReminders(reminderTime !== undefined && reminderTime !== previous?.reminderTime);
      }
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
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasbih.counters')}
            onPress={() => setShowCounters(true)}
            style={styles.counterPicker}
          >
            <View style={[styles.counterMark, { backgroundColor: accent }]} />
            <View style={styles.counterPickerText}>
              <Text style={active ? styles.secondary : styles.counterName}>{t('tasbih.counters')}</Text>
              {active && <Text numberOfLines={1} style={styles.counterName}>{active.name}</Text>}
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
                style={[styles.displayOption, display === mode && { backgroundColor: accent + '22' }]}
              >
                <Text style={display === mode ? styles.buttonLabel : styles.secondary}>{t(`tasbih.view_${mode}`)}</Text>
              </Pressable>
            ))}
          </View>
          <TasbihFace
            key={active?.id ?? 'new'}
            mode={display}
            count={active?.count ?? 0}
            progress={progress?.percent ?? 0}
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
                style={styles.spread}
              >
                <Text style={styles.secondary}>
                  {t('tasbih.roundProgress', { count: format(progress.inRound), target: format(active.repetitions ?? 0) })}
                </Text>
                <Text style={styles.buttonLabel}>{t('tasbih.percent', { count: format(progress.percent) })}</Text>
              </View>
              <Text style={styles.secondary}>
                {t('tasbih.completedRounds', { count: format(progress.completedRounds), target: format(active.rounds) })}
              </Text>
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
              style={[styles.dialAction, styles.addAction, { backgroundColor: accent + '26', borderColor: accent + '88' }]}
            >
              <Ionicons name="add" size={24} color={theme.text} />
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
          {active && (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => {
                if (automatic) {
                  setAutomatic(null);
                  return;
                }
                clearCalibration();
                setCalibrating(true);
              }}
            >
              <Ionicons name={automatic ? 'stop-circle-outline' : 'repeat-outline'} size={20} color={theme.text} />
              <Text style={styles.buttonLabel}>{t(automatic ? 'tasbih.autoStop' : 'tasbih.autoSetup')}</Text>
            </Pressable>
          )}
        </View>
        {active && (
          <View style={styles.panel}>
            <View style={styles.timer}>
              <View>
                <Text style={styles.secondary}>{t('tasbih.timer')}</Text>
                <Text style={styles.timerValue}>{elapsedLabel}</Text>
              </View>
              <View style={styles.timerActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(runningSince === undefined ? 'tasbih.startTimer' : 'tasbih.pauseTimer')}
                  style={styles.iconButton}
                  onPress={() => run(tasbihCounters.toggleTimer(active.id))}
                >
                  <Ionicons name={runningSince === undefined ? 'play-outline' : 'pause-outline'} size={24} color={theme.text} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasbih.resetTimer')}
                  disabled={elapsed === 0 && runningSince === undefined}
                  style={[styles.iconButton, elapsed === 0 && runningSince === undefined && styles.disabled]}
                  onPress={() => run(tasbihCounters.resetTimer(active.id))}
                >
                  <Ionicons name="refresh-outline" size={20} color={theme.textSecondary} />
                </Pressable>
              </View>
            </View>
            {active.reminderTime && Platform.OS !== 'web' && (
              <Text style={styles.secondary}>{t('tasbih.reminderAt', { time: active.reminderTime })}</Text>
            )}
          </View>
        )}

      </ScrollView>

      {calibrating && active && (
        <LocalizedModal transparent animationType="fade" onRequestClose={() => setCalibrating(false)}>
          <ScrollView style={styles.overlay} contentContainerStyle={styles.editorContent}>
            <View accessibilityViewIsModal style={styles.panel}>
              <Text accessibilityRole="header" style={styles.listTitle}>{t('tasbih.autoSetup')}</Text>
              <Text style={styles.secondary}>{t('tasbih.autoInstructions')}</Text>
              {delay === null ? (
                <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={recordTap}>
                  <Text style={styles.buttonLabel}>
                    {t('tasbih.autoTap', { count: format(tapCount), target: format(AUTO_TAP_COUNT) })}
                  </Text>
                </Pressable>
              ) : (
                <View style={styles.spread}>
                  <Text accessibilityLiveRegion="polite" style={styles.secondary}>
                    {t('tasbih.autoDelay', { delay: format(delay / 1000) })}
                  </Text>
                  <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={clearCalibration}>
                    <Text style={styles.buttonLabel}>{t('common.retry')}</Text>
                  </Pressable>
                </View>
              )}
              <View style={styles.spread}>
                <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => setCalibrating(false)}>
                  <Text style={styles.buttonLabel}>{t('common.cancel')}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={delay === null}
                  style={[styles.secondaryButton, delay === null && styles.disabled]}
                  onPress={() => {
                    if (delay === null) return;
                    setAutomatic({ id: active.id, delay });
                    setCalibrating(false);
                  }}
                >
                  <Text style={styles.buttonLabel}>{t('tasbih.autoStart')}</Text>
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
                <Pressable accessibilityRole="button" accessibilityLabel={t('goalHistory.close')}
                  onPress={() => setShowCounters(false)} style={styles.iconButton}>
                  <Ionicons name="close" size={22} color={theme.text} />
                </Pressable>
              </View>
              <ScrollView style={styles.sheetScroll} contentContainerStyle={styles.counterList}>
                {counters.length === 0 && <Text style={styles.secondary}>{t('tasbih.empty')}</Text>}
                {counters.map(counter => {
                  const savedProgress = tasbihProgress(counter);
                  const savedElapsed = Math.floor(tasbihElapsed(counter, now) / 1000);
                  return (
                    <View key={counter.id} style={[styles.row, counter.id === activeId && styles.selectedRow]}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected: counter.id === activeId }}
                        onPress={() => run(tasbihCounters.select(counter.id).then(() => setShowCounters(false)))}
                        style={styles.rowName}
                      >
                        <View style={styles.savedHeader}>
                          <Text numberOfLines={2} style={[styles.buttonLabel, styles.savedName]}>{counter.name}</Text>
                          <Text numberOfLines={1} style={styles.savedCount}>{format(counter.count)}</Text>
                        </View>
                        <View style={styles.savedDetails}>
                          {savedProgress && (
                            <Text style={styles.secondary}>{t('tasbih.completedRounds', {
                              count: format(savedProgress.completedRounds), target: format(counter.rounds),
                            })}</Text>
                          )}
                          {savedElapsed > 0 && <Text style={styles.savedTime}>{formatDuration(savedElapsed)}</Text>}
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
                          reminderTime: counter.reminderTime ?? '',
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
                {Platform.OS !== 'web' && (
                  <TextInput
                    accessibilityLabel={t('tasbih.reminderTime')}
                    placeholder={t('tasbih.reminderTime')}
                    placeholderTextColor={theme.textSecondary}
                    value={draft.reminderTime}
                    maxLength={5}
                    style={styles.input}
                    onChangeText={reminderTime => setDraft({ ...draft, reminderTime })}
                  />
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

const makeStyles = (theme: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.background },
  content: { width: '100%', maxWidth: 540, alignSelf: 'center', padding: 16, gap: 12, paddingBottom: 36 },
  loading: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.background },
  hero: { backgroundColor: theme.cardBackground, borderRadius: 28, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 16 },
  panel: { backgroundColor: theme.cardBackground, borderRadius: 18, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 12 },
  counterPicker: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: theme.background, paddingHorizontal: 14, borderRadius: 12,
  },
  counterMark: { width: 8, height: 8, borderRadius: 4 },
  counterPickerText: { flex: 1, minWidth: 0, paddingVertical: 6 },
  counterName: { color: theme.text, fontSize: 18, fontWeight: '700' },
  displayChoices: { flexDirection: 'row', gap: 4, backgroundColor: theme.background, padding: 3, borderRadius: 12 },
  displayOption: { flex: 1, minHeight: 44, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  progress: { gap: 6, paddingHorizontal: 4 },
  counterActions: { flexDirection: 'row', justifyContent: 'center', gap: 10, flexWrap: 'wrap' },
  dialAction: {
    width: 52, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14,
    backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border,
  },
  addAction: { width: 76 },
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
  savedTime: { color: theme.textSecondary, fontSize: 14, fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  timer: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    flexWrap: 'wrap', gap: 6,
  },
  timerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  timerValue: { color: theme.text, fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'], writingDirection: 'ltr' },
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

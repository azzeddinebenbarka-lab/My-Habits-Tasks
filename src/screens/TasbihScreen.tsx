import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocalizedModal } from '../components/LocalizedModal';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import { parseTasbihNumber, tasbihCounters, tasbihProgress } from '../services/tasbihCounters';
import type { Theme } from '../theme/themes';

interface Draft {
  id?: string;
  name: string;
  repetitions: string;
  rounds: string;
}

const newDraft: Draft = { name: '', repetitions: '', rounds: '1' };

export default function TasbihScreen() {
  const { t, direction } = useTranslation();
  const { theme } = useTheme();
  const styles = makeStyles(theme);
  const { activeId, counters } = useSyncExternalStore(tasbihCounters.subscribe, tasbihCounters.getSnapshot);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingDraft = useRef(false);

  const load = () => {
    setLoadStatus('loading');
    void tasbihCounters.load().then(() => setLoadStatus('ready'), () => setLoadStatus('failed'));
  };
  useEffect(load, []);

  const active = counters.find(counter => counter.id === activeId);
  const progress = active ? tasbihProgress(active) : null;
  const format = (value: number) => value.toLocaleString(t('common.locale'));

  const reportError = () => Alert.alert(t('common.error'), t('tasbih.saveError'));
  const run = (operation: Promise<void>) => { void operation.catch(reportError); };

  const confirm = (title: string, message: string, label: string, action: () => Promise<void>) => {
    Alert.alert(title, message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: label, style: 'destructive', onPress: () => run(action()) },
    ]);
  };

  const openEditor = (value: Draft) => {
    setInvalid(false);
    setDraft(value);
  };

  const save = async () => {
    if (!draft || savingDraft.current) return;
    const name = draft.name.trim();
    const hasTarget = draft.repetitions.trim() !== '';
    const repetitions = parseTasbihNumber(draft.repetitions);
    const rounds = hasTarget ? parseTasbihNumber(draft.rounds) : 1;
    if (!name || (hasTarget && repetitions === null) || rounds === null) {
      setInvalid(true);
      return;
    }

    savingDraft.current = true;
    setSaving(true);
    try {
      const settings = { name, repetitions, rounds };
      if (draft.id) await tasbihCounters.edit(draft.id, settings);
      else await tasbihCounters.create(settings);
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
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        {active && (
          <View style={styles.panel}>
            <Text accessibilityRole="header" style={styles.counterName}>{active.name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbih.increment', { count: format(active.count) })}
              onPress={() => run(tasbihCounters.changeCount(active.id, 1))}
              style={({ pressed }) => [styles.counter, pressed && styles.pressed]}
            >
              <Text style={styles.count} adjustsFontSizeToFit numberOfLines={1}>{format(active.count)}</Text>
              <Ionicons name="add" size={26} color={theme.text} />
            </Pressable>

            {progress && (
              <View style={styles.progress}>
                <View style={styles.spread}>
                  <Text style={styles.secondary}>
                    {t('tasbih.roundProgress', { count: format(progress.inRound), target: format(active.repetitions ?? 0) })}
                  </Text>
                  <Text style={styles.secondary}>{t('tasbih.percent', { count: format(progress.percent) })}</Text>
                </View>
                <View
                  accessibilityRole="progressbar"
                  accessibilityLabel={t('tasbih.goal')}
                  accessibilityValue={{ min: 0, max: progress.target, now: Math.min(active.count, progress.target) }}
                  style={styles.track}
                >
                  <View style={[styles.fill, { width: `${progress.percent}%` }]} />
                </View>
                <Text style={styles.secondary}>
                  {t('tasbih.completedRounds', { count: format(progress.completedRounds), target: format(active.rounds) })}
                </Text>
              </View>
            )}

            <View style={styles.spread}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('tasbih.decrement')}
                disabled={active.count === 0}
                onPress={() => run(tasbihCounters.changeCount(active.id, -1))}
                style={[styles.secondaryButton, active.count === 0 && styles.disabled]}
              >
                <Ionicons name="remove" size={22} color={theme.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={active.count === 0}
                style={[styles.secondaryButton, active.count === 0 && styles.disabled]}
                onPress={() => confirm(t('tasbih.reset'), t('tasbih.confirmReset', { name: active.name }),
                  t('tasbih.reset'), () => tasbihCounters.reset(active.id))}
              >
                <Ionicons name="refresh-outline" size={18} color={theme.text} />
                <Text style={styles.buttonLabel}>{t('tasbih.reset')}</Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.spread}>
          <Text accessibilityRole="header" style={styles.listTitle}>{t('tasbih.counters')}</Text>
          <Pressable accessibilityRole="button" onPress={() => openEditor(newDraft)} style={styles.secondaryButton}>
            <Ionicons name="add" size={20} color={theme.text} />
            <Text style={styles.buttonLabel}>{t('tasbih.newCounter')}</Text>
          </Pressable>
        </View>

        {counters.length === 0 && <Text style={styles.secondary}>{t('tasbih.empty')}</Text>}
        {counters.map(counter => (
          <View key={counter.id} style={[styles.row, counter.id === activeId && styles.selectedRow]}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: counter.id === activeId }}
              onPress={() => run(tasbihCounters.select(counter.id))}
              style={styles.rowName}
            >
              <Text numberOfLines={2} style={styles.buttonLabel}>{counter.name}</Text>
              <Text style={styles.secondary}>{format(counter.count)}</Text>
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
              })}
            >
              <Ionicons name="create-outline" size={20} color={theme.textSecondary} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tasbih.deleteNamed', { name: counter.name })}
              style={styles.iconButton}
              onPress={() => confirm(t('common.delete'), t('tasbih.confirmDelete', { name: counter.name }),
                t('common.delete'), () => tasbihCounters.remove(counter.id))}
            >
              <Ionicons name="trash-outline" size={20} color={theme.danger} />
            </Pressable>
          </View>
        ))}
      </ScrollView>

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
                {invalid && <Text accessibilityRole="alert" style={styles.error}>{t('tasbih.invalid')}</Text>}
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
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  loading: { flex: 1, padding: 20, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: theme.background },
  panel: { backgroundColor: theme.cardBackground, borderRadius: 20, borderWidth: 1, borderColor: theme.border, padding: 16, gap: 14 },
  counterName: { color: theme.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  counter: {
    width: '100%', maxWidth: 300, minHeight: 152, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center', gap: 2, padding: 14,
    backgroundColor: theme.primary + '22', borderRadius: 24,
  },
  pressed: { backgroundColor: theme.primary + '45' },
  count: { color: theme.text, fontVariant: ['tabular-nums'], fontSize: 64, fontWeight: '700' },
  progress: { gap: 8 },
  track: { height: 6, borderRadius: 3, backgroundColor: theme.border, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: theme.primary, borderRadius: 3 },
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
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: '#0006' },
  editorContent: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  input: {
    minHeight: 48, paddingHorizontal: 12, color: theme.text, backgroundColor: theme.background,
    borderColor: theme.border, borderWidth: 1, borderRadius: 10, fontSize: 16,
  },
  roundsInput: { minWidth: 100 },
  error: { color: theme.danger },
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateId } from '../utils/helpers';

const STORAGE_KEY = '@tasbih_counters';
export const MAX_TASBIH_TARGET = 9999;
export const TASBIH_ACCENTS = ['default', 'emerald', 'violet', 'amber', 'sky', 'mint', 'rose', 'coral', 'gold'] as const;
export type TasbihAccent = typeof TASBIH_ACCENTS[number];
export const TASBIH_VIEWS = ['dial', 'beads', 'classic'] as const;
export type TasbihView = typeof TASBIH_VIEWS[number];

export interface TasbihSettings {
  name: string;
  repetitions: number | null;
  rounds: number;
  vibrate?: boolean;
  reminderTime?: string;
  accent?: TasbihAccent;
  display?: TasbihView;
}

export interface TasbihCounter extends TasbihSettings {
  id: string;
  count: number;
  autoDelayMs?: number;
  favorite?: boolean;
  elapsedMs?: number;
  runningSince?: number;
}

interface TasbihState {
  activeId: string | null;
  counters: readonly TasbihCounter[];
}

const initialState: TasbihState = { activeId: null, counters: [] };

export const normalizeTasbihDigits = (text: string): string =>
  text.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));

export const parseTasbihNumber = (text: string): number | null => {
  const digits = normalizeTasbihDigits(text);
  if (!/^\d{1,4}$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= MAX_TASBIH_TARGET ? value : null;
};

export const tasbihElapsed = (counter: TasbihCounter, now: number): number =>
  (counter.elapsedMs ?? 0) + (counter.runningSince === undefined ? 0 : Math.max(0, now - counter.runningSince));

export const tasbihProgress = ({ count, repetitions, rounds }: TasbihCounter) => {
  if (repetitions === null) return null;
  const target = repetitions * rounds;
  const completedRounds = Math.floor(count / repetitions);
  return {
    target,
    completedRounds,
    inRound: count > 0 && count % repetitions === 0 ? repetitions : count % repetitions,
    percent: Math.min(100, Math.floor(count / target * 100)),
  };
};

class TasbihCounters {
  private state = initialState;
  private loaded = false;
  private queue = Promise.resolve();
  private listeners = new Set<() => void>();

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  load = () => this.update(state => state);

  private update(change: (state: TasbihState) => TasbihState): Promise<void> {
    const operation = this.queue.then(async () => {
      if (!this.loaded) {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        const stored: TasbihState = raw === null ? initialState : JSON.parse(raw);
        if (!stored || !Array.isArray(stored.counters)) throw new Error('Invalid counter storage');
        this.state = stored;
        this.loaded = true;
      }

      const next = change(this.state);
      if (next !== this.state) {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        this.state = next;
      }
      this.listeners.forEach(listener => listener());
    });
    this.queue = operation.catch(() => {});
    return operation;
  }

  create = (settings: TasbihSettings) => this.update(state => {
    const counter = { ...settings, id: generateId('tasbih_'), count: 0 };
    return { activeId: counter.id, counters: [counter, ...state.counters] };
  });

  select = (id: string) => this.update(state =>
    state.activeId === id || !state.counters.some(counter => counter.id === id)
      ? state
      : { ...state, activeId: id }
  );

  edit = (id: string, settings: TasbihSettings) => this.updateCounter(id, counter => ({ ...counter, ...settings }));

  setDisplay = (id: string, display: TasbihView) => this.updateCounter(id, counter =>
    counter.display === display ? counter : { ...counter, display }
  );

  setAutoDelay = (id: string, autoDelayMs: number) => this.updateCounter(id, counter =>
    counter.autoDelayMs === autoDelayMs ? counter : { ...counter, autoDelayMs }
  );

  toggleFavorite = (id: string) => this.updateCounter(id, counter => ({ ...counter, favorite: !counter.favorite }));

  changeCount = async (id: string, delta: 1 | -1): Promise<boolean> => {
    let vibrate = false;
    await this.updateCounter(id, counter => {
      const count = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, counter.count + delta));
      if (count === counter.count) return counter;
      vibrate = counter.vibrate === true && delta === 1 && counter.repetitions !== null
        && count % counter.repetitions === 0;
      return { ...counter, count };
    });
    return vibrate;
  };

  toggleTimer = (id: string) => this.updateCounter(id, counter => {
    const now = Date.now();
    return counter.runningSince === undefined
      ? { ...counter, runningSince: now }
      : { ...counter, elapsedMs: tasbihElapsed(counter, now), runningSince: undefined };
  });

  resetTimer = (id: string) => this.updateCounter(id, counter => ({ ...counter, elapsedMs: 0, runningSince: undefined }));

  reset = (id: string) => this.updateCounter(id, counter => ({ ...counter, count: 0 }));

  remove = (id: string) => this.update(state => {
    const counters = state.counters.filter(counter => counter.id !== id);
    return {
      counters,
      activeId: state.activeId === id ? counters[0]?.id ?? null : state.activeId,
    };
  });

  private updateCounter(id: string, change: (counter: TasbihCounter) => TasbihCounter) {
    return this.update(state => {
      const counter = state.counters.find(item => item.id === id);
      if (!counter) return state;
      const next = change(counter);
      if (next === counter) return state;
      return { ...state, counters: state.counters.map(item => item === counter ? next : item) };
    });
  }
}

export const tasbihCounters = new TasbihCounters();

import AsyncStorage from '@react-native-async-storage/async-storage';
import { generateId } from '../utils/helpers';

const STORAGE_KEY = '@tasbih_counters';
export const MAX_TASBIH_TARGET = 9999;

export interface TasbihSettings {
  name: string;
  repetitions: number | null;
  rounds: number;
}

interface TasbihCounter extends TasbihSettings {
  id: string;
  count: number;
}

interface TasbihState {
  activeId: string | null;
  counters: readonly TasbihCounter[];
}

const initialState: TasbihState = { activeId: null, counters: [] };

export const parseTasbihNumber = (text: string): number | null => {
  const digits = text.trim().replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15));
  if (!/^\d{1,4}$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= MAX_TASBIH_TARGET ? value : null;
};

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

  changeCount = (id: string, delta: 1 | -1) => this.updateCounter(id, counter => {
    const count = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, counter.count + delta));
    return count === counter.count ? counter : { ...counter, count };
  });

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

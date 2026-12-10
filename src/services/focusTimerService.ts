import AsyncStorage from '@react-native-async-storage/async-storage';

export const FOCUS_DURATIONS = { focus: 25 * 60, shortBreak: 5 * 60, longBreak: 15 * 60 };
export type FocusMode = keyof typeof FOCUS_DURATIONS;

interface FocusTimer {
  mode: FocusMode;
  duration: number;
  remaining: number;
  endsAt: number | null;
  sessions: number;
  focusedSeconds: number;
}

const STORAGE_KEY = '@focus_timer';
const initial: FocusTimer = {
  mode: 'focus', duration: FOCUS_DURATIONS.focus, remaining: FOCUS_DURATIONS.focus,
  endsAt: null, sessions: 0, focusedSeconds: 0,
};

export const focusSecondsRemaining = (timer: FocusTimer, now: number): number => (
  timer.endsAt === null ? timer.remaining : Math.min(timer.remaining, Math.max(0, Math.ceil((timer.endsAt - now) / 1000)))
);

const setMode = (timer: FocusTimer, mode: FocusMode, duration = FOCUS_DURATIONS[mode]): FocusTimer => ({
  ...timer, mode, duration, remaining: duration, endsAt: null,
});

const finishElapsed = (timer: FocusTimer, now: number): FocusTimer => {
  if (timer.endsAt === null || timer.endsAt > now) return timer;
  if (timer.mode !== 'focus') return setMode(timer, 'focus');
  const sessions = timer.sessions + 1;
  return setMode({
    ...timer, sessions, focusedSeconds: timer.focusedSeconds + timer.duration,
  }, sessions % 4 === 0 ? 'longBreak' : 'shortBreak');
};

const isTimer = (value: unknown): value is FocusTimer => {
  if (!value || typeof value !== 'object') return false;
  const timer = value as FocusTimer;
  return Object.prototype.hasOwnProperty.call(FOCUS_DURATIONS, timer.mode)
    && [timer.duration, timer.remaining, timer.sessions, timer.focusedSeconds].every(number =>
      Number.isSafeInteger(number) && number >= 0)
    && timer.duration > 0 && timer.duration <= 180 * 60 && timer.remaining <= timer.duration
    && (timer.endsAt === null || Number.isSafeInteger(timer.endsAt));
};

class FocusTimerService {
  private timer = initial;
  private queue = Promise.resolve();
  private listeners = new Set<() => void>();

  getSnapshot = (): FocusTimer => this.timer;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  async initialize(): Promise<void> {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return;
    }
    if (!isTimer(value)) return;
    const timer = finishElapsed(value, Date.now());
    if (timer !== value) await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    this.publish(timer);
  }

  private publish(timer: FocusTimer): void {
    this.timer = timer;
    for (const listener of this.listeners) listener();
  }

  private update(change: (timer: FocusTimer, now: number) => FocusTimer): Promise<void> {
    const operation = this.queue.then(async () => {
      const now = Date.now();
      const updated = change(finishElapsed(this.timer, now), now);
      if (updated === this.timer) return;
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      this.publish(updated);
    });
    this.queue = operation.catch(() => {});
    return operation;
  }

  refresh = (): Promise<void> => this.update(timer => timer);

  toggle = (): Promise<void> => this.update((timer, now) => (
    timer.endsAt === null
      ? { ...timer, endsAt: now + timer.remaining * 1000 }
      : { ...timer, remaining: focusSecondsRemaining(timer, now), endsAt: null }
  ));

  reset = (): Promise<void> => this.update(timer => setMode(timer, timer.mode));

  changeMode = (mode: FocusMode): Promise<void> => this.update(timer => setMode(timer, mode));

  changeDuration = (seconds: number): Promise<void> => this.update(timer => (
    timer.endsAt === null ? setMode(timer, timer.mode, seconds) : timer
  ));
}

export const focusTimerService = new FocusTimerService();

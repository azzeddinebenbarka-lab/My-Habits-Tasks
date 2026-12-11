import AsyncStorage from '@react-native-async-storage/async-storage';

export const FOCUS_DURATIONS = { focus: 25 * 60, shortBreak: 5 * 60, longBreak: 15 * 60 };
export type FocusMode = keyof typeof FOCUS_DURATIONS;
export type FocusTimeUnit = 'hours' | 'minutes' | 'seconds';

export const focusTimeUnits = {
  hours: { seconds: 3600, count: 100 },
  minutes: { seconds: 60, count: 60 },
  seconds: { seconds: 1, count: 60 },
} as const;
const MAX_DURATION = 100 * 3600 - 1;

export const wrapFocusValue = (value: number, count: number): number => ((value % count) + count) % count;

interface FocusTimer {
  mode: FocusMode;
  duration: number;
  remaining: number;
  endsAt: number | null;
  pausedMs?: number;
  focusDuration?: number;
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
  ...timer, mode, duration, remaining: duration, endsAt: null, pausedMs: undefined,
  focusDuration: mode === 'focus'
    ? duration
    : timer.focusDuration ?? (timer.mode === 'focus' ? timer.duration : FOCUS_DURATIONS.focus),
});

const finishElapsed = (timer: FocusTimer, now: number): FocusTimer => {
  if (timer.endsAt === null || timer.endsAt > now) return timer;
  if (timer.mode !== 'focus') return setMode(timer, 'focus', timer.focusDuration ?? FOCUS_DURATIONS.focus);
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
    && timer.duration <= MAX_DURATION && timer.remaining <= timer.duration
    && (timer.focusDuration === undefined || (Number.isSafeInteger(timer.focusDuration)
      && timer.focusDuration >= 0 && timer.focusDuration <= MAX_DURATION))
    && (timer.pausedMs === undefined || (timer.endsAt === null && Number.isSafeInteger(timer.pausedMs)
      && timer.pausedMs > 0 && Math.ceil(timer.pausedMs / 1000) === timer.remaining))
    && (timer.endsAt === null || (timer.duration > 0 && Number.isSafeInteger(timer.endsAt)));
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

  start = (): Promise<void> => this.update((timer, now) => (
    timer.endsAt === null && timer.remaining > 0
      ? { ...timer, endsAt: now + (timer.pausedMs ?? timer.remaining * 1000), pausedMs: undefined }
      : timer
  ));

  pause = (): Promise<void> => this.update((timer, now) => {
    if (timer.endsAt === null) return timer;
    const pausedMs = Math.min(timer.remaining * 1000, timer.endsAt - now);
    return { ...timer, remaining: Math.ceil(pausedMs / 1000), endsAt: null, pausedMs };
  });

  reset = (): Promise<void> => this.update(timer => setMode(timer, timer.mode, timer.duration));

  changeDuration = (seconds: number): Promise<void> => this.update(timer => (
    timer.endsAt === null && Number.isSafeInteger(seconds) && seconds >= 0 && seconds <= MAX_DURATION
      ? setMode(timer, timer.mode, seconds)
      : timer
  ));

  adjustDuration = (unit: FocusTimeUnit, steps: number): Promise<void> => this.update(timer => {
    if (timer.endsAt !== null || !Number.isSafeInteger(steps) || steps === 0) return timer;
    const { seconds, count } = focusTimeUnits[unit];
    const current = Math.floor(timer.remaining / seconds) % count;
    const next = wrapFocusValue(current + steps, count);
    return setMode(timer, timer.mode, timer.remaining + (next - current) * seconds);
  });
}

export const focusTimerService = new FocusTimerService();

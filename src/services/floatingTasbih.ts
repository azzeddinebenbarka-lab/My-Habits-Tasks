import { DeviceEventEmitter, NativeModules, Platform, Vibration } from 'react-native';
import { i18n } from '../i18n';
import { tasbihCounters } from './tasbihCounters';

interface FloatingCounterNative {
  canFloatCounter?: () => Promise<boolean>;
  floatCounter?: (id: string, count: string, add: string, subtract: string) => Promise<boolean>;
  floatAutomaticCounter?: (
    id: string, count: string, add: string, subtract: string,
    delay: number, startLabel: string, stopLabel: string, startAuto: boolean,
  ) => Promise<boolean>;
  syncFloatingCounter?: (id: string, count: string) => void;
  acknowledgeFloatingAutoCount?: (id: string) => void;
}

const bridge: FloatingCounterNative | undefined = Platform.OS === 'android' ? NativeModules.FocusPip : undefined;
const formatCount = (count: number) => count.toLocaleString(i18n.t('common.locale'));

export const canFloatTasbih = () => bridge?.canFloatCounter?.() ?? Promise.resolve(false);
export const canFloatAutomaticTasbih = () => typeof bridge?.floatAutomaticCounter === 'function';

export async function floatTasbih(id: string, startAuto: boolean): Promise<boolean> {
  if (!bridge?.floatCounter) return false;
  await tasbihCounters.load();
  const { counters } = tasbihCounters.getSnapshot();
  const counter = counters.find(item => item.id === id);
  if (!counter) return false;
  const count = formatCount(counter.count);
  const add = i18n.t('tasbih.addOne');
  const subtract = i18n.t('tasbih.decrement');
  if (bridge.floatAutomaticCounter) {
    return bridge.floatAutomaticCounter(id, count, add, subtract, counter.autoDelayMs ?? 0,
      i18n.t('tasbih.autoStart'), i18n.t('tasbih.autoStop'), startAuto);
  }
  return !startAuto && bridge.floatCounter(id, count, add, subtract);
}

export function listenForFloatingTasbih() {
  if (!bridge?.syncFloatingCounter) return;
  const subscription = DeviceEventEmitter.addListener('floatingTasbihChange', event => {
    if (typeof event?.id !== 'string' || (event.delta !== 1 && event.delta !== -1)) return;
    const { id, delta } = event;
    void tasbihCounters.changeCount(id, delta).then(vibrate => {
      const counter = tasbihCounters.getSnapshot().counters.find(item => item.id === id);
      if (counter) bridge.syncFloatingCounter?.(id, formatCount(counter.count));
      if (vibrate) Vibration.vibrate(100);
    }).catch(() => console.error('Unable to save floating Tasbih count')).finally(() => {
      if (event.automatic === true) bridge.acknowledgeFloatingAutoCount?.(id);
    });
  });
  return () => subscription.remove();
}

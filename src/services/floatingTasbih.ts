import { DeviceEventEmitter, NativeModules, Platform, Vibration } from 'react-native';
import { i18n } from '../i18n';
import { tasbihCounters } from './tasbihCounters';

interface FloatingCounterNative {
  canFloatCounter?: () => Promise<boolean>;
  floatCounter?: (id: string, count: string, add: string, subtract: string) => Promise<boolean>;
  syncFloatingCounter?: (id: string, count: string) => void;
}

const bridge: FloatingCounterNative | undefined = Platform.OS === 'android' ? NativeModules.FocusPip : undefined;
const formatCount = (count: number) => count.toLocaleString(i18n.t('common.locale'));

export const canFloatTasbih = () => bridge?.canFloatCounter?.() ?? Promise.resolve(false);

export async function floatTasbih(id: string): Promise<boolean> {
  if (!bridge?.floatCounter) return false;
  await tasbihCounters.load();
  const { counters } = tasbihCounters.getSnapshot();
  const counter = counters.find(item => item.id === id);
  if (!counter) return false;
  return bridge.floatCounter(id, formatCount(counter.count), i18n.t('tasbih.addOne'), i18n.t('tasbih.decrement'));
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
    }).catch(() => console.error('Unable to save floating Tasbih count'));
  });
  return () => subscription.remove();
}

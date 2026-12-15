import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTranslation } from '../i18n';
import type { TasbihView } from '../services/tasbihCounters';

const radius = 109;
const circumference = 2 * Math.PI * radius;
const beadCount = 18;
const beadStep = 360 / beadCount;
const beads = Array.from({ length: beadCount }, (_, index) => {
  const angle = (index * beadStep - 90) * Math.PI / 180;
  return { x: 124 + 102 * Math.cos(angle), y: 124 + 102 * Math.sin(angle) };
});

const segmentPaths = [
  'M 9 3 H 42 L 37 9 H 14 Z',
  'M 44 5 V 29 L 38 35 V 12 Z',
  'M 44 38 V 62 L 38 68 V 44 Z',
  'M 42 70 H 9 L 14 64 H 37 Z',
  'M 7 62 V 38 L 13 44 V 68 Z',
  'M 7 29 V 5 L 13 12 V 35 Z',
  'M 9 36 L 14 32 H 37 L 42 36 L 37 40 H 14 Z',
];
const digitSegments = ['012345', '12', '01643', '01236', '5612', '05623', '056234', '012', '0123456', '012356'];

function DigitalCount({ count, color }: { count: number; color: string }) {
  const digits = String(count);
  return (
    <View style={[styles.digital, { aspectRatio: digits.length * 48 / 74 }]} accessibilityElementsHidden>
      <Svg width="100%" height="100%" viewBox={`0 0 ${digits.length * 48} 74`}>
        {digits.split('').map((digit, index) => (
          <React.Fragment key={index}>
            {segmentPaths.map((path, segment) => (
              <Path key={segment} d={path} transform={`translate(${index * 48}, 0)`} fill={color}
                opacity={digitSegments[Number(digit)].includes(String(segment)) ? 1 : 0.09} />
            ))}
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
}

function BeadStrand({ count, accent }: { count: number; accent: string }) {
  const angle = useRef(new Animated.Value((count % beadCount) * beadStep)).current;
  const previous = useRef(count);
  const target = useRef((count % beadCount) * beadStep);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) setReduceMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const difference = count - previous.current;
    previous.current = count;
    if (reduceMotion || Math.abs(difference) > beadCount) {
      target.current = (count % beadCount) * beadStep;
      angle.setValue(target.current);
      return;
    }
    if (!difference) return;
    target.current += difference * beadStep;
    const animation = Animated.timing(angle, {
      toValue: target.current, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [angle, count, reduceMotion]);

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, {
        transform: [{ rotate: angle.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }],
      }]}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width="100%" height="100%" viewBox="0 0 248 248">
        <Defs>
          <RadialGradient id="tasbihBead" cx="34%" cy="27%" r="73%">
            <Stop offset="0" stopColor="#F4FFFF" stopOpacity={0.95} />
            <Stop offset="0.4" stopColor={accent} />
            <Stop offset="1" stopColor="#182642" />
          </RadialGradient>
        </Defs>
        <Circle cx={124} cy={124} r={102} stroke={accent} strokeWidth={1.5} strokeOpacity={0.5} fill="none" />
        {beads.map(({ x, y }, index) => (
          <Circle key={index} cx={x} cy={y} r={index === 0 ? 11 : 8}
            fill={index === 0 ? accent : 'url(#tasbihBead)'} stroke={accent} strokeOpacity={index === 0 ? 1 : 0.32} />
        ))}
      </Svg>
    </Animated.View>
  );
}

interface Props {
  mode: TasbihView;
  count: number;
  progress: number;
  accent: string;
  onCount: () => void;
  actionLabel?: string;
}

export function TasbihFace({ mode, count, progress, accent, onCount, actionLabel }: Props) {
  const { t } = useTranslation();
  const formatted = count.toLocaleString(t('common.locale'));
  const isClassic = mode === 'classic';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? t('tasbih.increment', { count: formatted })}
      onPress={onCount}
      style={({ pressed }) => [
        styles.face, isClassic && [styles.classic, { borderColor: accent + '66' }],
        pressed && styles.pressed,
      ]}
    >
      {mode === 'dial' && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 248 248">
            <Circle cx={124} cy={124} r={radius} stroke={accent} strokeOpacity={0.26} strokeWidth={3} fill="none" />
            {progress > 0 && (
              <Circle cx={124} cy={124} r={radius} stroke={accent} strokeWidth={6} fill="none"
                strokeLinecap="round" rotation={-90} origin="124, 124"
                strokeDasharray={[circumference, circumference]}
                strokeDashoffset={circumference * (1 - progress / 100)} />
            )}
          </Svg>
        </View>
      )}
      {mode === 'beads' && <BeadStrand count={count} accent={accent} />}
      <View style={[styles.readout, isClassic && styles.classicReadout]}>
        {mode === 'beads' ? (
          <Text style={styles.count} adjustsFontSizeToFit numberOfLines={1}>{formatted}</Text>
        ) : (
          <DigitalCount count={count} color={accent} />
        )}
      </View>
      <View style={[styles.action, isClassic && { backgroundColor: accent + '33' }]}>
        <Ionicons name="add" size={isClassic ? 25 : 18} color={isClassic ? '#FFFFFF' : accent} />
        <Text style={styles.hint}>{actionLabel ?? t('tasbih.tapToCount')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: {
    width: '100%', maxWidth: 292, aspectRatio: 1, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 40,
    borderRadius: 150, overflow: 'hidden', backgroundColor: '#10182B',
  },
  pressed: { backgroundColor: '#1A2943' },
  classic: {
    maxWidth: 318, aspectRatio: 1.38, borderRadius: 30, padding: 20,
    justifyContent: 'space-evenly', gap: 12, borderWidth: 1,
  },
  readout: { width: '100%', alignItems: 'center', justifyContent: 'center', minHeight: 64 },
  classicReadout: { borderRadius: 14, padding: 10, backgroundColor: '#090F20', borderWidth: 1, borderColor: '#273756' },
  digital: { width: '100%', maxHeight: 77, alignSelf: 'center' },
  count: { color: '#F0F7FF', fontVariant: ['tabular-nums'], fontSize: 62, fontWeight: '700', maxWidth: '100%' },
  action: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 5, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6 },
  hint: { color: '#D8E7F8', fontSize: 14, fontWeight: '600', textAlign: 'center' },
});

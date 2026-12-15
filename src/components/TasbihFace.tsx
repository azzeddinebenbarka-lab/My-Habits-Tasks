import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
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
            <Stop offset="0" stopColor="#E6FFF2" />
            <Stop offset="0.34" stopColor={accent} />
            <Stop offset="0.7" stopColor={accent} />
            <Stop offset="1" stopColor="#05382D" />
          </RadialGradient>
        </Defs>
        <Circle cx={124} cy={125} r={102} stroke="#554217" strokeWidth={5} strokeOpacity={0.19} fill="none" />
        <Circle cx={124} cy={124} r={102} stroke="#A16E28" strokeWidth={3.5} fill="none" />
        <Circle cx={124} cy={123.6} r={102} stroke="#F3CF79" strokeWidth={1.6} fill="none" />
        {beads.map(({ x, y }, index) => (
          <React.Fragment key={index}>
            <Circle cx={x} cy={y + 2} r={index === 0 ? 12 : 10.8} fill="#294638" opacity={0.19} />
            <Circle cx={x} cy={y} r={index === 0 ? 12 : 10.3}
              fill="url(#tasbihBead)" stroke={index === 0 ? '#D9AE59' : '#FFFFFF'} strokeOpacity={index === 0 ? 1 : 0.5}
              strokeWidth={index === 0 ? 2.8 : 0.75} />
          </React.Fragment>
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
  const isBeads = mode === 'beads';

  return (
    <Pressable
      key={mode}
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? t('tasbih.increment', { count: formatted })}
      onPress={onCount}
      style={({ pressed }) => [
        styles.face, isClassic && [styles.classic, { borderColor: accent + '66' }],
        pressed && styles.pressed,
      ]}
    >
      {!isClassic && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 248 248">
            <Defs>
              <LinearGradient id="tasbihArch" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0" stopColor="#B3D2C1" stopOpacity={0.75} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {isBeads ? (
              <Path
                d="M 56 184 V 118 Q 56 101 75 94 Q 77 77 98 68 Q 119 57 124 42 Q 130 57 150 68 Q 171 77 173 94 Q 192 101 192 118 V 184 Z"
                fill="url(#tasbihArch)" stroke="#B8CEC0" strokeWidth={1}
              />
            ) : (
              <>
                <Circle cx={124} cy={124} r={radius} stroke="#CCDBC9" strokeWidth={3} fill="#FBFAF2" />
                {progress > 0 && (
                  <Circle cx={124} cy={124} r={radius} stroke={accent} strokeWidth={5} fill="none"
                    strokeLinecap="round" rotation={-90} origin="124, 124"
                    strokeDasharray={[circumference, circumference]}
                    strokeDashoffset={circumference * (1 - progress / 100)} />
                )}
              </>
            )}
          </Svg>
        </View>
      )}
      {isBeads && <BeadStrand count={count} accent={accent} />}
      {isBeads && (
        <View style={styles.tassel} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="38" height="62" viewBox="0 0 38 62">
            <Circle cx={19} cy={12} r={10} fill={accent} stroke="#CD9E47" strokeWidth={3} />
            <Path d="M 16 21 H 22 L 24 30 H 14 Z" fill="#BE8B35" />
            <Path d="M 15 29 H 23 Q 26 45 34 56 Q 18 64 4 56 Q 12 45 15 29 Z" fill={accent} stroke="#174B39" />
            <Path d="M 17 31 L 11 57 M 19 31 V 60 M 21 31 L 27 57" stroke="#164A38" strokeWidth={0.8} />
          </Svg>
        </View>
      )}
      <View accessibilityElementsHidden style={[styles.readout, isClassic && styles.classicReadout]}>
        <Text adjustsFontSizeToFit minimumFontScale={0.2} numberOfLines={1} style={styles.count}>{formatted}</Text>
      </View>
      <View style={styles.action}>
        <Ionicons name="add" size={18} color="#124B38" />
        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.hint}>{actionLabel ?? t('tasbih.tapToCount')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: {
    width: '100%', maxWidth: 400, aspectRatio: 1, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: '19%',
  },
  pressed: { opacity: 0.81 },
  classic: {
    maxWidth: 370, aspectRatio: 1.42, borderRadius: 28, paddingHorizontal: 22,
    justifyContent: 'space-evenly', borderWidth: 1, backgroundColor: '#F6F9EF',
  },
  readout: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  classicReadout: { borderRadius: 14, paddingHorizontal: 10, backgroundColor: '#E4EFE3' },
  count: {
    color: '#075940', fontSize: 76, fontWeight: '900', width: '100%',
    fontVariant: ['tabular-nums'], textAlign: 'center', writingDirection: 'ltr',
  },
  action: {
    maxWidth: '100%', alignItems: 'center', flexDirection: 'row', justifyContent: 'center',
    gap: 4, borderRadius: 24, paddingHorizontal: 9, paddingVertical: 7,
    borderColor: '#A8CCB9', borderWidth: 1, backgroundColor: '#D9EDDF',
  },
  hint: { color: '#123E31', fontSize: 13, flexShrink: 1, textAlign: 'center' },
  tassel: { position: 'absolute', bottom: -18, alignSelf: 'center' },
});

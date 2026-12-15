import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, Line, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { useTranslation } from '../i18n';
import type { TasbihView } from '../services/tasbihCounters';

const radius = 109;
const circumference = 2 * Math.PI * radius;
const classicFrame = 'M 124 5 Q 114 15 94 21 Q 78 27 76 42 H 35 Q 22 42 18 54 Q 6 57 6 72 V 145 Q 6 166 28 166 H 94 Q 111 166 124 179 Q 137 166 154 166 H 220 Q 242 166 242 145 V 72 Q 242 57 230 54 Q 226 42 213 42 H 172 Q 170 27 154 21 Q 134 15 124 5 Z';
const dome = 'M 12 3 V 7 Q 11 10 8 12 Q 4 14 4 20 H 2 V 22 H 22 V 20 H 20 Q 20 14 16 12 Q 13 10 12 7 Z';
const dialMarks = Array.from({ length: 60 }, (_, index) => {
  const angle = index * Math.PI / 30;
  const inner = index % 5 === 0 ? 91 : 96;
  return {
    x1: 124 + inner * Math.sin(angle), y1: 124 - inner * Math.cos(angle),
    x2: 124 + 101 * Math.sin(angle), y2: 124 - 101 * Math.cos(angle),
  };
});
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
            <Stop offset="0" stopColor="#F7ECFF" />
            <Stop offset="0.34" stopColor={accent} />
            <Stop offset="0.7" stopColor={accent} />
            <Stop offset="1" stopColor="#3D2058" />
          </RadialGradient>
        </Defs>
        <Circle cx={124} cy={125} r={102} stroke="#554217" strokeWidth={5} strokeOpacity={0.19} fill="none" />
        <Circle cx={124} cy={124} r={102} stroke="#A16E28" strokeWidth={3.5} fill="none" />
        <Circle cx={124} cy={123.6} r={102} stroke="#F3CF79" strokeWidth={1.6} fill="none" />
        {beads.map(({ x, y }, index) => (
          <React.Fragment key={index}>
            <Circle cx={x} cy={y + 2} r={index === 0 ? 12 : 10.8} fill="#553761" opacity={0.19} />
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
  roundTarget?: number | null;
  accent: string;
  onCount: () => void;
  actionLabel?: string;
}

export function TasbihFace({ mode, count, progress, roundTarget, accent, onCount, actionLabel }: Props) {
  const { t } = useTranslation();
  const locale = t('common.locale');
  const formatted = count.toLocaleString(locale);
  const isClassic = mode === 'classic';
  const isBeads = mode === 'beads';
  const isDial = mode === 'dial';
  const markerAngle = 2 * Math.PI * progress / 100;

  return (
    <Pressable
      key={mode}
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? t('tasbih.increment', { count: formatted })}
      onPress={onCount}
      style={({ pressed }) => [
        styles.face, isClassic && styles.classic,
        pressed && styles.pressed,
      ]}
    >
      {isClassic ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 248 184">
            <Defs>
              <LinearGradient id="classicGold" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0" stopColor="#AC7826" />
                <Stop offset="0.45" stopColor="#F1D697" />
                <Stop offset="1" stopColor="#BD8E39" />
              </LinearGradient>
            </Defs>
            <Path d={classicFrame} fill="#6C522C" opacity={0.16} transform="translate(0, 4)" />
            <Path d={classicFrame} fill="#FFF8E9" stroke="url(#classicGold)" strokeWidth={2.2} />
            <Path d={classicFrame} fill="none" stroke="#D3A95E" strokeOpacity={0.62}
              strokeWidth={0.75} transform="translate(5, 4) scale(0.96)" />
            <Path d="M18 85 Q27 64 48 55 Q42 67 22 74 M230 85 Q221 64 200 55 Q206 67 226 74 M 18 138 Q 26 158 48 158 M230 138 Q222 158 200 158"
              fill="none" stroke="#DDBB77" strokeOpacity={0.65} />
            <Path d="M107 164 L115 160 L124 152 L133 160 L141 164 L133 168 L124 175 L115 168 Z M119 164 L124 159 L129 164 L124 169 Z"
              fill="none" stroke="#CDA453" strokeWidth={0.9} />
          </Svg>
        </View>
      ) : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 248 248">
            <Defs>
              <LinearGradient id="tasbihArch" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0" stopColor="#DCC5ED" stopOpacity={0.75} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
              </LinearGradient>
            </Defs>
            {isBeads ? (
              <Path
                d="M 56 184 V 118 Q 56 101 75 94 Q 77 77 98 68 Q 119 57 124 42 Q 130 57 150 68 Q 171 77 173 94 Q 192 101 192 118 V 184 Z"
                fill="url(#tasbihArch)" stroke="#D5C1E4" strokeWidth={1}
              />
            ) : (
              <>
                <Circle cx={124} cy={124} r={119} stroke="#573968" strokeWidth={1.2} fill="#2C1741" />
                <Circle cx={124} cy={124} r={radius} stroke="#76588B" strokeWidth={6} fill="#261537" />
                {dialMarks.map((mark, index) => (
                  <Line key={index} {...mark} stroke="#F3E2B8"
                    strokeWidth={index % 5 === 0 ? 1.1 : 0.55} strokeOpacity={0.75} />
                ))}
                {progress > 0 && (
                  <>
                    <Circle cx={124} cy={124} r={radius} stroke="#F2CB6B" strokeWidth={7} fill="none"
                      strokeLinecap="round" rotation={-90} origin="124, 124"
                      strokeDasharray={[circumference, circumference]}
                      strokeDashoffset={circumference * (1 - progress / 100)} />
                    <Circle cx={124 + radius * Math.sin(markerAngle)} cy={124 - radius * Math.cos(markerAngle)}
                      r={5.3} fill="#FFF3CF" stroke="#D5A54B" strokeWidth={2} />
                  </>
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
            <Path d="M 15 29 H 23 Q 26 45 34 56 Q 18 64 4 56 Q 12 45 15 29 Z" fill={accent} stroke="#49255D" />
            <Path d="M 17 31 L 11 57 M 19 31 V 60 M 21 31 L 27 57" stroke="#4D2867" strokeWidth={0.8} />
          </Svg>
        </View>
      )}
      {!isBeads && <Svg width={26} height={25} viewBox="0 0 24 24" accessible={false}>
        <Path d={dome} fill="#C89B43" />
      </Svg>}
      <View accessibilityElementsHidden style={styles.readout}>
        <Text adjustsFontSizeToFit minimumFontScale={0.2} numberOfLines={1}
          style={[styles.count, isDial && styles.dialCount]}>{formatted}</Text>
        {isDial && roundTarget != null && (
          <Text style={styles.target}>{t('tasbih.roundTarget', { target: roundTarget.toLocaleString(locale) })}</Text>
        )}
      </View>
      <View style={[styles.action, isClassic && styles.classicAction, isDial && styles.dialAction]}>
        <Ionicons name={isDial ? 'finger-print-outline' : 'add'} size={15} color={isBeads ? '#542C74' : '#F8EAC4'} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.hint, !isBeads && styles.inverseHint]}>
          {actionLabel ?? t('tasbih.tapToCount')}
        </Text>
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
    maxWidth: 400, aspectRatio: 248 / 184, paddingHorizontal: 32,
    paddingTop: 18,
  },
  readout: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  count: {
    color: '#5D278A', fontSize: 76, fontWeight: '900', width: '100%',
    fontVariant: ['tabular-nums'], textAlign: 'center', writingDirection: 'ltr',
  },
  action: {
    maxWidth: '100%', alignItems: 'center', flexDirection: 'row', justifyContent: 'center',
    gap: 4, borderRadius: 24, paddingHorizontal: 9, paddingVertical: 7,
    borderColor: '#CBB0DF', borderWidth: 1, backgroundColor: '#EFE2F8',
  },
  dialCount: { color: '#FFF2CE', fontFamily: 'serif', fontSize: 70 },
  target: { color: '#E1CE9D', fontSize: 14, marginTop: -4, marginBottom: 3 },
  classicAction: { backgroundColor: '#6331A0', borderColor: '#BC984C' },
  dialAction: { backgroundColor: '#42265B', borderColor: '#CFAB59' },
  hint: { color: '#4E2B64', fontSize: 11, flexShrink: 1, textAlign: 'center' },
  inverseHint: { color: '#FFF5DB' },
  tassel: { position: 'absolute', bottom: -18, alignSelf: 'center' },
});

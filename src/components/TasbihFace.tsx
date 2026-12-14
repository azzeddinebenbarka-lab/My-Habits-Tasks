import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import type { TasbihView } from '../services/tasbihCounters';

const radius = 110;
const circumference = 2 * Math.PI * radius;
const beadCount = 15;
const beads = Array.from({ length: beadCount }, (_, index) => {
  const angle = (26 + index * 128 / (beadCount - 1)) * Math.PI / 180;
  return { x: 124 + 111 * Math.cos(angle), y: 117 + 102 * Math.sin(angle) };
});
const thread = beads.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');

interface Props {
  mode: TasbihView;
  count: number;
  progress: number;
  roundProgress?: number;
  accent: string;
  onCount: () => void;
  actionLabel?: string;
}

export function TasbihFace({ mode, count, progress, roundProgress, accent, onCount, actionLabel }: Props) {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const formatted = count.toLocaleString(t('common.locale'));
  const filled = roundProgress === undefined
    ? (count > 0 ? (count - 1) % beadCount + 1 : 0)
    : Math.floor(roundProgress * beadCount);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? t('tasbih.increment', { count: formatted })}
      onPress={onCount}
      style={({ pressed }) => [
        styles.face, mode === 'classic' && styles.classic,
        { backgroundColor: accent + (pressed ? '24' : '0D') },
      ]}
    >
      {mode !== 'classic' && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Svg width="100%" height="100%" viewBox="0 0 248 248">
            {mode === 'dial' ? (
              <>
                <Circle cx={124} cy={124} r={radius} stroke={accent} strokeOpacity={0.22} strokeWidth={5} fill="none" />
                {progress > 0 && (
                  <Circle cx={124} cy={124} r={radius} stroke={accent} strokeWidth={7} fill="none"
                    strokeLinecap="round" rotation={-90} origin="124, 124"
                    strokeDasharray={[circumference, circumference]}
                    strokeDashoffset={circumference * (1 - progress / 100)} />
                )}
              </>
            ) : (
              <>
                <Path d={thread} fill="none" stroke={accent} strokeOpacity={0.38} strokeWidth={2} />
                {beads.map(({ x, y }, index) => (
                  <Circle key={index} cx={x} cy={y} r={index === filled - 1 ? 6 : 4.5}
                    fill={index < filled ? accent : theme.cardBackground} stroke={accent} strokeWidth={1.5} />
                ))}
              </>
            )}
          </Svg>
        </View>
      )}
      <View style={[
        styles.readout, mode === 'beads' && styles.beadReadout,
        mode === 'classic' && [styles.classicReadout, { backgroundColor: theme.background, borderColor: theme.border }],
      ]}>
        <Text
          style={[styles.count, { color: theme.text }, mode === 'classic' && styles.classicCount]}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {formatted}
        </Text>
      </View>
      <View style={[styles.addLabel, mode === 'classic' && { backgroundColor: accent + '24', borderRadius: 12, padding: 8 }]}>
        <Ionicons name="add" size={20} color={theme.text} />
        <Text style={[styles.hint, { color: theme.text }]}>{actionLabel ?? t('tasbih.tapToCount')}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: {
    width: '100%', maxWidth: 244, aspectRatio: 1, alignSelf: 'center',
    alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 30,
    borderRadius: 122, overflow: 'hidden',
  },
  classic: { borderRadius: 24, padding: 18, justifyContent: 'space-evenly', gap: 8 },
  readout: { width: '100%', alignItems: 'center' },
  beadReadout: { marginTop: -32 },
  classicReadout: { borderRadius: 14, padding: 12, borderWidth: 1 },
  count: { fontVariant: ['tabular-nums'], fontSize: 64, fontWeight: '700', maxWidth: '100%' },
  classicCount: { fontFamily: 'monospace' },
  addLabel: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 4 },
  hint: { fontSize: 15, fontWeight: '600' },
});

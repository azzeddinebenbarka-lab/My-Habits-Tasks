import React, { createContext, useContext } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';

export const DrawerMenuContext = createContext<{ open: () => void; visible: boolean }>({
  open: () => {},
  visible: false,
});

interface Props {
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function DrawerMenuButton({ color, disabled, style }: Props) {
  const { open, visible } = useContext(DrawerMenuContext);
  const { theme } = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('calendar.openMenu')}
      accessibilityState={{ expanded: visible, disabled: !!disabled }}
      disabled={disabled}
      onPress={open}
      style={({ pressed }) => [styles.button, style, (pressed || disabled) && styles.faded]}
    >
      <Ionicons name="menu" size={24} color={color ?? theme.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  faded: { opacity: 0.55 },
});

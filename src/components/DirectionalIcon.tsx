import React, { type ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../i18n';

const rtlNames = {
  'arrow-back': 'arrow-forward',
  'arrow-forward': 'arrow-back',
  'arrow-forward-circle-outline': 'arrow-back-circle-outline',
  'chevron-back': 'chevron-forward',
  'chevron-forward': 'chevron-back',
  'chevron-back-outline': 'chevron-forward-outline',
  'chevron-forward-outline': 'chevron-back-outline',
} as const;

type Props = Omit<ComponentProps<typeof Ionicons>, 'name'> & { name: keyof typeof rtlNames };

export function DirectionalIcon({ name, ...props }: Props) {
  const { direction } = useTranslation();
  return <Ionicons {...props} name={direction === 'rtl' ? rtlNames[name] : name} />;
}

import React, { type ComponentProps } from 'react';
import { Modal, View } from 'react-native';
import { useTranslation } from '../i18n';

export function LocalizedModal({ children, ...props }: ComponentProps<typeof Modal>) {
  const { direction } = useTranslation();

  return (
    <Modal {...props}>
      <View style={{ flex: 1, direction }}>{children}</View>
    </Modal>
  );
}

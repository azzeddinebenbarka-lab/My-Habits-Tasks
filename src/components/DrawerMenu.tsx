import React, { useEffect, useRef } from 'react';
import {
  Animated, Image, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import type { RootStackParamList } from '../navigation/types';
import { accountDestinations, homeDestination, navigateToMenuDestination, quickDestinations } from '../navigation/menuDestinations';
import { LocalizedModal } from './LocalizedModal';

interface Props {
  visible: boolean;
  onClose: () => void;
  focusedRoute?: string;
}

const destinations = [homeDestination, ...quickDestinations, ...accountDestinations] as const;

export function DrawerMenu({ visible, onClose, focusedRoute }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { theme, isDark } = useTheme();
  const { t, direction } = useTranslation();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const drawerWidth = Math.min(315, width * 0.83);
  const offset = direction === 'rtl' ? drawerWidth : -drawerWidth;
  const translateX = useRef(new Animated.Value(offset)).current;
  const purple = isDark ? '#D5AEFF' : '#6225A7';
  const surface = isDark ? '#241C35' : '#FAF6FF';
  const muted = isDark ? '#39284D' : '#F1E6FB';

  useEffect(() => {
    if (!visible) {
      translateX.setValue(offset);
      return;
    }
    const animation = Animated.timing(translateX, { toValue: 0, duration: 220, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [offset, translateX, visible]);

  return (
    <LocalizedModal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View accessibilityViewIsModal style={[
          styles.drawer, { width: drawerWidth, backgroundColor: surface, transform: [{ translateX }] },
        ]}>
          <View style={styles.header}>
            <View style={styles.brandTile}>
              <Ionicons name="checkmark-done-circle-outline" size={28} color="#FFF" />
            </View>
            <Text accessibilityRole="header" style={[styles.appName, { color: theme.text }]}>{t('drawer.appName')}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('drawer.closeMenu')} onPress={onClose}
              style={[styles.close, { backgroundColor: muted }]}>
              <Ionicons name="close" size={22} color={purple} />
            </Pressable>
          </View>
          <ScrollView style={styles.menu} contentContainerStyle={styles.menuContent} showsVerticalScrollIndicator={false}>
            {destinations.map(item => {
              const active = focusedRoute === item.route;
              const accountStart = item.route === 'Notifications';
              return (
                <Pressable
                  key={item.route} accessibilityRole="button" accessibilityState={{ selected: active }}
                  onPress={() => {
                    onClose();
                    if (!active) navigateToMenuDestination(navigation, item);
                  }}
                  style={({ pressed }) => [
                    styles.menuItem, accountStart && { marginTop: 9 },
                    (pressed || active) && { backgroundColor: active ? '#702CC1' : muted },
                  ]}
                >
                  <Ionicons name={item.icon} size={21} color={active ? '#FFF' : purple} />
                  <Text style={[styles.menuText, { color: active ? '#FFF' : theme.text }, active && styles.selectedText]}>
                    {t(item.label)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={[styles.footer, { paddingBottom: Math.max(12, bottom) }]}>
            <Image source={require('../../assets/home-mountains.jpg')} accessible={false}
              resizeMode="cover" style={[StyleSheet.absoluteFill, styles.scenery, { opacity: isDark ? 0.24 : 0.65 }]} />
            {Constants.expoConfig?.version && (
              <Text style={[styles.footerText, { color: theme.textSecondary }]}>
                {t('drawer.version', { version: Constants.expoConfig.version })}
              </Text>
            )}
          </View>
        </Animated.View>
      </View>
    </LocalizedModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: '#16102275' },
  drawer: {
    position: 'absolute', start: 0, top: 0, bottom: 0,
    borderTopEndRadius: 23, borderBottomEndRadius: 23, overflow: 'hidden', elevation: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 20, paddingHorizontal: 13, paddingBottom: 14 },
  brandTile: { width: 43, height: 43, borderRadius: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: '#7739CC' },
  appName: { flex: 1, fontSize: 16, fontWeight: '800' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  menu: { flex: 1 },
  menuContent: { paddingHorizontal: 9, gap: 3 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 44, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  menuText: { flex: 1, fontSize: 14, fontWeight: '500' },
  selectedText: { fontWeight: '700' },
  footer: { minHeight: 53, overflow: 'hidden', paddingTop: 14, paddingHorizontal: 16, justifyContent: 'flex-end' },
  scenery: { width: '100%', height: '100%' },
  footerText: { fontSize: 11, fontWeight: '600' },
});

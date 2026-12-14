import { DirectionalIcon } from './DirectionalIcon';
import { LocalizedModal } from './LocalizedModal';
import React from 'react';
import {
  View,
  Image,
  Text,
  StyleSheet,

  TouchableOpacity,
  Animated,
  Dimensions,
  TouchableWithoutFeedback,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTheme } from '../contexts/ThemeContext';
import { useTranslation } from '../i18n';
import { typography } from '../theme';
import { RootStackParamList } from '../navigation';

const { width } = Dimensions.get('window');
const DRAWER_WIDTH = width * 0.75;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface DrawerMenuProps {
  visible: boolean;
  onClose: () => void;
}

interface MenuItem {
  id: string;
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  screen: keyof RootStackParamList;
  tabScreen?: 'Home' | 'Tasks' | 'Habits' | 'Notes' | 'Shopping' | 'Focus' | 'Calendar' | 'MealPlan';
}

export const DrawerMenu: React.FC<DrawerMenuProps> = ({ visible, onClose }) => {
  const navigation = useNavigation<NavigationProp>();
  const { theme } = useTheme();
  const { t, direction } = useTranslation();
  const hiddenOffset = direction === 'rtl' ? DRAWER_WIDTH : -DRAWER_WIDTH;
  const translateX = React.useRef(new Animated.Value(hiddenOffset)).current;

  React.useEffect(() => {
    Animated.timing(translateX, {
      toValue: visible ? 0 : hiddenOffset,
      duration: 300,
      useNativeDriver: true,
    }).start();
  }, [visible, hiddenOffset, translateX]);

  const menuItems: MenuItem[] = [
    { id: 'home', title: t('drawer.home'), icon: 'home', screen: 'MainTabs', tabScreen: 'Home' },
    { id: 'calendar', title: t('drawer.calendar'), icon: 'calendar', screen: 'MainTabs', tabScreen: 'Calendar' },
    { id: 'tasks', title: t('drawer.tasks'), icon: 'checkmark-circle', screen: 'MainTabs', tabScreen: 'Tasks' },
    { id: 'habits', title: t('drawer.habits'), icon: 'infinite', screen: 'MainTabs', tabScreen: 'Habits' },
    { id: 'notes', title: t('drawer.notes'), icon: 'document-text', screen: 'MainTabs', tabScreen: 'Notes' },
    { id: 'shopping', title: t('drawer.shopping'), icon: 'cart', screen: 'MainTabs', tabScreen: 'Shopping' },
    { id: 'focus', title: t('drawer.focus'), icon: 'timer', screen: 'MainTabs', tabScreen: 'Focus' },
    { id: 'tasbih', title: t('tasbih.title'), icon: 'add-circle-outline', screen: 'Tasbih' },
    { id: 'meals', title: t('drawer.meals'), icon: 'restaurant', screen: 'MainTabs', tabScreen: 'MealPlan' },
    { id: 'goals', title: t('goals.goalCount'), icon: 'trophy', screen: 'Goals' },
    { id: 'challenges', title: t('weeklyChallenges.title'), icon: 'flash', screen: 'WeeklyChallenges' },
    { id: 'notifications', title: t('drawer.notifications'), icon: 'notifications', screen: 'Notifications' },
    { id: 'profile', title: t('drawer.profile'), icon: 'person', screen: 'Profile' },
    { id: 'settings', title: t('drawer.settings'), icon: 'settings', screen: 'Settings' },
  ];

  const handleNavigate = (item: MenuItem) => {
    onClose();
    setTimeout(() => {
      if (item.tabScreen) {
        navigation.navigate('MainTabs', { screen: item.tabScreen } as any);
      } else {
        navigation.navigate(item.screen as any);
      }
    }, 300);
  };

  const dynamicStyles = styles(theme);

  return (
    <LocalizedModal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={dynamicStyles.overlay}>
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                dynamicStyles.drawer,
                { transform: [{ translateX }] },
              ]}
            >
              {/* Header */}
              <View style={dynamicStyles.drawerHeader}>
                <View style={dynamicStyles.logoContainer}>
                  <Image source={require('../../assets/icon.png')} style={dynamicStyles.brandIcon} />
                  <Text style={dynamicStyles.appName}>{t('drawer.appName')}</Text>
                </View>
                <TouchableOpacity
                  style={dynamicStyles.closeButton}
                  onPress={onClose}
                >
                  <Ionicons name="close" size={24} color={theme.text} />
                </TouchableOpacity>
              </View>

              {/* Menu Items */}
              <ScrollView 
                style={dynamicStyles.menuContainer}
                showsVerticalScrollIndicator={false}
              >
                {menuItems.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={dynamicStyles.menuItem}
                    onPress={() => handleNavigate(item)}
                  >
                    <View style={dynamicStyles.menuIconContainer}>
                      <Ionicons name={item.icon} size={24} color={theme.primary} />
                    </View>
                    <Text style={dynamicStyles.menuText}>{item.title}</Text>
                    <DirectionalIcon name="chevron-forward" size={20} color={theme.textSecondary} />
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Footer */}
              <View style={dynamicStyles.footer}>
                <Text style={dynamicStyles.footerText}>Version 1.0.0</Text>
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </LocalizedModal>
  );
};

const styles = (theme: any) => StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  drawer: {
    position: 'absolute',
    start: 0,
    top: 0,
    bottom: 0,
    width: DRAWER_WIDTH,
    backgroundColor: theme.background,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  drawerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.border + '20',
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  brandIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  appName: {
    ...typography.h3,
    color: theme.text,
    fontWeight: '700',
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.cardBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuContainer: {
    flex: 1,
    paddingTop: 20,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 16,
  },
  menuIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: {
    flex: 1,
    ...typography.body,
    color: theme.text,
    fontSize: 16,
    fontWeight: '500',
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    borderTopWidth: 1,
    borderTopColor: theme.border + '20',
    alignItems: 'center',
  },
  footerText: {
    ...typography.caption,
    color: theme.textSecondary,
    fontSize: 12,
  },
});

import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const useNotificationHandler = () => {
  const navigation = useNavigation<NavigationProp>();
  useEffect(() => {
    // Listener pour les interactions avec les notifications
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;

      // Navigation basée sur le type de notification
      if (data.type === 'task' && data.taskId) {
        navigation.navigate('MainTabs', { screen: 'Tasks' });
      } else if (data.type === 'habit' && data.habitId) {
        navigation.navigate('HabitDetails', { habitId: String(data.habitId) });
      } else if (data.type === 'focus') {
        navigation.navigate('MainTabs', { screen: 'Focus' });
      }
    });

    return () => subscription.remove();
  }, [navigation]);
};

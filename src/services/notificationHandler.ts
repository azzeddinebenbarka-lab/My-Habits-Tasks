import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const useNotificationHandler = () => {
  const navigation = useNavigation<NavigationProp>();
  const notificationListener = useRef<any>(null);
  const responseListener = useRef<any>(null);

  useEffect(() => {
    // Listener pour les notifications reçues en premier plan
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      console.log('📬 Notification received:', notification);
    });

    // Listener pour les interactions avec les notifications
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      console.log('👆 Notification tapped:', data);

      // Navigation basée sur le type de notification
      if (data.type === 'task' && data.taskId) {
        navigation.navigate('MainTabs', { screen: 'Tasks' });
      } else if (data.type === 'habit' && data.habitId) {
        navigation.navigate('HabitDetails', { habitId: String(data.habitId) });
      } else if (data.type === 'focus') {
        navigation.navigate('MainTabs', { screen: 'Focus' });
      }
    });

    return () => {
      if (notificationListener.current) {
        notificationListener.current.remove();
      }
      if (responseListener.current) {
        responseListener.current.remove();
      }
    };
  }, [navigation]);
};

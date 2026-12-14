import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export const useNotificationHandler = () => {
  const navigation = useNavigation<NavigationProp>();
  const lastTasbihResponse = useRef<string | undefined>(undefined);
  useEffect(() => {
    const openTasbih = (response: Notifications.NotificationResponse) => {
      const { notification } = response;
      const data = notification.request.content.data;
      const key = `${notification.request.identifier}:${notification.date}`;
      if (data.type !== 'tasbih' || typeof data.counterId !== 'string' || lastTasbihResponse.current === key) return;
      lastTasbihResponse.current = key;
      navigation.navigate('Tasbih', { counterId: data.counterId, reminderKey: key });
      void Notifications.clearLastNotificationResponseAsync().catch(() => {});
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;

      // Navigation basée sur le type de notification
      if (data.type === 'task' && data.taskId) {
        navigation.navigate('MainTabs', { screen: 'Tasks' });
      } else if (data.type === 'habit' && data.habitId) {
        navigation.navigate('HabitDetails', { habitId: String(data.habitId) });
      } else if (data.type === 'focus') {
        navigation.navigate('MainTabs', { screen: 'Focus' });
      } else if (data.type === 'tasbih') {
        openTasbih(response);
      }
    });

    let mounted = true;
    void Notifications.getLastNotificationResponseAsync().then(response => {
      if (mounted && response) openTasbih(response);
    }).catch(() => {});
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [navigation]);
};

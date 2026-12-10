import * as Notifications from 'expo-notifications';
import { SchedulableTriggerInputTypes } from 'expo-notifications';
import { notificationService } from './notificationService';
import { Alert, Linking, Platform } from 'react-native';

/**
 * Vérifier si les alarmes exactes sont autorisées (Android 12+)
 */
export const checkExactAlarmPermission = async () => {
  if (Platform.OS !== 'android') {
    return true;
  }

  // Sur Android 12+ (API 31+), il faut vérifier SCHEDULE_EXACT_ALARM
  try {
    // Expo ne fournit pas directement cette API, on utilise Notifications
    const settings = await Notifications.getPermissionsAsync();
    console.log('📱 Permission settings:', settings);
    
    if (settings.status !== 'granted') {
      console.log('⚠️ Notifications permission not granted');
      return false;
    }

    // Pour Android 12+, il faut aussi vérifier les alarmes exactes
    if (Platform.Version >= 31) {
      console.log('ℹ️ Android 12+ detected - exact alarms may need manual permission');
      console.log('ℹ️ User must enable "Alarms & reminders" in app settings');
    }

    return true;
  } catch (error) {
    console.error('Error checking exact alarm permission:', error);
    return false;
  }
};

/**
 * Guider l'utilisateur pour activer les alarmes exactes
 */
export const guideExactAlarmSetup = () => {
  if (Platform.OS !== 'android') {
    return;
  }

  Alert.alert(
    '⚙️ Configuration requise',
    'Pour recevoir les notifications à l\'heure exacte:\n\n' +
    '1. Ouvrir les Paramètres Android\n' +
    '2. Apps → My Habits & Tasks\n' +
    '3. Alarmes et rappels → Activer\n' +
    '4. Batterie → Aucune restriction\n\n' +
    'Voulez-vous ouvrir les paramètres?',
    [
      {
        text: 'Annuler',
        style: 'cancel',
      },
      {
        text: 'Ouvrir les paramètres',
        onPress: () => {
          Linking.openSettings();
        },
      },
    ]
  );
};

/**
 * Fonction de diagnostic complète pour les notifications
 */
export const diagnoseNotifications = async () => {
  console.log('\n========================================');
  console.log('🔍 DIAGNOSTIC DES NOTIFICATIONS');
  console.log('========================================\n');

  // 0. Vérifier la version Android
  if (Platform.OS === 'android') {
    console.log(`0️⃣ Version Android: API ${Platform.Version}`);
    if (Platform.Version >= 31) {
      console.log('   ⚠️ Android 12+ détecté');
      console.log('   ℹ️ Permissions "Alarmes et rappels" requises dans les paramètres Android');
    }
  }

  // 1. Vérifier les permissions
  console.log('\n1️⃣ Vérification des permissions...');
  const { status } = await Notifications.getPermissionsAsync();
  console.log(`   Status: ${status}`);
  if (status !== 'granted') {
    console.log('   ❌ Permissions NON accordées!');
    console.log('   🔧 Demande de permissions...');
    const result = await Notifications.requestPermissionsAsync();
    console.log(`   Résultat: ${result.status}`);
  } else {
    console.log('   ✅ Permissions OK');
  }

  // Vérifier les alarmes exactes
  await checkExactAlarmPermission();

  // 2. Vérifier les notifications programmées
  console.log('\n2️⃣ Notifications programmées...');
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  console.log(`   Total: ${scheduled.length}`);
  
  if (scheduled.length > 0) {
    console.log('\n   📋 Détails:');
    scheduled.forEach((notif, index) => {
      console.log(`   ${index + 1}. ${notif.content.title}`);
      console.log(`      Body: ${notif.content.body}`);
      console.log(`      ID: ${notif.identifier}`);
      console.log(`      Trigger:`, notif.trigger);
    });
  } else {
    console.log('   ⚠️ Aucune notification programmée!');
  }

  // 3. Test de notification immédiate (dans 5 secondes)
  console.log('\n3️⃣ Test de notification immédiate (5 secondes)...');
  try {
    const testId = await Notifications.scheduleNotificationAsync({
      content: {
        title: '🧪 Test Notification',
        body: 'Si vous voyez ceci, les notifications fonctionnent!',
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 5,
      },
    });
    console.log(`   ✅ Notification de test programmée (ID: ${testId})`);
    console.log('   ⏰ Vous devriez la recevoir dans 5 secondes...');
  } catch (error) {
    console.log('   ❌ Erreur:', error);
  }

  // 3b. Test de notification dans 30 secondes
  console.log('\n3️⃣b Test de notification (30 secondes)...');
  try {
    const testId2 = await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏰ Test 30 secondes',
        body: 'Cette notification prouve que les alarmes programmées fonctionnent',
        sound: true,
        vibrate: [0, 250, 250, 250],
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 30,
      },
    });
    console.log(`   ✅ Notification 30s programmée (ID: ${testId2})`);
  } catch (error) {
    console.log('   ❌ Erreur:', error);
  }

  // 4. Test de notification récurrente
  console.log('\n4️⃣ Test de notification récurrente...');
  try {
    const now = new Date();
    const testHour = now.getHours();
    const testMinute = now.getMinutes() + 1; // Dans 1 minute
    const finalMinute = testMinute >= 60 ? testMinute - 60 : testMinute;
    const finalHour = testMinute >= 60 ? testHour + 1 : testHour;
    
    const recurringId = await Notifications.scheduleNotificationAsync({
      content: {
        title: '🔄 Test Récurrent',
        body: `Notification quotidienne à ${finalHour}:${finalMinute.toString().padStart(2, '0')}`,
        sound: true,
      },
      trigger: {
        type: SchedulableTriggerInputTypes.DAILY,
        hour: finalHour,
        minute: finalMinute,
      },
    });
    console.log(`   ✅ Notification récurrente programmée (ID: ${recurringId})`);
    console.log(`   ⏰ Heure: ${finalHour}:${finalMinute.toString().padStart(2, '0')} (tous les jours)`);
  } catch (error) {
    console.log('   ❌ Erreur:', error);
  }

  // 5. Revérifier les notifications programmées
  console.log('\n5️⃣ Revérification des notifications...');
  const scheduledAfter = await Notifications.getAllScheduledNotificationsAsync();
  console.log(`   Total après tests: ${scheduledAfter.length}`);

  console.log('\n========================================');
  console.log('✅ DIAGNOSTIC TERMINÉ');
  console.log('========================================\n');

  return {
    permissionStatus: status,
    scheduledCount: scheduled.length,
    scheduledAfterTest: scheduledAfter.length,
  };
};

/**
 * Créer une notification de test dans X minutes
 */
export const createTestNotification = async (minutes: number = 1) => {
  const now = new Date();
  const testTime = new Date(now.getTime() + minutes * 60000);
  
  console.log(`\n🧪 Création notification de test pour ${testTime.toLocaleTimeString()}...\n`);
  
  // D'abord vérifier les permissions
  const canSchedule = await checkExactAlarmPermission();
  if (!canSchedule) {
    console.log('⚠️ Les permissions pour les alarmes ne sont pas accordées');
    guideExactAlarmSetup();
    return null;
  }
  
  try {
    // Pour Android, utiliser trigger avec seconds est plus fiable que date
    const triggerSeconds = minutes * 60;
    
    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: '🎯 Notification Test',
        body: `Test programmé pour ${testTime.toLocaleTimeString()}`,
        sound: true,
        vibrate: [0, 250, 250, 250],
        data: { test: true, scheduledFor: testTime.toISOString() },
      },
      trigger: {
        type: SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: triggerSeconds,
      },
    });
    
    console.log(`✅ Notification créée! ID: ${id}`);
    console.log(`⏰ Déclenchement dans ${minutes} minute(s) (${triggerSeconds} secondes)`);
    console.log(`📅 Heure prévue: ${testTime.toLocaleTimeString()}\n`);
    
    // Vérifier immédiatement qu'elle est bien programmée
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const found = scheduled.find(n => n.identifier === id);
    if (found) {
      console.log('✅ Confirmation: notification trouvée dans la liste programmée');
      console.log('   Trigger:', found.trigger);
    } else {
      console.log('⚠️ ATTENTION: notification NON trouvée dans la liste programmée!');
    }
    
    return id;
  } catch (error) {
    console.error('❌ Erreur:', error);
    
    // Si Android 12+, suggérer la configuration
    if (Platform.OS === 'android' && Platform.Version >= 31) {
      guideExactAlarmSetup();
    }
    
    return null;
  }
};

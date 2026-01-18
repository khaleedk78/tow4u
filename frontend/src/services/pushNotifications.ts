import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';

// Configure how notifications are displayed when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications() {
  try {
    // Check if running on physical device
    if (!Device.isDevice) {
      console.log('[Push] Notifications only work on physical devices');
      return null;
    }

    // Request permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    
    if (finalStatus !== 'granted') {
      console.log('[Push] Permission denied');
      return null;
    }

    // Get Expo push token
    const token = (await Notifications.getExpoPushTokenAsync()).data;
    console.log('[Push] Token obtained:', token.substring(0, 20) + '...');

    // Register token with backend
    await api.post('/push-tokens', {
      expo_push_token: token,
      device_type: Platform.OS,
    });

    console.log('[Push] Token registered with backend');
    return token;
  } catch (error) {
    console.error('[Push] Registration error:', error);
    return null;
  }
}

export function setupNotificationListeners(onNotificationReceived?: (notification: any) => void) {
  // Handle notification received while app is in foreground
  const subscription = Notifications.addNotificationReceivedListener(notification => {
    console.log('[Push] Notification received:', notification);
    if (onNotificationReceived) {
      onNotificationReceived(notification);
    }
  });

  // Handle notification tapped
  const responseSubscription = Notifications.addNotificationResponseReceivedListener(response => {
    console.log('[Push] Notification tapped:', response);
    // Handle navigation based on notification data
    const data = response.notification.request.content.data;
    // You can navigate to specific screens based on data
  });

  return () => {
    subscription.remove();
    responseSubscription.remove();
  };
}

// Push notifications are disabled for this build
// Emergent's iOS provisioning profile does not support Push Notifications capability

export async function registerForPushNotifications(): Promise<string | null> {
  console.log('[Push] Push notifications are disabled in this build');
  return null;
}

export function setupNotificationListeners(onNotificationReceived?: (notification: any) => void): () => void {
  console.log('[Push] Push notification listeners are disabled in this build');
  return () => {}; // Return empty cleanup function
}

import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { api } from './api';
import { appRoute } from './notificationRoutes';

/**
 * Push notifications. Every event in HRMS (approvals, payslips, tasks, announcements…) creates an in-app notification
 * and the server pushes each one to the user's signed-in phones through Firebase Cloud Messaging.
 */
const native = Platform.OS !== 'web';

if (native) {
  // Show the banner even while the app is open.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true }),
  });
}

/**
 * Android notification channels, one per kind of event, each with the app's own sound and vibration rhythm, so HRMS alerts
 * are recognisable without looking and people can tune each kind in system settings. The ids match the server's
 * PushStyle (Application/Engagement/PushNotifications.cs). A channel's sound can't change after creation, so a new sound
 * needs new channel ids.
 */
const channels: { id: string; name: string; description: string; sound: string; vibration: number[]; importance: AndroidImportance }[] = [
  { id: 'cnx-action', name: 'Needs your action', description: 'Requests waiting for your approval, letters to sign, tasks', sound: 'cnx_action.wav', vibration: [0, 90, 70, 90, 70, 260], importance: AndroidImportance.MAX },
  { id: 'cnx-money', name: 'Pay & money', description: 'Payslips, expense claims, salary and benefits', sound: 'cnx_chime.wav', vibration: [0, 60, 60, 60, 60, 60], importance: AndroidImportance.HIGH },
  { id: 'cnx-attendance', name: 'Attendance & leave', description: 'Leave, overtime, attendance corrections and travel', sound: 'cnx_chime.wav', vibration: [0, 180, 90, 180], importance: AndroidImportance.HIGH },
  { id: 'cnx-people', name: 'Team & recognition', description: 'Shout-outs, feedback, goals, reviews and the social wall', sound: 'cnx_chime.wav', vibration: [0, 40, 40, 40, 40, 120], importance: AndroidImportance.HIGH },
  { id: 'cnx-general', name: 'Other updates', description: 'Everything else from HRMS', sound: 'cnx_chime.wav', vibration: [0, 120], importance: AndroidImportance.DEFAULT },
];

async function createChannels() {
  for (const c of channels) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name, description: c.description, importance: c.importance, sound: c.sound, vibrationPattern: c.vibration,
      lightColor: '#F5B841', enableLights: true, enableVibrate: true, showBadge: true,
    });
  }
  await Notifications.deleteNotificationChannelAsync('default').catch(() => undefined); // the first build's generic channel
}

/** Asks for permission (once) and sends this phone's push token to the server. Silent when push isn't available. */
async function register(): Promise<void> {
  if (!native) return;
  try {
    if (Platform.OS === 'android') await createChannels();
    let { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    const token = await Notifications.getDevicePushTokenAsync(); // FCM token on Android (needs google-services.json in the build)
    if (typeof token.data === 'string' && token.data) await api('/api/v1/me/push-token', { method: 'PUT', body: { token: token.data } });
  } catch {
    // No Firebase config in this build, Play services missing, or offline: the app works without push.
  }
}

function open(response: Notifications.NotificationResponse | null | undefined) {
  if (!response) return;
  const data = response.notification.request.content.data as { link?: string; notificationId?: string } | undefined;
  if (data?.notificationId) api(`/api/v1/me/notifications/${data.notificationId}/read`, { method: 'POST' }).catch(() => undefined);
  router.push(appRoute(data?.link) ?? '/notifications');
}

/** Mount once inside the signed-in area: registers the phone, refreshes counts when a push arrives, opens the screen on tap. */
export function usePushNotifications() {
  const qc = useQueryClient();
  useEffect(() => {
    if (!native) return;
    void register();
    // Re-send when the app returns to the foreground (covers permission granted in Settings and a new sign-in session).
    const appState = AppState.addEventListener('change', (s) => { if (s === 'active') void register(); });
    const tokenChanged = Notifications.addPushTokenListener(() => void register());
    const received = Notifications.addNotificationReceivedListener(() => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(open);
    // Cold start: the app was opened by tapping a notification.
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r) { open(r); void Notifications.clearLastNotificationResponseAsync(); }
    });
    return () => { appState.remove(); tokenChanged.remove(); received.remove(); tapped.remove(); };
  }, [qc]);
}

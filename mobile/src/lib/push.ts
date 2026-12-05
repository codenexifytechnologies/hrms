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
 * Android notification channels, one per kind of event, so people can tune each kind in system settings. They play the
 * phone's own notification sound and vibration (whatever the user chose in Settings, and silent in silent/vibrate mode),
 * not a sound of the app's. The ids match the server's PushStyle (Application/Engagement/PushNotifications.cs). A
 * channel's sound can't change after creation, so these are new ids: the old "cnx-*" channels played the app's chime.
 */
const channels: { id: string; name: string; description: string; importance: AndroidImportance }[] = [
  { id: 'hrms-action', name: 'Needs your action', description: 'Requests waiting for your approval, letters to sign, tasks', importance: AndroidImportance.HIGH },
  { id: 'hrms-money', name: 'Pay & money', description: 'Payslips, expense claims, salary and benefits', importance: AndroidImportance.DEFAULT },
  { id: 'hrms-attendance', name: 'Attendance & leave', description: 'Leave, overtime, attendance corrections and travel', importance: AndroidImportance.DEFAULT },
  { id: 'hrms-people', name: 'Team & recognition', description: 'Shout-outs, feedback, goals, reviews and the social wall', importance: AndroidImportance.DEFAULT },
  { id: 'hrms-general', name: 'Other updates', description: 'Everything else from HRMS', importance: AndroidImportance.DEFAULT },
];
const oldChannels = ['default', 'cnx-action', 'cnx-money', 'cnx-attendance', 'cnx-people', 'cnx-general'];

async function createChannels() {
  for (const c of channels) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name, description: c.description, importance: c.importance, sound: 'default', enableVibrate: true, showBadge: true,
    });
  }
  for (const id of oldChannels) await Notifications.deleteNotificationChannelAsync(id).catch(() => undefined);
}
/**
 * The token last sent to the server in this run of the app. On Android, getDevicePushTokenAsync() also fires the
 * push-token listener; with the listener calling register() again, the app sent the token in an endless loop,
 * hundreds of requests a minute, until the server's per-user limit refused everything else (screens stuck on loading).
 * Now a token is sent only when it differs from the last one sent, and only one registration runs at a time.
 */
let sentToken: string | null = null;
let channelsReady = false;
let running: Promise<void> | null = null;

async function send(token: unknown) {
  if (typeof token !== 'string' || !token || token === sentToken) return;
  sentToken = token; // claimed before the request, so the listener firing meanwhile doesn't send it again
  try {
    await api('/api/v1/me/push-token', { method: 'PUT', body: { token } });
  } catch (e) {
    sentToken = null; // try again next time the app comes to the foreground
    throw e;
  }
}

/** Asks for permission (once) and sends this phone's push token to the server if it changed. Silent when push isn't available. */
function register(): Promise<void> {
  if (!native) return Promise.resolve();
  running ??= (async () => {
    try {
      if (Platform.OS === 'android' && !channelsReady) { await createChannels(); channelsReady = true; }
      let { status, canAskAgain } = await Notifications.getPermissionsAsync();
      if (status !== 'granted' && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
      if (status !== 'granted') return;
      const token = await Notifications.getDevicePushTokenAsync(); // FCM token on Android (needs google-services.json in the build)
      await send(token.data);
    } catch {
      // No Firebase config in this build, Play services missing, or offline: the app works without push.
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Forget what was sent, so the next sign-in registers this phone for the new session. */
export function resetPushRegistration() {
  sentToken = null;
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
    resetPushRegistration(); // mounted once per sign-in: the new session needs the token even if it didn't change
    void register();
    // Check again when the app returns to the foreground (permission granted in Settings); sent only if the token changed.
    const appState = AppState.addEventListener('change', (s) => { if (s === 'active') void register(); });
    // A genuinely new token (Firebase rotated it): send that token directly; never call register() from here.
    const tokenChanged = Notifications.addPushTokenListener((t) => { send(t.data).catch(() => undefined); });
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

import { BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, useFonts } from '@expo-google-fonts/bricolage-grotesque';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { FeedbackProvider } from '@/components/Feedback';
import { LaunchSplash } from '@/features/launch/LaunchSplash';
import { createQueryClient, persistOptions } from '@/lib/queryCache';
import { brand } from '@/theme/theme';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

// Keep the native splash up until the animated splash has drawn its first frame (it hides it then).
// Must run at module scope, before the first render.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Once per app start: survives fast refresh and sign-in / sign-out, so the animation never replays mid-session. */
let launchShown = false;

function Gate() {
  const { status, mustChangePassword } = useAuth();
  const { colors } = useTheme();
  // Reading the saved session takes a few milliseconds and the launch splash covers it: no spinner needed.
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: brand.navy }} />;
  const signedIn = status === 'signedIn';
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade_from_bottom', animationDuration: 220 }}>
      <Stack.Protected guard={signedIn && !mustChangePassword}>
        <Stack.Screen name="(app)" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && mustChangePassword}>
        <Stack.Screen name="change-password" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        <Stack.Screen name="forgot-password" />
      </Stack.Protected>
    </Stack>
  );
}

/** The launch splash over the first screen, then the normal status bar. */
function Launch({ fontsReady }: { fontsReady: boolean }) {
  const { status } = useAuth();
  const { scheme } = useTheme();
  const [done, setDone] = useState(launchShown);
  const finish = useCallback(() => { launchShown = true; setDone(true); }, []);
  if (done) return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
  return <LaunchSplash ready={fontsReady && status !== 'loading'} onDone={finish} />;
}

export default function RootLayout() {
  // App fonts and the icon font are bundled with the app (no download); preloading the icons avoids them popping in.
  const [fontsLoaded, fontError] = useFonts({ BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold, ...Ionicons.font });
  const fontsReady = fontsLoaded || !!fontError;
  const [queryClient] = useState(createQueryClient);

  return (
    <SafeAreaProvider>
      {/* Restores the last session's profile, leave and dashboard data from the device, then refreshes it in place. */}
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <ThemeProvider>
          <AuthProvider>
            <FeedbackProvider>
              {fontsReady ? <Gate /> : <View style={{ flex: 1, backgroundColor: brand.navy }} />}
              {fontsReady ? <Launch fontsReady={fontsReady} /> : null}
            </FeedbackProvider>
          </AuthProvider>
        </ThemeProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}

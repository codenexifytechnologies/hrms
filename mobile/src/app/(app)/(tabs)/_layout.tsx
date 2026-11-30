import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { capabilities } from '@/lib/access';
import { useMe } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';

type Icon = keyof typeof Ionicons.glyphMap;
function icon(name: Icon, active: Icon) {
  function TabIcon({ color, focused, size }: { color: ColorValue; focused: boolean; size: number }) {
    return <Ionicons name={focused ? active : name} size={Math.min(size, 24)} color={color as string} />;
  }
  return TabIcon;
}

/**
 * Main navigation. Phones (portrait): bottom tab bar. Tablets, and phones in landscape: a sidebar on the left with
 * labels beside the icons — same screens, laid out for the wider window.
 */
export default function TabsLayout() {
  const { colors, sizeClass, isLandscape } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const can = capabilities(me.data);
  // Hide a tab only once we KNOW the user can't use it: hiding it while the profile loads would send a deep link
  // (or a reload on that tab) back to Home.
  const known = !!me.data;
  const show = (allowed: boolean) => (!known || allowed ? undefined : null);
  const side = sizeClass === 'expanded' || (sizeClass === 'medium' && isLandscape);
  const approvals = me.data?.badges.pendingApprovals ?? 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarPosition: side ? 'left' : 'bottom',
        tabBarVariant: side ? 'material' : 'uikit',
        tabBarLabelPosition: side ? 'beside-icon' : 'below-icon',
        tabBarStyle: side
          ? { backgroundColor: colors.surface, borderRightColor: colors.border, minWidth: sizeClass === 'expanded' ? 220 : 180, paddingTop: insets.top + 12 }
          : { backgroundColor: colors.surface, borderTopColor: colors.border, height: 60 + insets.bottom, paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8) },
        tabBarLabelStyle: { fontSize: side ? 14 : 11, fontWeight: '600' },
        tabBarItemStyle: side ? { borderRadius: 12, marginHorizontal: 8, marginVertical: 2, justifyContent: 'flex-start', paddingHorizontal: 12 } : undefined,
        tabBarActiveBackgroundColor: side ? colors.accentSoft : undefined,
        sceneStyle: { backgroundColor: colors.background },
        ...(Platform.OS === 'web' ? { animation: 'none' as const } : { animation: 'shift' as const }),
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="time" options={{ title: 'Attendance', tabBarIcon: icon('time-outline', 'time'), href: show(can.attendance) }} />
      <Tabs.Screen name="leave" options={{ title: 'Leave', tabBarIcon: icon('calendar-outline', 'calendar'), href: show(can.leave) }} />
      <Tabs.Screen
        name="approvals"
        options={{
          title: 'Approvals', tabBarIcon: icon('checkmark-done-circle-outline', 'checkmark-done-circle'),
          tabBarBadge: approvals > 0 ? (approvals > 99 ? '99+' : approvals) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.danger, color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
          href: show(can.approvals),
        }}
      />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('grid-outline', 'grid') }} />
    </Tabs>
  );
}

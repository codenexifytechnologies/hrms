import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { liveMinutes, useNow } from '@/features/attendance/useLiveMinutes';
import { LiveClock } from '@/features/attendance/LiveClock';
import { LiveWorked } from '@/features/attendance/LiveWorked';
import { useClock } from '@/features/attendance/useClock';
import { formatClock, formatTime, greeting } from '@/lib/format';
import { orgDate } from '@/lib/orgTime';
import type { Today } from '@/lib/types';
import { day, fonts, radius, spacing } from '@/theme/theme';
import { DayArc, toMinutes } from './DayArc';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

type Props = {
  name: string;
  organization: string;
  unread: number;
  today?: Today;
  features: string[];
  /** Attendance module on and the user is an employee. */
  attendance: boolean;
  /** Rounded card (tablet left panel) instead of an edge-to-edge band under the status bar. */
  card?: boolean;
  /** Shown instead of the arc when there is no attendance (e.g. HR's team bar). */
  children?: React.ReactNode;
};

/** The top of Home: who you are, what day it is, and your workday as an arc you clock in and out from. */
export function HomeHero({ name, organization, unread, today, features, attendance, card, children }: Props) {
  const insets = useSafeAreaInsets();
  const clock = useClock(features);
  const now = useNow();
  const date = orgDate(now); // the company's calendar day and time (Asia/Kolkata), whatever the phone's own zone
  const worked = liveMinutes(today, now);
  const start = toMinutes(today?.shiftStart, 9 * 60 + 30);
  const end = toMinutes(today?.shiftEnd, 18 * 60 + 30);
  const nowMin = date.getUTCHours() * 60 + date.getUTCMinutes();
  const firstIn = today?.punches.find((p) => p.direction === 'In');
  const dayOff = !!today && (!today.isWorkingDay || !!today.holidayName);

  const status = !today ? '' : today.holidayName ? `Holiday: ${today.holidayName}`
    : !today.isWorkingDay ? 'Day off — enjoy it'
    : today.isClockedIn ? `Working since ${formatTime(firstIn?.at)}`
    : today.punches.length > 0 ? `Clocked out at ${formatTime([...today.punches].reverse().find((p) => p.direction === 'Out')?.at)}`
    : nowMin < start ? `Your shift starts at ${formatClock(today.shiftStart)}` : 'You haven’t clocked in yet';

  const buttonLabel = clock.step === 'locating' ? 'Getting your location…' : clock.step === 'camera' ? 'Taking a selfie…'
    : today?.isClockedIn ? 'Clock out' : 'Clock in';

  return (
    <View style={[styles.hero, card ? styles.heroCard : { paddingTop: insets.top + spacing.md }]}>
      <View style={styles.topRow}>
        <Text style={styles.org} numberOfLines={1}>{organization}</Text>
        <Pressable onPress={() => router.push('/notifications')} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Notifications, ${unread} unread`} style={styles.bell}>
          <Ionicons name="notifications-outline" size={22} color="#FFFFFF" />
          {unread > 0 ? <View style={styles.dot}><Text style={styles.dotText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
        </Pressable>
      </View>
      <Text style={styles.greeting} accessibilityRole="header">{greeting(date.getUTCHours())}{name ? `, ${name}` : ''}</Text>
      <View style={styles.dateRow}>
        <Text style={styles.date}>{weekdays[date.getUTCDay()]}, {date.getUTCDate()} {months[date.getUTCMonth()]}</Text>
        <View style={styles.clockChip}>
          <Ionicons name="time-outline" size={13} color={day.sun} />
          <LiveClock style={styles.clockText} />
        </View>
      </View>

      {attendance ? (
        <>
          <View style={{ marginTop: spacing.xl }}>
            <DayArc startMin={start} endMin={end} nowMin={nowMin} workedMinutes={worked} showSun={!dayOff}>
              <LiveWorked today={today} style={styles.worked} />
              <Text style={styles.workedLabel}>worked today</Text>
            </DayArc>
            <View style={styles.ends}>
              <Text style={styles.endText}>{formatClock(today?.shiftStart) === '—' ? '09:30' : formatClock(today?.shiftStart)}</Text>
              <Text style={styles.endText}>{formatClock(today?.shiftEnd) === '—' ? '18:30' : formatClock(today?.shiftEnd)}</Text>
            </View>
          </View>
          <Text style={styles.status} accessibilityLiveRegion="polite">{status}</Text>
          <Pressable
            onPress={clock.run} disabled={clock.busy || !today}
            accessibilityRole="button" accessibilityLabel={buttonLabel} accessibilityState={{ busy: clock.busy }}
            style={({ pressed }) => [styles.button, today?.isClockedIn ? styles.buttonOut : styles.buttonIn, (pressed || clock.busy) && { opacity: 0.85 }]}
          >
            {clock.step === 'sending' ? <ActivityIndicator color={today?.isClockedIn ? '#FFFFFF' : day.night} /> : (
              <>
                <Ionicons name={today?.isClockedIn ? 'stop-circle-outline' : 'play-circle'} size={22} color={today?.isClockedIn ? '#FFFFFF' : day.night} />
                <Text style={[styles.buttonText, { color: today?.isClockedIn ? '#FFFFFF' : day.night }]}>{buttonLabel}</Text>
              </>
            )}
          </Pressable>
          {features.includes('GPS_ATTENDANCE') ? <Text style={styles.note}>Your location is saved with each clock-in and clock-out</Text> : null}
        </>
      ) : children ? <View style={{ marginTop: spacing.xl }}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: day.night, paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, overflow: 'hidden' },
  // A faint edge keeps the card distinct from the app background in dark mode (invisible on light backgrounds).
  heroCard: { borderRadius: 32, paddingTop: spacing.xl, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  org: { color: 'rgba(255,255,255,0.72)', fontSize: 14, fontWeight: '600', flex: 1 },
  bell: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)' },
  dot: { position: 'absolute', top: 2, right: 0, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: day.sun, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: day.night, fontSize: 10, fontWeight: '800' },
  greeting: { color: '#FFFFFF', fontFamily: fonts.display, fontSize: 30, lineHeight: 36, marginTop: spacing.lg, letterSpacing: -0.5 },
  dateRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: 2 },
  date: { color: 'rgba(255,255,255,0.65)', fontSize: 15 },
  clockChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.08)' },
  clockText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  worked: { color: '#FFFFFF', fontFamily: fonts.display, fontSize: 40, lineHeight: 48, letterSpacing: -0.5 },
  workedLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 13, marginTop: -2 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 6, maxWidth: 420, width: '100%', alignSelf: 'center' },
  endText: { color: 'rgba(255,255,255,0.55)', fontSize: 12, fontWeight: '600' },
  status: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: spacing.lg },
  button: { marginTop: spacing.lg, height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, maxWidth: 420, width: '100%', alignSelf: 'center' },
  buttonIn: { backgroundColor: day.sun },
  buttonOut: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' },
  buttonText: { fontSize: 17, fontWeight: '800' },
  note: { color: 'rgba(255,255,255,0.5)', fontSize: 12, textAlign: 'center', marginTop: spacing.sm },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { IconName } from '@/components/ui';
import { formatDate, initials } from '@/lib/format';
import type { Me } from '@/lib/types';
import { day, fonts, radius, spacing } from '@/theme/theme';

type Action = { icon: IconName; label: string; href: Href; show: boolean };

/** "2y 3m" / "5m" / "New" since the joining date. */
function tenure(joined: string): string {
  const [y, m, d] = joined.slice(0, 10).split('-').map(Number);
  const now = new Date();
  let months = (now.getFullYear() - y) * 12 + (now.getMonth() + 1 - m) - (now.getDate() < d ? 1 : 0);
  if (months < 1) return 'New';
  const years = Math.floor(months / 12);
  months %= 12;
  return years ? `${years}y${months ? ` ${months}m` : ''}` : `${months}m`;
}

/**
 * The top of the More tab: who you are, on the app's brand gradient (the same blue and amber "sun" as the app icon),
 * with your key facts as glass tiles and shortcuts to what people open most.
 */
export function ProfileHero({ me, actions }: { me: Me; actions: Action[] }) {
  const e = me.employee;
  const name = me.user.fullName || '?';
  const subtitle = [e?.designation, e?.department].filter(Boolean).join(' · ') || me.user.email;
  const facts = e ? [
    { icon: 'calendar-outline' as IconName, label: 'Joined', value: formatDate(e.dateOfJoining, { year: true }), hint: tenure(e.dateOfJoining) },
    e.manager ? { icon: 'person-outline' as IconName, label: 'Manager', value: e.manager } : null,
    e.branch ? { icon: 'location-outline' as IconName, label: 'Office', value: e.branch } : null,
  ].filter((f): f is NonNullable<typeof f> => !!f) : [];
  const shortcuts = actions.filter((a) => a.show);

  return (
    <View style={styles.card} accessibilityRole="summary">
      {/* Background: blue → navy gradient, amber glow top-right, faint brand hexagon. */}
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 300">
        <Defs>
          <LinearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#3A74FF" />
            <Stop offset="0.45" stopColor="#1740C8" />
            <Stop offset="1" stopColor="#0B1F3A" />
          </LinearGradient>
          <RadialGradient id="sun" cx="350" cy="40" r="150" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={day.sun} stopOpacity="0.45" />
            <Stop offset="1" stopColor={day.sun} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="300" fill="url(#bg)" />
        <Rect x="0" y="0" width="400" height="300" fill="url(#sun)" />
        <Circle cx="-20" cy="290" r="110" fill="#FFFFFF" opacity="0.05" />
        <Circle cx="380" cy="250" r="60" fill="#FFFFFF" opacity="0.04" />
        <Path d="M372 96 300 54 228 96v84l72 42 72-42" fill="none" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>

      <Pressable onPress={() => router.push('/profile')} disabled={!shortcuts.some((s) => s.href === '/profile')} accessibilityRole="button"
        accessibilityLabel={`${name}, ${subtitle}. Open my details`} style={styles.top}>
        <View style={styles.ring}>
          <View style={styles.avatar}><Text style={styles.initials}>{initials(name)}</Text></View>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
          <View style={styles.chips}>
            <View style={styles.chip}><Ionicons name="business-outline" size={12} color="#FFFFFF" /><Text style={styles.chipText} numberOfLines={1}>{me.organization.name}</Text></View>
            {e ? <View style={[styles.chip, styles.chipSun]}><Text style={[styles.chipText, { color: day.night }]}>{e.code}</Text></View> : null}
          </View>
        </View>
      </Pressable>

      {facts.length ? (
        <View style={styles.facts}>
          {facts.map((f) => (
            <View key={f.label} style={styles.fact}>
              <View style={styles.factHead}><Ionicons name={f.icon} size={12} color="rgba(255,255,255,0.7)" /><Text style={styles.factLabel}>{f.label.toUpperCase()}</Text></View>
              <Text style={styles.factValue} numberOfLines={1}>{f.value}</Text>
              {'hint' in f && f.hint ? <Text style={styles.factHint}>{f.hint}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}

      {shortcuts.length ? (
        <View style={styles.actions}>
          {shortcuts.map((a) => (
            <Pressable key={a.label} onPress={() => router.push(a.href)} accessibilityRole="button" accessibilityLabel={a.label}
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.75, transform: [{ scale: 0.97 }] }]}>
              <View style={styles.actionIcon}><Ionicons name={a.icon} size={20} color={day.night} /></View>
              <Text style={styles.actionText} numberOfLines={1}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const glass = { backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' } as const;

const styles = StyleSheet.create({
  card: { borderRadius: 28, overflow: 'hidden', padding: spacing.lg, gap: spacing.lg, backgroundColor: '#1740C8' },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  ring: { width: 76, height: 76, borderRadius: 38, padding: 3, backgroundColor: day.sun },
  avatar: { flex: 1, borderRadius: 35, backgroundColor: '#0E2A7A', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#1740C8' },
  initials: { color: '#FFFFFF', fontFamily: fonts.display, fontSize: 26 },
  name: { color: '#FFFFFF', fontFamily: fonts.display, fontSize: 24, lineHeight: 29, letterSpacing: -0.3 },
  subtitle: { color: 'rgba(255,255,255,0.78)', fontSize: 14, marginTop: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.sm },
  chip: { ...glass, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3, borderRadius: radius.pill, maxWidth: 200 },
  chipSun: { backgroundColor: day.sun, borderColor: day.sun },
  chipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  facts: { flexDirection: 'row', gap: spacing.sm },
  fact: { ...glass, flex: 1, minWidth: 0, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12 },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  factLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  factValue: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', marginTop: 3 },
  factHint: { color: day.sun, fontSize: 11, fontWeight: '800', marginTop: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, alignItems: 'center', gap: 6 },
  actionIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  actionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});

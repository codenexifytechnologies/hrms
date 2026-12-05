import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ComponentProps, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, Animated, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, type } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { initials as toInitials } from '@/lib/format';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Widest the content gets on tablets / landscape, so lines stay readable. */
export const CONTENT_MAX = 1100;

// ------------------------------------------------------------------------------------------ text

type TVariant = keyof typeof type;
export function T({ v = 'body', muted, color, style, children, numberOfLines, center, onPress, accessibilityRole }: {
  v?: TVariant; muted?: boolean; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; center?: boolean;
  onPress?: () => void; accessibilityRole?: 'header' | 'link' | 'text';
}) {
  const { colors } = useTheme();
  return (
    <Text numberOfLines={numberOfLines} onPress={onPress} accessibilityRole={accessibilityRole ?? (onPress ? 'link' : undefined)} suppressHighlighting
      style={[type[v], { color: color ?? (muted ? colors.textMuted : colors.text) }, center && { textAlign: 'center' }, onPress && { color: color ?? colors.accent, fontWeight: '600' }, style]}>
      {children}
    </Text>
  );
}

// ------------------------------------------------------------------------------------------ layout

/** Scrollable page: safe areas, pull-to-refresh, centred max width on large screens. */
export function Screen({ children, onRefresh, refreshing = false, padded = true, footer, scroll = true }: {
  children: ReactNode; onRefresh?: () => void; refreshing?: boolean; padded?: boolean; footer?: ReactNode; scroll?: boolean;
}) {
  const { colors, sizeClass } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = sizeClass === 'compact' ? spacing.lg : spacing.xxl;
  const inner = <View style={[styles.inner, padded && { padding: pad }, { paddingBottom: (padded ? pad : 0) + insets.bottom + spacing.lg }]}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} /> : undefined}
        >
          {inner}
        </ScrollView>
      ) : inner}
      {footer}
    </View>
  );
}

export function Row({ children, gap = spacing.sm, style, wrap, align = 'center' }: {
  children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean; align?: ViewStyle['alignItems'];
}) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>;
}

/** Responsive grid: 1 column on phones, 2 on large phones / small tablets, 3 on tablets (or a fixed count). */
export function Grid({ children, columns, gap = spacing.md, min = 1 }: { children: ReactNode; columns?: number; gap?: number; min?: number }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const cols = Math.max(min, columns ?? t.columns);
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  const itemWidth = width > 0 ? Math.floor((width - gap * (cols - 1)) / cols) : undefined;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {items.map((child, i) => (
        <View key={i} style={{ width: itemWidth ?? (cols === 1 ? '100%' : `${Math.floor(100 / cols) - 2}%`) }}>{child}</View>
      ))}
    </View>
  );
}

export function Card({ children, style, onPress, padded = true, accent }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; padded?: boolean; accent?: string;
}) {
  const { colors } = useTheme();
  const base: StyleProp<ViewStyle> = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow },
    padded && { padding: spacing.lg },
    accent ? { borderLeftWidth: 4, borderLeftColor: accent } : null,
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [base, pressed && { opacity: 0.85, transform: [{ scale: 0.995 }] }]}>
      {children}
    </Pressable>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: spacing.xl, marginBottom: spacing.sm }}>
      <T v="heading">{children}</T>
      {action}
    </Row>
  );
}

export const Gap = ({ h = spacing.md }: { h?: number }) => <View style={{ height: h }} />;

// ------------------------------------------------------------------------------------------ controls

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export function Button({ title, onPress, kind = 'primary', icon, loading, disabled, full, size = 'md', accessibilityLabel }: {
  title: string; onPress?: () => void; kind?: ButtonKind; icon?: IconName; loading?: boolean; disabled?: boolean; full?: boolean;
  size?: 'sm' | 'md' | 'lg'; accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const palette: Record<ButtonKind, { bg: string; fg: string; border: string }> = {
    primary: { bg: colors.accent, fg: colors.textOnAccent, border: colors.accent },
    secondary: { bg: colors.surface, fg: colors.text, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.accent, border: 'transparent' },
    danger: { bg: colors.dangerSoft, fg: colors.danger, border: 'transparent' },
    success: { bg: colors.success, fg: '#FFFFFF', border: colors.success },
  };
  const p = palette[kind];
  const height = size === 'lg' ? 54 : size === 'sm' ? 36 : 46;
  const off = disabled || loading;
  return (
    <Pressable
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        { height, backgroundColor: p.bg, borderColor: p.border, paddingHorizontal: size === 'sm' ? spacing.md : spacing.lg },
        full && { alignSelf: 'stretch' },
        off && { opacity: 0.55 },
        pressed && !off && { opacity: 0.82 },
      ]}
    >
      {loading ? <ActivityIndicator color={p.fg} /> : (
        <>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 19} color={p.fg} /> : null}
          <Text style={[size === 'sm' ? type.small : type.bodyStrong, { color: p.fg, fontWeight: '700' }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, badge, color }: { icon: IconName; onPress: () => void; label: string; badge?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}>
      <Ionicons name={icon} size={23} color={color ?? colors.text} />
      {badge ? <View style={[styles.dot, { backgroundColor: colors.danger }]}><Text style={styles.dotText}>{badge > 99 ? '99+' : badge}</Text></View> : null}
    </Pressable>
  );
}

/**
 * Autofill off on every text box: the phone's keyboard and password manager never offer saved names, emails, addresses
 * or passwords. Spread after a field's own props, so it wins over any autoComplete/textContentType set on a screen.
 */
export const noAutofill = { autoComplete: 'off', importantForAutofill: 'no', textContentType: 'none' } as const satisfies TextInputProps;

/** The small caps label above a form field; mandatory fields get a red *. */
export function FieldLabel({ label, required, style }: { label: string; required?: boolean; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  return (
    <T v="caption" muted style={style}>
      {label.toUpperCase()}
      {required ? <Text style={{ color: colors.danger, fontWeight: '700' }} accessibilityLabel="required"> *</Text> : null}
    </T>
  );
}

export function Field({ label, required, error, hint, right, style, inputRef, ...input }: TextInputProps & {
  label: string; required?: boolean; error?: string | null; hint?: string; right?: ReactNode; inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const { colors } = useTheme();
  // Every password field gets a show/hide eye, unless the screen supplies its own control on the right.
  const [shown, setShown] = useState(false);
  const eye = !!input.secureTextEntry && right === undefined;
  return (
    <View style={{ gap: spacing.xs, marginBottom: spacing.md }}>
      <FieldLabel label={label} required={required} />
      <View style={[styles.field, { borderColor: error ? colors.danger : colors.border, backgroundColor: colors.surface }]}>
        <TextInput
          ref={inputRef}
          placeholderTextColor={colors.textMuted}
          style={[type.body, { flex: 1, color: colors.text, paddingVertical: Platform.OS === 'web' ? 12 : 10 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object), style]}
          accessibilityLabel={required ? `${label}, required` : label}
          {...input}
          {...(eye ? { secureTextEntry: !shown } : null)}
          {...noAutofill}
        />
        {eye ? (
          <Pressable onPress={() => setShown((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>
            <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        ) : right}
      </View>
      {error ? <T v="small" color={colors.danger}>{error}</T> : hint ? <T v="small" muted>{hint}</T> : null}
    </View>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[styles.segment, on && { backgroundColor: colors.surface, shadowColor: colors.shadow, shadowOpacity: 1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1 }]}>
            <Text style={[type.small, { color: on ? colors.text : colors.textMuted, fontWeight: on ? '700' : '500' }]} numberOfLines={1}>
              {o.label}{o.count ? ` · ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ------------------------------------------------------------------------------------------ display

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';
export function useTone(tone: Tone) {
  const { colors } = useTheme();
  return {
    neutral: { fg: colors.textMuted, bg: colors.surfaceAlt },
    accent: { fg: colors.accent, bg: colors.accentSoft },
    success: { fg: colors.success, bg: colors.successSoft },
    warning: { fg: colors.warning, bg: colors.warningSoft },
    danger: { fg: colors.danger, bg: colors.dangerSoft },
    info: { fg: colors.info, bg: colors.infoSoft },
  }[tone];
}

export function Pill({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const c = useTone(tone);
  return (
    <View style={[styles.pill, { backgroundColor: c.bg }]}>
      {icon ? <Ionicons name={icon} size={12} color={c.fg} /> : null}
      <Text style={[type.caption, { color: c.fg, fontWeight: '700' }]}>{label}</Text>
    </View>
  );
}

export function Avatar({ name, size = 44, color }: { name: string; size?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}
      accessibilityElementsHidden importantForAccessibility="no">
      <Text style={{ color: color ? '#fff' : colors.accent, fontWeight: '800', fontSize: size * 0.36 }}>{toInitials(name)}</Text>
    </View>
  );
}

export function IconBadge({ icon, tone = 'accent', size = 40 }: { icon: IconName; tone?: Tone; size?: number }) {
  const c = useTone(tone);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.32, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.5} color={c.fg} />
    </View>
  );
}

export function ListRow({ title, subtitle, left, right, onPress, chevron = !!onPress, last }: {
  title: string; subtitle?: string | null; left?: ReactNode; right?: ReactNode; onPress?: () => void; chevron?: boolean; last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.listRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, pressed && { backgroundColor: colors.surfaceAlt }]}>
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="bodyStrong" numberOfLines={1}>{title}</T>
        {subtitle ? <T v="small" muted numberOfLines={2}>{subtitle}</T> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

export function Stat({ label, value, icon, tone = 'accent', onPress, hint }: { label: string; value: string | number; icon: IconName; tone?: Tone; onPress?: () => void; hint?: string }) {
  return (
    <Card onPress={onPress} style={{ flex: 1, minWidth: 140 }}>
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1 }}>
          <T v="caption" muted>{label.toUpperCase()}</T>
          <T v="title" style={{ marginTop: spacing.xs }}>{value}</T>
          {hint ? <T v="small" muted>{hint}</T> : null}
        </View>
        <IconBadge icon={icon} tone={tone} size={36} />
      </Row>
    </Card>
  );
}

export function Empty({ icon = 'leaf-outline', title, message, action }: { icon?: IconName; title: string; message?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={40} color={colors.textMuted} />
      <T v="heading" center>{title}</T>
      {message ? <T muted center>{message}</T> : null}
      {action}
    </View>
  );
}

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  return <Empty icon="cloud-offline-outline" title="Couldn’t load this" message={message} action={onRetry ? <Button title="Try again" kind="secondary" icon="refresh" onPress={onRetry} /> : undefined} />;
}

/** Shimmering placeholder blocks while data loads (feels faster than a spinner). */
export function Skeleton({ height = 18, width = '100%', radius: r = 8, style }: { height?: number; width?: ViewStyle['width']; radius?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const [pulse] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.5, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: colors.border, opacity: pulse }, style]} />;
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return (
    <View style={{ gap: spacing.md }} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Card key={i}><Skeleton width="55%" /><Gap h={10} /><Skeleton height={14} width="85%" /><Gap h={6} /><Skeleton height={14} width="40%" /></Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', flexGrow: 1 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
  iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 3, right: 1, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  dotText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 48 },
  segmented: { flexDirection: 'row', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: 3 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 6, borderRadius: radius.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, alignSelf: 'flex-start' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, minHeight: 56 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
});

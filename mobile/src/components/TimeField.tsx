import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, FieldLabel, Row, T } from './ui';

const hours = Array.from({ length: 24 }, (_, i) => i);
const minutes = Array.from({ length: 12 }, (_, i) => i * 5);
const two = (n: number) => String(n).padStart(2, '0');

/**
 * 24-hour time picker that works the same on Android, iOS and web: tap the field, pick the hour, then the minute
 * (5-minute steps). Value is "HH:mm" or "" for none. Shown inline (not a separate window), so it works inside a Sheet.
 */
export function TimeField({ label, value, onChange, placeholder = 'Pick a time', required }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [h, m] = value ? value.split(':').map(Number) : [null, null];
  const pick = (nh: number | null, nm: number | null) => onChange(nh === null ? '' : `${two(nh)}:${two(nm ?? 0)}`);

  return (
    <View style={{ gap: spacing.xs, marginBottom: spacing.md, flex: 1 }}>
      <FieldLabel label={label} required={required} />
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        accessibilityLabel={`${label}: ${value || 'not set'}`}
        style={[styles.field, { borderColor: open ? colors.accent : colors.border, backgroundColor: colors.surface }]}>
        <Ionicons name="time-outline" size={18} color={value ? colors.accent : colors.textMuted} />
        <T v={value ? 'bodyStrong' : 'body'} muted={!value} style={{ flex: 1, fontVariant: ['tabular-nums'] }}>{value || placeholder}</T>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          <T v="caption" muted>HOUR</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {hours.map((x) => (
              <Pressable key={x} onPress={() => pick(x, m)} accessibilityRole="button" accessibilityState={{ selected: x === h }}
                style={[styles.chip, { borderColor: colors.border }, x === h && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <T v="bodyStrong" color={x === h ? colors.textOnAccent : colors.text}>{two(x)}</T>
              </Pressable>
            ))}
          </ScrollView>
          <T v="caption" muted style={{ marginTop: spacing.sm }}>MINUTE</T>
          <View style={styles.wrap}>
            {minutes.map((x) => (
              <Pressable key={x} disabled={h === null} onPress={() => pick(h, x)} accessibilityRole="button" accessibilityState={{ selected: x === m, disabled: h === null }}
                style={[styles.chip, styles.minute, { borderColor: colors.border, opacity: h === null ? 0.4 : 1 }, x === m && h !== null && { backgroundColor: colors.accent, borderColor: colors.accent }]}>
                <T v="bodyStrong" color={x === m && h !== null ? colors.textOnAccent : colors.text}>:{two(x)}</T>
              </Pressable>
            ))}
          </View>
          <Row style={{ justifyContent: 'space-between', marginTop: spacing.sm }}>
            <Button title="Clear" kind="ghost" size="sm" disabled={!value} onPress={() => onChange('')} />
            <Button title="Done" kind="secondary" size="sm" onPress={() => setOpen(false)} />
          </Row>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 48 },
  panel: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
  row: { gap: 6, paddingVertical: 4 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 4 },
  chip: { minWidth: 44, height: 38, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  minute: { width: '14.5%' },
});

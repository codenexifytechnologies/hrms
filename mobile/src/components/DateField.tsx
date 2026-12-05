import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { formatDate, monthName, parseDate, toIsoDate, todayIso } from '@/lib/format';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, FieldLabel, Row, T } from './ui';

const weekdays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

/** Date input with a month calendar, identical on Android, iOS and web. Value is "YYYY-MM-DD". */
export function DateField({ label, value, onChange, min, required }: { label: string; value: string; onChange: (v: string) => void; min?: string; required?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(() => parseDate(value || todayIso()));

  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    return [...Array<null>(offset).fill(null), ...Array.from({ length: count }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  }, [cursor]);

  const today = todayIso();
  const shift = (months: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + months, 1));

  return (
    <View style={{ gap: spacing.xs, marginBottom: spacing.md, flex: 1 }}>
      <FieldLabel label={label} required={required} />
      <Pressable onPress={() => { setCursor(parseDate(value || todayIso())); setOpen(true); }} accessibilityRole="button" accessibilityLabel={`${label}: ${formatDate(value, { weekday: true })}`}
        style={[styles.field, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
        <T style={{ flex: 1 }}>{value ? formatDate(value, { weekday: true }) : 'Choose a date'}</T>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Close" />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <Row style={{ justifyContent: 'space-between', marginBottom: spacing.md }}>
              <Pressable onPress={() => shift(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Previous month"><Ionicons name="chevron-back" size={22} color={colors.text} /></Pressable>
              <T v="heading">{monthName(cursor.getMonth() + 1)} {cursor.getFullYear()}</T>
              <Pressable onPress={() => shift(1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next month"><Ionicons name="chevron-forward" size={22} color={colors.text} /></Pressable>
            </Row>
            <View style={styles.grid}>
              {weekdays.map((d) => <View key={d} style={styles.cell}><T v="caption" muted>{d}</T></View>)}
              {cells.map((d, i) => {
                if (!d) return <View key={`e${i}`} style={styles.cell} />;
                const iso = toIsoDate(d);
                const selected = iso === value;
                const disabled = !!min && iso < min;
                const weekend = d.getDay() === 0 || d.getDay() === 6;
                return (
                  <Pressable key={iso} disabled={disabled} onPress={() => { onChange(iso); setOpen(false); }} style={styles.cell}
                    accessibilityRole="button" accessibilityLabel={formatDate(iso, { weekday: true })} accessibilityState={{ selected, disabled }}>
                    <View style={[styles.day, selected && { backgroundColor: colors.accent }, !selected && iso === today && { borderWidth: 1, borderColor: colors.accent }]}>
                      <T v="bodyStrong" color={selected ? colors.textOnAccent : disabled ? colors.border : weekend ? colors.textMuted : colors.text}>{d.getDate()}</T>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Row style={{ justifyContent: 'space-between', marginTop: spacing.md }}>
              <Button title="Today" kind="ghost" size="sm" disabled={!!min && today < min} onPress={() => { onChange(today); setOpen(false); }} />
              <Button title="Close" kind="secondary" size="sm" onPress={() => setOpen(false)} />
            </Row>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 48 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  sheet: { width: '100%', maxWidth: 380, borderRadius: radius.xl, padding: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});

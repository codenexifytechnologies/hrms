import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FieldLabel, T, noAutofill } from '@/components/ui';
import { radius, spacing, type as typeScale } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

export type Option<V> = { value: V; label: string; hint?: string };

/** Tappable chips for a short list (one choice, or several with `multi`). */
export function Chips<V extends string | number>({ label, options, value, onChange, required }: {
  label?: string; required?: boolean; options: Option<V>[]; value: V | V[] | null; onChange: (v: V) => void;
}) {
  const { colors } = useTheme();
  const isOn = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? <FieldLabel label={label} required={required} style={{ marginBottom: spacing.xs }} /> : null}
      <View style={styles.chips}>
        {options.map((o) => {
          const on = isOn(o.value);
          return (
            <Pressable key={String(o.value)} onPress={() => onChange(o.value)} accessibilityRole={Array.isArray(value) ? 'checkbox' : 'radio'}
              accessibilityState={Array.isArray(value) ? { checked: on } : { selected: on }}
              style={[styles.chip, { borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }]}>
              <T v="small" color={on ? colors.accent : colors.text} style={{ fontWeight: '600' }}>{o.label}</T>
              {o.hint ? <T v="caption" muted>{o.hint}</T> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A field that opens a searchable list (people, categories…): one choice, or several with `multi`. */
export function SelectField<V extends string | number>({ label, options, value, onChange, placeholder = 'Choose…', multi, error, required }: {
  label: string; required?: boolean; options: Option<V>[]; value: V | V[] | null; onChange: (v: V) => void; placeholder?: string; multi?: boolean; error?: string | null;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const chosen = Array.isArray(value) ? options.filter((o) => value.includes(o.value)) : options.filter((o) => o.value === value);
  const shown = useMemo(() => {
    const s = search.trim().toLowerCase();
    return s ? options.filter((o) => o.label.toLowerCase().includes(s) || o.hint?.toLowerCase().includes(s)) : options;
  }, [options, search]);
  const isOn = (v: V) => (Array.isArray(value) ? value.includes(v) : value === v);

  return (
    <View style={{ gap: spacing.xs, marginBottom: spacing.md }}>
      <FieldLabel label={label} required={required} />
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${chosen.map((c) => c.label).join(', ') || placeholder}`}
        style={[styles.field, { borderColor: error ? colors.danger : colors.border, backgroundColor: colors.surface }]}>
        <T numberOfLines={1} color={chosen.length ? colors.text : colors.textMuted} style={{ flex: 1 }}>
          {chosen.length ? chosen.map((c) => c.label).join(', ') : placeholder}
        </T>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>
      {error ? <T v="small" color={colors.danger}>{error}</T> : null}

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.sheetHead}>
            <T v="heading" style={{ flex: 1 }}>{label}</T>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={multi ? 'Done' : 'Close'}>
              <T color={colors.accent} style={{ fontWeight: '700' }}>{multi ? 'Done' : 'Close'}</T>
            </Pressable>
          </View>
          {options.length > 8 ? (
            <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface }]}>
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <TextInput {...noAutofill} value={search} onChangeText={setSearch} placeholder="Search" placeholderTextColor={colors.textMuted}
                style={[typeScale.body, { flex: 1, color: colors.text, paddingVertical: 8 }]} autoCorrect={false} accessibilityLabel="Search" />
            </View>
          ) : null}
          <FlatList
            data={shown}
            keyExtractor={(o) => String(o.value)}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const on = isOn(item.value);
              return (
                <Pressable onPress={() => { onChange(item.value); if (!multi) setOpen(false); }}
                  style={({ pressed }) => [styles.option, { borderColor: colors.border, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' }]}
                  accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={multi ? { checked: on } : { selected: on }}>
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong">{item.label}</T>
                    {item.hint ? <T v="small" muted>{item.hint}</T> : null}
                  </View>
                  {on ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={<T muted center style={{ padding: spacing.xl }}>Nothing matches.</T>}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1.5, minHeight: 40, justifyContent: 'center' },
  field: { minHeight: 46, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: spacing.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, marginBottom: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, minHeight: 52 },
});

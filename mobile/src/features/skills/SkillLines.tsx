import { Pressable, View } from 'react-native';
import { Card, Pill, Row, T } from '@/components/ui';
import type { SkillLine } from '@/lib/selfServiceTypes';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Five tappable level dots (1 Beginner … 5 Expert); tapping the current level clears it. */
export function LevelPicker({ value, onChange, levels, disabled }: { value: number | null; onChange: (level: number) => void; levels: string[]; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Row gap={6}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (value ?? 0) >= n;
        return (
          <Pressable key={n} disabled={disabled} onPress={() => onChange(value === n ? 0 : n)} hitSlop={6}
            accessibilityRole="button" accessibilityLabel={`${levels[n - 1] ?? n}${value === n ? ', selected' : ''}`}
            style={{ width: 30, height: 30, borderRadius: radius.sm, borderWidth: 1.5, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : colors.surface, alignItems: 'center', justifyContent: 'center' }}>
            <T v="caption" color={on ? '#FFFFFF' : colors.textMuted}>{n}</T>
          </Pressable>
        );
      })}
    </Row>
  );
}

/** A skill profile grouped by category, with required level and gap; `edit` picks which level is changed. */
export function SkillLines({ lines, levels, edit, onSet }: {
  lines: SkillLine[]; levels: string[]; edit: 'self' | 'manager' | null; onSet: (skillId: number, level: number) => void;
}) {
  const { colors } = useTheme();
  const groups = [...new Set(lines.map((l) => l.category))];
  return (
    <View style={{ gap: spacing.md }}>
      {groups.map((g) => (
        <View key={g}>
          <T v="caption" muted style={{ marginBottom: spacing.xs }}>{g.toUpperCase()}</T>
          <Card padded={false}>
            {lines.filter((l) => l.category === g).map((l, i, arr) => (
              <View key={l.skillId} style={{ padding: spacing.md, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderColor: colors.border }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="bodyStrong" style={{ flex: 1 }}>{l.skill}</T>
                  {l.gap > 0 ? <Pill label={`Gap ${l.gap}`} tone="warning" /> : l.required ? <Pill label="Meets" tone="success" /> : null}
                </Row>
                <T v="caption" muted style={{ marginBottom: spacing.sm }}>
                  {[l.selfLevel ? `Self: ${levels[l.selfLevel - 1]}` : 'Not rated by self', l.managerLevel ? `Manager: ${levels[l.managerLevel - 1]}` : null,
                    l.required ? `Needed: ${levels[l.required - 1]}` : null].filter(Boolean).join(' · ')}
                </T>
                {edit ? <LevelPicker levels={levels} value={edit === 'self' ? l.selfLevel : l.managerLevel} onChange={(lv) => onSet(l.skillId, lv)} /> : null}
                {l.managerNote ? <T v="small" muted style={{ marginTop: 4 }}>“{l.managerNote}”{l.assessedBy ? ` — ${l.assessedBy}` : ''}</T> : null}
              </View>
            ))}
          </Card>
        </View>
      ))}
    </View>
  );
}

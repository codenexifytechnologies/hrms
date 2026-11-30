import { View } from 'react-native';
import { T } from '@/components/ui';
import type { ProfileChangeRow } from '@/lib/managerTypes';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** "Mobile: 98… → 97…" lines of a profile-correction request. */
export function Changes({ row }: { row: ProfileChangeRow }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
      {row.changes.map((c) => (
        <View key={c.field}>
          <T v="caption" muted>{c.label.toUpperCase()}</T>
          <T v="small"><T v="small" color={colors.textMuted} style={{ textDecorationLine: 'line-through' }}>{c.from || '—'}</T>  →  <T v="small" style={{ fontWeight: '700' }}>{c.to || '—'}</T></T>
        </View>
      ))}
    </View>
  );
}

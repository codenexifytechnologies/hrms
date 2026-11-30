import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { CONTENT_MAX, Row, T } from './ui';

/** Large title for tab screens (they have no navigation header). */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  const { colors, sizeClass } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = sizeClass === 'compact' ? spacing.lg : spacing.xxl;
  return (
    <View style={{ backgroundColor: colors.background, paddingTop: insets.top + spacing.md, paddingHorizontal: pad, paddingBottom: spacing.sm }}>
      <Row style={{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', justifyContent: 'space-between' }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {subtitle ? <T v="small" muted numberOfLines={1}>{subtitle}</T> : null}
          <T v="title" numberOfLines={1} accessibilityRole="header" style={{ fontSize: 26 }}>{title}</T>
        </View>
        {right}
      </Row>
    </View>
  );
}

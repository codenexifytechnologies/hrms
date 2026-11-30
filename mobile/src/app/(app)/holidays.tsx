import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, ErrorView, Grid, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { monthName, parseDate, todayIso } from '@/lib/format';
import { useHolidays } from '@/lib/queries';
import type { Holiday } from '@/lib/types';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Holidays() {
  const { colors } = useTheme();
  const [year, setYear] = useState(new Date().getFullYear());
  const q = useHolidays(year);
  const today = todayIso();
  const list = q.data;
  const byMonth = useMemo(() => {
    const m = new Map<number, Holiday[]>();
    for (const h of list ?? []) {
      const k = parseDate(h.date).getMonth() + 1;
      m.set(k, [...(m.get(k) ?? []), h]);
    }
    return [...m.entries()];
  }, [list]);
  const next = (q.data ?? []).find((h) => h.date >= today);

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Button title={String(year - 1)} kind="secondary" size="sm" icon="chevron-back" onPress={() => setYear(year - 1)} />
        <T v="title">{year}</T>
        <Button title={String(year + 1)} kind="secondary" size="sm" onPress={() => setYear(year + 1)} />
      </Row>
      {q.isLoading ? <View style={{ marginTop: spacing.lg }}><LoadingCards /></View> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : byMonth.length === 0 ? (
        <Empty icon="sunny-outline" title="No holidays listed" message={`HR hasn’t published holidays for ${year} yet.`} />
      ) : (
        <>
          {next && year === new Date().getFullYear() ? (
            <Card style={{ marginTop: spacing.lg, backgroundColor: colors.accentSoft, borderColor: colors.accentSoft }}>
              <T v="caption" color={colors.accent}>NEXT HOLIDAY</T>
              <T v="title" style={{ marginTop: 4 }}>{next.name}</T>
              <T muted>{weekdays[parseDate(next.date).getDay()]}, {parseDate(next.date).getDate()} {monthName(parseDate(next.date).getMonth() + 1)}</T>
            </Card>
          ) : null}
          {byMonth.map(([month, list]) => (
            <View key={month}>
              <SectionTitle>{monthName(month)}</SectionTitle>
              <Grid gap={spacing.sm}>
                {(list ?? []).map((h) => {
                  const d = parseDate(h.date);
                  const past = h.date < today;
                  return (
                    <Card key={h.id} style={past ? { opacity: 0.6 } : undefined}>
                      <Row gap={spacing.md}>
                        <View style={{ width: 50, height: 54, borderRadius: radius.md, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                          <T v="caption" muted>{monthName(month, false).toUpperCase()}</T>
                          <T v="title" style={{ lineHeight: 26 }}>{d.getDate()}</T>
                        </View>
                        <View style={{ flex: 1 }}>
                          <T v="bodyStrong">{h.name}</T>
                          <T v="small" muted>{weekdays[d.getDay()]}{h.branch ? ` · ${h.branch}` : ''}</T>
                        </View>
                        {h.isOptional ? <Pill label="Optional" tone="info" /> : null}
                      </Row>
                    </Card>
                  );
                })}
              </Grid>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

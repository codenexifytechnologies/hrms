import { useState } from 'react';
import { View } from 'react-native';
import { AuthImage } from '@/components/AuthImage';
import { DateField } from '@/components/DateField';
import { Card, Empty, ErrorView, Grid, LoadingCards, Pill, Screen, T } from '@/components/ui';
import { formatTime, todayIso } from '@/lib/format';
import { useSelfies } from '@/lib/hrQueries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Clock-in photos for a day, to check punches were made by the right person. Photos are never cached on the phone. */
export default function Selfies() {
  const { colors } = useTheme();
  const [date, setDate] = useState(todayIso());
  const q = useSelfies(date);
  const punches = q.data?.punches ?? [];
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }}>
        <View style={{ maxWidth: 320 }}><DateField label="Day" value={date} onChange={setDate} /></View>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : punches.length === 0 ? (
          <Empty icon="camera-outline" title="No photos for this day" message="Photos appear when selfie clock-in is on and people punch." />
        ) : (
          <Grid columns={3} min={2} gap={spacing.sm}>
            {punches.map((p) => (
              <Card key={p.punchId} padded={false} style={{ overflow: 'hidden' }}>
                <AuthImage path={`/api/v1/hr/selfies/${p.punchId}`} label={`${p.employeeName}, ${p.direction === 'In' ? 'clock-in' : 'clock-out'}`}
                  style={{ width: '100%', aspectRatio: 3 / 4, backgroundColor: colors.surfaceAlt, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg }} />
                <View style={{ padding: spacing.sm }}>
                  <T v="small" style={{ fontWeight: '700' }} numberOfLines={1}>{p.employeeName}</T>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <T v="caption" muted>{formatTime(p.localTime)}</T>
                    <Pill label={p.direction} tone={p.direction === 'In' ? 'success' : 'neutral'} />
                  </View>
                </View>
              </Card>
            ))}
          </Grid>
        )}
      </View>
    </Screen>
  );
}

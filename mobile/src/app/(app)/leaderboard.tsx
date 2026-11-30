import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { Avatar, Card, Empty, ErrorView, Grid, LoadingCards, Row, Screen, SectionTitle, Stat, T } from '@/components/ui';
import { monthName } from '@/lib/format';
import { useLeaderboard } from '@/lib/selfServiceQueries';
import type { AttendanceScore } from '@/lib/selfServiceTypes';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const medal = ['#E8B931', '#A7B1BE', '#C9814B'];

/** Attendance leaderboard: this month's punctuality points, streaks and badges. */
export default function Leaderboard() {
  const { colors } = useTheme();
  const q = useLeaderboard();
  const d = q.data;

  const row = (s: AttendanceScore, i: number) => (
    <Card key={s.employeeId} accent={i < 3 ? medal[i] : undefined}>
      <Row gap={spacing.md}>
        <T v="heading" style={{ width: 28, textAlign: 'center' }} color={i < 3 ? medal[i] : colors.textMuted}>{i + 1}</T>
        <Avatar name={s.name} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{s.name}</T>
          <T v="caption" muted numberOfLines={1}>{[s.department, `${s.onTimeDays} on time`, s.streak ? `${s.streak}-day streak` : null].filter(Boolean).join(' · ')}</T>
        </View>
        <T v="heading" color={colors.accent}>{s.points}</T>
      </Row>
    </Card>
  );

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
        <>
          <T v="title">{monthName(d.month)} {d.year}</T>
          <T muted>Points for arriving on time; streaks and badges for consistency.</T>
          {d.mine ? (
            <>
              <SectionTitle>You</SectionTitle>
              <Grid columns={3} min={3}>
                <Stat label="Points" value={d.mine.points} icon="trophy-outline" tone="accent" />
                <Stat label="On time" value={d.mine.onTimeDays} icon="time-outline" tone="success" />
                <Stat label="Streak" value={`${d.mine.streak} d`} icon="flame-outline" tone="warning" />
              </Grid>
              {d.mine.badges.length > 0 ? (
                <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
                  {d.mine.badges.map((b) => (
                    <Card key={b.name}>
                      <Row gap={spacing.md}>
                        <Ionicons name="ribbon" size={22} color={colors.warning} />
                        <View style={{ flex: 1 }}><T v="bodyStrong">{b.name}</T><T v="small" muted>{b.description}</T></View>
                      </Row>
                    </Card>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
          <SectionTitle>Top 10</SectionTitle>
          {d.top.length === 0 ? <Empty icon="trophy-outline" title="No scores yet" message="Scores appear once attendance is recorded this month." />
            : <View style={{ gap: spacing.sm }}>{d.top.map(row)}</View>}
        </>
      )}
    </Screen>
  );
}

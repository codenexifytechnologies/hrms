import { View } from 'react-native';
import { ProgressBar } from '@/features/goals/GoalCard';
import { Button, Card, Empty, ErrorView, Grid, LoadingCards, Pill, Row, Screen, SectionTitle, Stat, T } from '@/components/ui';
import { useSubscription } from '@/lib/adminQueries';
import { formatDate, humanize, money } from '@/lib/format';
import { statusTone } from '@/lib/tones';
import { openWebPortal } from '@/lib/webPortal';
import { spacing } from '@/theme/theme';

/** The plan, its dates and limits, and what it includes. Upgrades and renewals stay on the website. */
export default function SubscriptionScreen() {
  const q = useSubscription();
  const s = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={<Button title="Manage on the website" kind="secondary" icon="open-outline" full onPress={() => openWebPortal('/org/subscription')} />}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} />
        : !s ? null : !s.hasSubscription ? <Empty icon="card-outline" title="No subscription yet" message="Choose a plan on the website." /> : (
          <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                <View style={{ flex: 1 }}>
                  <T v="title">{s.planName}</T>
                  <T v="small" muted>{humanize(s.billingCycle)} · {money(s.price)}{s.autoRenew ? ' · renews automatically' : ''}</T>
                </View>
                <Pill label={humanize(s.status)} tone={s.status === 'Active' ? 'success' : s.status === 'Trial' ? 'info' : statusTone(s.status)} />
              </Row>
              <T v="small" style={{ marginTop: spacing.md }}>{formatDate(s.startDate, { year: true })} – {formatDate(s.endDate, { year: true })}</T>
              {s.trialEndsOn ? <T v="small" muted>Trial ends {formatDate(s.trialEndsOn, { year: true })}</T> : null}
              {s.graceEndsOn ? <T v="small" muted>Grace period ends {formatDate(s.graceEndsOn, { year: true })}</T> : null}
            </Card>
            <SectionTitle>Usage</SectionTitle>
            <Card>
              <T v="small">{s.userCount} of {s.limits.maxEmployees} employees</T>
              <ProgressBar value={Math.min(100, (s.userCount / Math.max(1, s.limits.maxEmployees)) * 100)} />
            </Card>
            <Grid columns={2} min={2} gap={spacing.md}>
              <Stat label="Branches allowed" value={s.limits.maxBranches} icon="business-outline" />
              <Stat label="Storage" value={`${s.limits.storageLimitGb} GB`} icon="cloud-outline" tone="info" />
            </Grid>
            {s.features.length ? (
              <>
                <SectionTitle>Included modules</SectionTitle>
                <Card><Row wrap gap={spacing.xs}>{s.features.map((f) => <Pill key={f} label={f} />)}</Row></Card>
              </>
            ) : null}
          </View>
        )}
    </Screen>
  );
}

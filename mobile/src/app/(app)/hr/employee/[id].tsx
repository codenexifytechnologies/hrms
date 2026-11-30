import * as Linking from 'expo-linking';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Avatar, Button, Card, ErrorView, Grid, ListRow, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useHrEmployee } from '@/lib/queries';
import { spacing } from '@/theme/theme';

const tone: Record<string, 'success' | 'info' | 'warning' | 'neutral'> = { Active: 'success', Probation: 'info', NoticePeriod: 'warning' };

function Fact({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <View style={{ paddingVertical: 6 }}>
      <T v="caption" muted>{label.toUpperCase()}</T>
      <T v="bodyStrong">{value}</T>
    </View>
  );
}

export default function EmployeeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useHrEmployee(Number(id));
  const e = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Stack.Screen options={{ title: e?.name ?? 'Employee' }} />
      {q.isLoading ? <LoadingCards /> : q.isError || !e ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <Card>
            <Row gap={spacing.lg}>
              <Avatar name={e.name} size={64} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="title" numberOfLines={1}>{e.name}</T>
                <T muted numberOfLines={1}>{[e.designation, e.department].filter(Boolean).join(' · ') || '—'}</T>
                <Row gap={spacing.sm} style={{ marginTop: spacing.xs }} wrap>
                  <Pill label={humanize(e.status)} tone={tone[e.status] ?? 'neutral'} />
                  <Pill label={e.code} />
                  <Pill label={humanize(e.type)} tone="info" />
                </Row>
              </View>
            </Row>
            <Row gap={spacing.sm} style={{ marginTop: spacing.lg }} wrap>
              <Button title="Email" icon="mail-outline" kind="secondary" size="sm" onPress={() => Linking.openURL(`mailto:${e.workEmail}`)} />
              {e.mobilePhone ? <Button title="Call" icon="call-outline" kind="secondary" size="sm" onPress={() => Linking.openURL(`tel:${e.mobilePhone}`)} /> : null}
            </Row>
          </Card>
          <Grid gap={spacing.lg}>
            <View>
              <SectionTitle>Job</SectionTitle>
              <Card>
                <Fact label="Joined" value={formatDate(e.dateOfJoining)} />
                <Fact label="Probation ends" value={e.probationEndDate ? formatDate(e.probationEndDate) : null} />
                <Fact label="Confirmed" value={e.confirmationDate ? formatDate(e.confirmationDate) : null} />
                <Fact label="Last working day" value={e.dateOfExit ? formatDate(e.dateOfExit) : null} />
                <Fact label="Branch" value={e.branch} />
                <Fact label="Reports to" value={e.manager?.name} />
                <Fact label="Notice period" value={`${e.noticePeriodDays} days`} />
              </Card>
            </View>
            <View>
              <SectionTitle>Contact</SectionTitle>
              <Card>
                <Fact label="Work email" value={e.workEmail} />
                <Fact label="Mobile" value={e.mobilePhone} />
                <Fact label="Personal email" value={e.personalEmail} />
                <Fact label="Date of birth" value={e.dateOfBirth ? formatDate(e.dateOfBirth) : null} />
                <Fact label="Emergency contact" value={e.emergencyContact ? `${e.emergencyContact.name}${e.emergencyContact.relation ? ` (${e.emergencyContact.relation})` : ''}${e.emergencyContact.phone ? ` · ${e.emergencyContact.phone}` : ''}` : null} />
                <Fact label="PAN" value={e.panMasked} />
                <Fact label="Bank account" value={e.bankAccountLast4 ? `•••• ${e.bankAccountLast4}` : null} />
                <Fact label="App login" value={e.hasLogin ? 'Yes' : 'No login'} />
              </Card>
            </View>
          </Grid>
          {e.directReports.length > 0 ? (
            <>
              <SectionTitle>Team · {e.directReports.length}</SectionTitle>
              <Card padded={false}>
                {e.directReports.map((r, i) => (
                  <ListRow key={r.id} title={r.name} subtitle={r.designation} left={<Avatar name={r.name} size={36} />}
                    onPress={() => router.push(`/hr/employee/${r.id}`)} last={i === e.directReports.length - 1} />
                ))}
              </Card>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

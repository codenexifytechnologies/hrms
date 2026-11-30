import { View } from 'react-native';
import { Button, Card, ErrorView, ListRow, LoadingCards, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useCompanyProfile } from '@/lib/adminQueries';
import { openWebPortal } from '@/lib/webPortal';
import { spacing } from '@/theme/theme';

/** Company profile, read-only. Editing it stays on the website. */
export default function CompanyProfileScreen() {
  const q = useCompanyProfile();
  const o = q.data;
  const lines = (pairs: [string, string | null | undefined][]) => pairs.filter(([, v]) => !!v);
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={<Button title="Edit on the website" kind="secondary" icon="open-outline" full onPress={() => openWebPortal('/org/profile')} />}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !o ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Row gap={spacing.md}>
            <View style={{ width: 14, height: 44, borderRadius: 7, backgroundColor: o.brandColor }} />
            <View style={{ flex: 1 }}>
              <T v="title">{o.name}</T>
              <T v="small" muted>{[o.code, o.industry].filter(Boolean).join(' · ')}</T>
            </View>
          </Row>
          {[
            { title: 'Contact', rows: lines([['Email', o.email], ['Phone', o.phone], ['Website', o.website]]) },
            { title: 'Legal', rows: lines([['Legal name', o.legalName], ['GSTIN', o.gstin], ['PAN', o.pan]]) },
            {
              title: 'Address', rows: lines([['Address', o.addressLine], ['City', [o.city, o.state, o.postalCode].filter(Boolean).join(', ')], ['Country', o.country],
                ['Time zone', o.timeZone]]),
            },
            { title: 'Storage', rows: lines([['Used', `${o.storageUsedMb.toLocaleString()} MB`]]) },
          ].filter((s) => s.rows.length).map((s) => (
            <View key={s.title}>
              <SectionTitle>{s.title}</SectionTitle>
              <Card padded={false}>
                {s.rows.map(([k, v], i) => <ListRow key={k} title={v!} subtitle={k} last={i === s.rows.length - 1} />)}
              </Card>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

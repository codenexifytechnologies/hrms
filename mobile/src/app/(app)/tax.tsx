import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Button, Card, ErrorView, Grid, LoadingCards, Pill, Row, Screen, SectionTitle, Segmented, T, Field } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { money } from '@/lib/format';
import { useSaveTax, useTax } from '@/lib/selfServiceQueries';
import type { Declaration, TaxInfo, TaxRegime } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Amounts = Omit<Declaration, 'regime' | 'metroCity'>;
const fields: { key: keyof Amounts; label: string; hint?: string; oldOnly?: boolean }[] = [
  { key: 'section80C', label: '80C investments', hint: 'PPF, ELSS, LIC, tuition fees… (up to ₹1,50,000)', oldOnly: true },
  { key: 'section80D', label: '80D medical insurance', oldOnly: true },
  { key: 'section80CCD1B', label: '80CCD(1B) NPS', hint: 'Up to ₹50,000', oldOnly: true },
  { key: 'homeLoanInterest', label: 'Home-loan interest (24b)', oldOnly: true },
  { key: 'otherDeductions', label: 'Other deductions', oldOnly: true },
  { key: 'monthlyRentPaid', label: 'Monthly rent paid', hint: 'For HRA exemption', oldOnly: true },
  { key: 'previousEmployerIncome', label: 'Income from previous employer (this FY)' },
  { key: 'previousEmployerTds', label: 'TDS by previous employer' },
];

function Form({ info }: { info: TaxInfo }) {
  const { colors } = useTheme();
  const save = useSaveTax();
  const run = useRun();
  const d = info.declaration;
  const [regime, setRegime] = useState<TaxRegime>(d.regime);
  const [metro, setMetro] = useState(d.metroCity);
  const [values, setValues] = useState<Record<keyof Amounts, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, d[f.key] ? String(d[f.key]) : ''])) as Record<keyof Amounts, string>);
  const locked = info.status === 'Approved';

  const submit = (final: boolean) => run(() => save.mutateAsync({
    regime, metroCity: metro, submit: final,
    ...(Object.fromEntries(fields.map((f) => [f.key, parseAmount(values[f.key]) ?? 0])) as Amounts),
  }), final ? 'Declaration submitted. TDS follows it from the next payroll.' : 'Draft saved.');

  return (
    <>
      <SectionTitle>Your declaration</SectionTitle>
      <Card>
        <T v="caption" muted style={{ marginBottom: spacing.xs }}>TAX REGIME</T>
        <Segmented<TaxRegime> value={regime} onChange={setRegime} options={[{ value: 'New', label: 'New regime' }, { value: 'Old', label: 'Old regime' }]} />
        <T v="small" muted style={{ marginTop: spacing.sm, marginBottom: spacing.lg }}>
          {regime === 'New' ? 'Lower slab rates, few deductions. Investment proofs aren’t needed.' : 'Higher rates, but 80C, 80D, HRA and home-loan interest reduce your taxable income.'}
        </T>
        {fields.filter((f) => regime === 'Old' || !f.oldOnly).map((f) => (
          <Field key={f.key} label={`${f.label} (₹)`} hint={f.hint} value={values[f.key]} editable={!locked} keyboardType="numeric"
            onChangeText={(t) => setValues((v) => ({ ...v, [f.key]: t }))} placeholder="0" />
        ))}
        {regime === 'Old' ? (
          <Row style={{ justifyContent: 'space-between', marginBottom: spacing.lg }}>
            <T>I live in a metro city</T>
            <Switch value={metro} onValueChange={setMetro} disabled={locked} trackColor={{ true: colors.accent }} accessibilityLabel="Living in a metro city" />
          </Row>
        ) : null}
        {locked ? <T v="small" muted>HR approved this declaration{info.reviewedBy ? ` (${info.reviewedBy})` : ''}. Ask HR to reopen it to make changes.</T> : (
          <View style={{ gap: spacing.sm }}>
            <Button title="Submit declaration" icon="send" full loading={save.isPending && save.variables?.submit} onPress={() => submit(true)} />
            <Button title="Save draft" kind="secondary" full loading={save.isPending && !save.variables?.submit} onPress={() => submit(false)} />
          </View>
        )}
      </Card>
    </>
  );
}

/** My income-tax declaration (regime and deductions), an estimate under both regimes, and Form 16. */
export default function Tax() {
  const q = useTax();
  const run = useRun();
  const info = q.data;
  const best = info?.estimates.length ? info.estimates.reduce((a, b) => (a.computation.totalTax <= b.computation.totalTax ? a : b)) : null;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !info ? null : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="title">FY {info.financialYear}-{String(info.financialYear + 1).slice(2)}</T>
            <Pill label={info.status ?? 'Not declared'} tone={statusTone(info.status)} />
          </Row>
          {info.estimates.length > 0 ? (
            <>
              <SectionTitle>Estimated tax this year</SectionTitle>
              <Grid columns={2} min={2}>
                {info.estimates.map((e) => (
                  <Card key={e.regime}>
                    <T v="caption" muted>{e.regime.toUpperCase()} REGIME{best?.regime === e.regime ? ' · LOWER' : ''}</T>
                    <T v="title" style={{ marginTop: 2 }}>{money(e.computation.totalTax)}</T>
                    <T v="caption" muted>Taxable {money(e.computation.taxableIncome)}</T>
                  </Card>
                ))}
              </Grid>
              <T v="caption" muted style={{ marginTop: spacing.xs }}>Based on your current salary and this declaration. Guidance only.</T>
            </>
          ) : null}
          <Form key={`${info.financialYear}-${info.status}`} info={info} />
          {info.form16Years.length > 0 ? (
            <>
              <SectionTitle>Form 16</SectionTitle>
              <Card>
                <View style={{ gap: spacing.sm }}>
                  {info.form16Years.map((y) => (
                    <Button key={y} title={`Form 16 Part B · FY ${y}-${String(y + 1).slice(2)}`} kind="secondary" icon="download-outline" full
                      onPress={() => run(() => openFile(`/api/v1/me/tax/form16/${y}`))} />
                  ))}
                </View>
              </Card>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

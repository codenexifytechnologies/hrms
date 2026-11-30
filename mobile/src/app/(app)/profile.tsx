import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { useFeedback } from '@/components/Feedback';
import { Button, ErrorView, Field, LoadingCards, Pill, Screen, SectionTitle, T, useTone, type IconName, type Tone } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { Appear } from '@/features/leave/LeaveTiles';
import { ProfileHero } from '@/features/profile/ProfileHero';
import { Changes } from '@/features/profile/Changes';
import { timeAgo } from '@/lib/format';
import type { ProfileFields, ProfileHome } from '@/lib/managerTypes';
import { useCancelProfileChange, useProfile, useSubmitProfileChange } from '@/lib/managerQueries';
import { useMe } from '@/lib/queries';
import { statusTone } from '@/lib/tones';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const marital = ['Single', 'Married', 'Divorced', 'Widowed'].map((m) => ({ value: m, label: m }));
const blood = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => ({ value: b, label: b }));
const empty: ProfileFields = {
  mobilePhone: null, personalEmail: null, currentAddress: null, permanentAddress: null, maritalStatus: null, bloodGroup: null,
  emergencyContactName: null, emergencyContactRelation: null, emergencyContactPhone: null,
};
const keys = Object.keys(empty) as (keyof ProfileFields)[];

/** A titled card with a coloured icon, used for each group of details. */
function Section({ icon, tone, title, children, index }: { icon: IconName; tone: Tone; title: string; children: ReactNode; index: number }) {
  const { colors } = useTheme();
  const t = useTone(tone);
  return (
    <Appear index={index}>
      <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
        <View style={styles.sectionHead}>
          <View style={[styles.sectionIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>
          <T v="bodyStrong">{title}</T>
        </View>
        {children}
      </View>
    </Appear>
  );
}

/** One label + value line; empty values say so instead of leaving a gap. */
function Item({ label, value, right, last }: { label: string; value: string | null | undefined; right?: ReactNode; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.item, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v="caption" muted>{label.toUpperCase()}</T>
        {value ? <T>{value}</T> : <T muted style={{ fontStyle: 'italic' }}>Not added</T>}
      </View>
      {right}
    </View>
  );
}

function View_({ f }: { f: ProfileFields }) {
  const { colors } = useTheme();
  const call = (n: string) => Linking.openURL(`tel:${n.replace(/\s/g, '')}`);
  const sameAddress = !!f.currentAddress && f.currentAddress.trim() === (f.permanentAddress ?? '').trim();
  return (
    <View style={{ gap: spacing.md }}>
      <Section icon="call-outline" tone="accent" title="Contact" index={0}>
        <Item label="Mobile" value={f.mobilePhone} />
        <Item label="Personal email" value={f.personalEmail} last />
      </Section>
      <Section icon="home-outline" tone="success" title="Address" index={1}>
        <Item label="Current address" value={f.currentAddress} />
        <Item label="Permanent address" value={sameAddress ? 'Same as current address' : f.permanentAddress} last />
      </Section>
      <Section icon="person-outline" tone="info" title="Personal" index={2}>
        <View style={styles.personal}>
          <View style={{ flex: 1 }}>
            <T v="caption" muted>MARITAL STATUS</T>
            {f.maritalStatus ? <T>{f.maritalStatus}</T> : <T muted style={{ fontStyle: 'italic' }}>Not added</T>}
          </View>
          <View style={{ alignItems: 'center' }}>
            <T v="caption" muted>BLOOD GROUP</T>
            <View style={[styles.blood, { backgroundColor: f.bloodGroup ? colors.dangerSoft : colors.surfaceAlt }]}>
              <Ionicons name="water" size={14} color={f.bloodGroup ? colors.danger : colors.textMuted} />
              <Text style={[styles.bloodText, { color: f.bloodGroup ? colors.danger : colors.textMuted }]}>{f.bloodGroup ?? '—'}</Text>
            </View>
          </View>
        </View>
      </Section>
      <Section icon="medkit-outline" tone="danger" title="Emergency contact" index={3}>
        <Item label="Name" value={[f.emergencyContactName, f.emergencyContactRelation && `(${f.emergencyContactRelation})`].filter(Boolean).join(' ') || null} />
        <Item label="Phone" value={f.emergencyContactPhone} last
          right={f.emergencyContactPhone ? (
            <Pressable onPress={() => call(f.emergencyContactPhone!)} accessibilityRole="button" accessibilityLabel={`Call ${f.emergencyContactName ?? 'emergency contact'}`}
              style={({ pressed }) => [styles.callBtn, { backgroundColor: colors.successSoft }, pressed && { opacity: 0.7 }]}>
              <Ionicons name="call" size={16} color={colors.success} />
              <Text style={{ color: colors.success, fontWeight: '800', fontSize: 13 }}>Call</Text>
            </Pressable>
          ) : null} />
      </Section>
    </View>
  );
}

function Form({ start, onDone }: { start: ProfileFields; onDone: () => void }) {
  const { colors } = useTheme();
  const submit = useSubmitProfileChange();
  const run = useRun();
  const [v, setV] = useState<ProfileFields>({ ...start, note: '' });
  const set = (p: Partial<ProfileFields>) => setV((x) => ({ ...x, ...p }));
  const changedCount = keys.filter((k) => (v[k] ?? '') !== (start[k] ?? '')).length;
  const field = (key: keyof ProfileFields, label: string, extra: object = {}) => {
    const changed = key !== 'note' && (v[key] ?? '') !== (start[key] ?? '');
    return (
      <Field label={changed ? `${label} · changed` : label} value={(v[key] as string | null) ?? ''} onChangeText={(t) => set({ [key]: t })}
        style={changed ? { borderColor: colors.accent } : undefined} {...extra} />
    );
  };
  return (
    <View style={{ gap: spacing.md }}>
      <Section icon="call-outline" tone="accent" title="Contact" index={0}>
        {field('mobilePhone', 'Mobile', { keyboardType: 'phone-pad', maxLength: 20 })}
        {field('personalEmail', 'Personal email', { keyboardType: 'email-address', autoCapitalize: 'none', maxLength: 200 })}
      </Section>
      <Section icon="home-outline" tone="success" title="Address" index={1}>
        {field('currentAddress', 'Current address', { multiline: true, maxLength: 500 })}
        {field('permanentAddress', 'Permanent address', { multiline: true, maxLength: 500 })}
        <Button title="Same as current address" kind="ghost" size="sm" icon="copy-outline" disabled={!v.currentAddress}
          onPress={() => set({ permanentAddress: v.currentAddress })} />
      </Section>
      <Section icon="person-outline" tone="info" title="Personal" index={2}>
        <Chips label="Marital status" options={marital} value={v.maritalStatus ?? null} onChange={(m) => set({ maritalStatus: m as ProfileFields['maritalStatus'] })} />
        <Chips label="Blood group" options={blood} value={v.bloodGroup ?? null} onChange={(b) => set({ bloodGroup: b })} />
      </Section>
      <Section icon="medkit-outline" tone="danger" title="Emergency contact" index={3}>
        {field('emergencyContactName', 'Name', { maxLength: 150 })}
        {field('emergencyContactRelation', 'Relation', { maxLength: 50 })}
        {field('emergencyContactPhone', 'Phone', { keyboardType: 'phone-pad', maxLength: 20 })}
      </Section>
      {field('note', 'Note for HR (optional)', { maxLength: 500 })}
      <Button title={changedCount ? `Send ${changedCount} change${changedCount === 1 ? '' : 's'} to HR` : 'Change something to send'} icon="send" full size="lg"
        loading={submit.isPending} disabled={!changedCount}
        onPress={async () => {
          if (await run(() => submit.mutateAsync({ ...v, note: v.note?.trim() || null }), 'Sent to HR. Your details change once they approve.') !== undefined) onDone();
        }} />
      <Button title="Cancel" kind="ghost" full onPress={onDone} />
    </View>
  );
}

/** My personal details: see them at a glance, and ask HR to correct them (bank, PAN and job details stay with HR). */
export default function Profile() {
  const { colors } = useTheme();
  const q = useProfile();
  const me = useMe();
  const cancel = useCancelProfileChange();
  const run = useRun();
  const { confirm } = useFeedback();
  const [editing, setEditing] = useState(false);
  const h: ProfileHome | undefined = q.data;
  const pending = h?.history.find((r) => r.status === 'Pending');

  return (
    <Screen onRefresh={() => { void q.refetch(); void me.refetch(); }} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', gap: spacing.md }}>
        {me.data ? <ProfileHero me={me.data} actions={[]} /> : null}
        {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !h ? null : (
          <>
            {pending ? (
              <View style={[styles.banner, { backgroundColor: colors.warningSoft }]}>
                <Ionicons name="hourglass-outline" size={18} color={colors.warning} />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong" color={colors.warning}>Waiting for HR</T>
                  <T v="small" color={colors.warning}>You asked to change {pending.changes.map((c) => c.label.toLowerCase()).join(', ')} {timeAgo(pending.requestedAtUtc)}.</T>
                </View>
              </View>
            ) : null}

            {editing ? (
              <Form key={h.history.map((x) => `${x.id}${x.status}`).join()} start={h.current ?? empty} onDone={() => setEditing(false)} />
            ) : (
              <>
                <View_ f={h.current ?? empty} />
                <Button title="Edit my details" icon="create-outline" full size="lg" disabled={!!pending} onPress={() => setEditing(true)} />
                <T v="caption" muted center>{pending ? 'Cancel the waiting request below to send a new one.' : 'Changes go to HR for approval. Bank, PAN and job details are changed by HR.'}</T>
              </>
            )}

            {h.history.length ? (
              <>
                <SectionTitle>Your requests</SectionTitle>
                <View>
                  {h.history.map((r, i) => (
                    <Appear key={r.id} index={i}>
                      <View style={styles.timelineRow}>
                        <View style={styles.rail}>
                          <Dot tone={statusTone(r.status)} />
                          {i < h.history.length - 1 ? <View style={[styles.railLine, { backgroundColor: colors.border }]} /> : null}
                        </View>
                        <View style={[styles.request, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                          <View style={styles.requestHead}>
                            <T v="small" muted>{timeAgo(r.requestedAtUtc)}</T>
                            <Pill label={r.status} tone={statusTone(r.status)} />
                          </View>
                          <Changes row={r} />
                          {r.decisionNotes ? <T v="small" style={{ marginTop: spacing.sm }}>HR: “{r.decisionNotes}”</T> : null}
                          {r.status === 'Pending' ? <Button title="Cancel request" kind="ghost" size="sm" onPress={async () => {
                            if (await confirm({ title: 'Cancel this request?', confirm: 'Cancel request', cancel: 'Keep it', danger: true })) await run(() => cancel.mutateAsync(r.id), 'Request cancelled.');
                          }} /> : null}
                        </View>
                      </View>
                    </Appear>
                  ))}
                </View>
              </>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}

function Dot({ tone }: { tone: Tone }) {
  const t = useTone(tone);
  return <View style={[styles.dot, { backgroundColor: t.fg, borderColor: t.bg }]} />;
}

const styles = StyleSheet.create({
  section: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  sectionIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  personal: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  blood: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, marginTop: 4 },
  bloodText: { fontSize: 15, fontWeight: '900' },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.pill },
  banner: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  timelineRow: { flexDirection: 'row', gap: spacing.sm },
  rail: { width: 16, alignItems: 'center' },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, marginTop: 16 },
  railLine: { width: 2, flex: 1, marginTop: 2 },
  request: { flex: 1, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, marginBottom: spacing.sm },
  requestHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});

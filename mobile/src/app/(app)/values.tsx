import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { useFeedback } from '@/components/Feedback';
import { Avatar, Button, Card, Empty, ErrorView, Field, LoadingCards, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { timeAgo } from '@/lib/format';
import { useRemoveShoutout, useShoutout, useValues } from '@/lib/selfServiceQueries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** What the company stands for, and public shout-outs recognising colleagues for living a value. */
export default function Values() {
  const { colors } = useTheme();
  const [filter, setFilter] = useState<number | null>(null);
  const q = useValues(filter);
  const shout = useShoutout();
  const remove = useRemoveShoutout();
  const run = useRun();
  const { confirm } = useFeedback();
  const [to, setTo] = useState<number | null>(null);
  const [valueId, setValueId] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const d = q.data;
  // Say what is still missing instead of leaving the button greyed out with no reason.
  const postHint = !to ? 'Choose who you want to recognise.' : !valueId ? 'Pick the value they lived.'
    : message.trim().length < 5 ? 'Write a few words on what they did (at least 5 characters).' : null;

  const post = async () => {
    if (!to || !valueId) return;
    if (await run(() => shout.mutateAsync({ toEmployeeId: to, coreValueId: valueId, message: message.trim() }), 'Shout-out posted. Thanks for recognising a colleague!')) {
      setTo(null); setMessage('');
    }
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {d.values.map((v) => (
              <Pressable key={v.id} onPress={() => setFilter(filter === v.id ? null : v.id)} accessibilityRole="button" accessibilityState={{ selected: filter === v.id }}
                style={{ width: 200, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1.5, borderColor: filter === v.id ? colors.accent : colors.border, backgroundColor: colors.surface }}>
                <T v="bodyStrong">{v.name}</T>
                {v.description ? <T v="small" muted numberOfLines={3}>{v.description}</T> : null}
                <T v="caption" color={colors.accent} style={{ marginTop: 4 }}>{v.recentShoutouts} shout-out{v.recentShoutouts === 1 ? '' : 's'} · 90 days</T>
              </Pressable>
            ))}
          </ScrollView>

          {d.me && d.values.length === 0 ? (
            <>
              <SectionTitle>Recognise a colleague</SectionTitle>
              <Empty icon="sparkles-outline" title="No company values yet"
                message={d.isHr
                  ? 'Shout-outs are given for living a company value. Add your values on the web portal (admin portal → Core values), then post here.'
                  : 'Shout-outs are given for living a company value, and your HR team hasn’t set them up yet. Ask HR to add them on the web portal.'} />
            </>
          ) : d.me ? (
            <>
              <SectionTitle>Recognise a colleague</SectionTitle>
              <Card>
                <SelectField required label="Who" value={to} onChange={setTo} options={d.colleagues.map((c) => ({ value: c.id, label: c.name }))} placeholder="Choose a colleague" />
                <Chips required label="For living" options={d.values.map((v) => ({ value: v.id, label: v.name }))} value={valueId} onChange={setValueId} />
                <Field required label="What they did" value={message} onChangeText={setMessage} multiline numberOfLines={3} maxLength={1000}
                  style={{ minHeight: 80, textAlignVertical: 'top' }} placeholder="Be specific: what happened and why it mattered." />
                {d.colleagues.length === 0 ? <T v="small" muted style={{ marginBottom: spacing.sm }}>There are no other active colleagues to recognise yet.</T>
                  : postHint ? <T v="small" muted style={{ marginBottom: spacing.sm }}>{postHint}</T> : null}
                <Button title="Post shout-out" icon="megaphone-outline" full loading={shout.isPending} disabled={!!postHint} onPress={post} />
              </Card>
            </>
          ) : null}

          {d.top.length ? (
            <>
              <SectionTitle>Most recognised · 90 days</SectionTitle>
              <Card padded={false}>
                {d.top.map((p, i) => (
                  <Row key={p.employeeId} gap={spacing.md} style={{ padding: spacing.md, borderBottomWidth: i === d.top.length - 1 ? 0 : 1, borderColor: colors.border }}>
                    <Avatar name={p.name} size={34} />
                    <T v="bodyStrong" style={{ flex: 1 }}>{p.name}</T>
                    <T v="bodyStrong" color={colors.accent}>{p.count}</T>
                  </Row>
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle>{filter ? `Shout-outs · ${d.values.find((v) => v.id === filter)?.name ?? ''}` : 'Latest shout-outs'}</SectionTitle>
          {d.feed.length === 0 ? <Empty icon="sparkles-outline" title="No shout-outs yet" message="Be the first to recognise someone." /> : (
            <View style={{ gap: spacing.sm }}>
              {d.feed.map((s) => (
                <Card key={s.id}>
                  <Row gap={spacing.md} align="flex-start">
                    <Avatar name={s.toName} size={40} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <T v="bodyStrong">{s.toName}</T>
                      <T v="caption" color={colors.accent}>{s.valueName} · from {s.fromName} · {timeAgo(s.atUtc)}</T>
                      <T style={{ marginTop: 4 }}>{s.message}</T>
                    </View>
                  </Row>
                  {s.fromId === d.me || d.isHr ? (
                    <Pressable onPress={async () => { if (await confirm({ title: 'Remove this shout-out?', confirm: 'Remove', danger: true })) await run(() => remove.mutateAsync(s.id), 'Shout-out removed.'); }}
                      style={{ alignSelf: 'flex-end', marginTop: spacing.xs }} accessibilityRole="button" hitSlop={8}>
                      <T v="small" color={colors.danger}>Remove</T>
                    </Pressable>
                  ) : null}
                </Card>
              ))}
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}

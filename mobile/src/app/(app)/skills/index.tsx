import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SelectField } from '@/components/Choice';
import { Card, Empty, ErrorView, ListRow, LoadingCards, Screen, SectionTitle, T, Avatar } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { SkillLines } from '@/features/skills/SkillLines';
import { useSetSkillLevel, useSkills } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

/** My skills (self-rating 1–5) against what my job title needs; managers open their team members from here. */
export default function Skills() {
  const q = useSkills();
  const set = useSetSkillLevel();
  const run = useRun();
  const [add, setAdd] = useState<number | null>(null);
  const d = q.data;
  const lines = d?.profile?.lines ?? [];
  const rated = new Set(lines.map((l) => l.skillId));

  const setLevel = (skillId: number, level: number) => run(() => set.mutateAsync({ skillId, level }), level === 0 ? 'Removed.' : 'Saved.');

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {d.profile?.designation ? <T muted>Skills for <T v="bodyStrong">{d.profile.designation}</T> and any others you add.</T> : null}
          <T v="caption" muted style={{ marginTop: 4, marginBottom: spacing.md }}>Levels: {d.levels.map((l, i) => `${i + 1} ${l}`).join(' · ')}</T>
          {lines.length ? <SkillLines lines={lines} levels={d.levels} edit="self" onSet={setLevel} />
            : <Empty icon="construct-outline" title="No skills yet" message="Add the skills you have and rate yourself." />}
          {d.catalog.some((s) => !rated.has(s.id)) ? (
            <Card style={{ marginTop: spacing.lg }}>
              <SelectField label="Add a skill" value={add} placeholder="Choose a skill"
                onChange={async (id) => { setAdd(null); await setLevel(id, 1); }}
                options={d.catalog.filter((s) => !rated.has(s.id)).map((s) => ({ value: s.id, label: s.name, hint: s.category }))} />
              <T v="caption" muted>Added at level 1 — then set your real level above.</T>
            </Card>
          ) : null}
          {d.team.length ? (
            <>
              <SectionTitle>My team</SectionTitle>
              <Card padded={false}>
                {d.team.map((p, i) => (
                  <ListRow key={p.id} title={p.name} left={<Avatar name={p.name} size={36} />} last={i === d.team.length - 1}
                    onPress={() => router.push({ pathname: '/skills/[employeeId]', params: { employeeId: String(p.id) } })} />
                ))}
              </Card>
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

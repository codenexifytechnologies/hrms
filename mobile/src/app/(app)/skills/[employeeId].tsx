import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Empty, ErrorView, LoadingCards, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { SkillLines } from '@/features/skills/SkillLines';
import { useAssessSkill, useSkillPerson, useSkills } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

/** A team member's skills: their self-rating and my assessment as their manager. */
export default function PersonSkills() {
  const { employeeId } = useLocalSearchParams<{ employeeId: string }>();
  const q = useSkillPerson(Number(employeeId));
  const levels = useSkills().data?.levels ?? ['Beginner', 'Elementary', 'Intermediate', 'Advanced', 'Expert'];
  const assess = useAssessSkill();
  const run = useRun();
  const p = q.data;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !p ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <T v="title">{p.employeeName}</T>
          {p.designation ? <T muted style={{ marginBottom: spacing.md }}>{p.designation}</T> : null}
          {p.lines.length === 0 ? <Empty icon="construct-outline" title="No skills recorded" /> : (
            <SkillLines lines={p.lines} levels={levels} edit={p.canAssess ? 'manager' : null}
              onSet={(skillId, level) => run(() => assess.mutateAsync({ employeeId: p.employeeId, skillId, level }), level === 0 ? 'Assessment cleared.' : 'Assessment saved.')} />
          )}
        </View>
      )}
    </Screen>
  );
}

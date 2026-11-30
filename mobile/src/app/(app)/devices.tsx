import { useFeedback } from '@/components/Feedback';
import { Button, Card, Empty, ErrorView, IconBadge, ListRow, LoadingCards, Pill, Screen, T } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { useRevokeSession, useSessions } from '@/lib/queries';
import { spacing } from '@/theme/theme';

/** Phones and tablets signed in to this account; sign out a lost or old one. */
export default function Devices() {
  const q = useSessions();
  const revoke = useRevokeSession();
  const { confirm, toast } = useFeedback();
  const items = q.data ?? [];

  const signOut = async (id: number, name: string) => {
    if (!(await confirm({ title: `Sign out ${name}?`, message: 'That device will need the password to sign in again.', confirm: 'Sign out', danger: true }))) return;
    revoke.mutate(id, { onSuccess: () => toast(`${name} signed out.`), onError: (e) => toast(e.message, 'error') });
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <T muted style={{ marginBottom: spacing.lg }}>Devices signed in to the app with your account. Changing your password signs out all of them.</T>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : items.length === 0 ? (
        <Empty icon="phone-portrait-outline" title="No app sessions" message="This list shows phones and tablets using the mobile app." />
      ) : (
        <Card padded={false}>
          {items.map((d, i) => {
            const name = d.deviceName ?? `${d.platform ?? 'Unknown'} device`;
            return (
              <ListRow key={d.id} title={name} subtitle={`${d.platform ?? ''}${d.platform ? ' · ' : ''}last used ${timeAgo(d.lastUsedAtUtc)} · signed in ${timeAgo(d.createdAtUtc)}`}
                left={<IconBadge icon={d.platform === 'ios' ? 'logo-apple' : d.platform === 'android' ? 'logo-android' : 'globe-outline'} tone={d.isCurrent ? 'accent' : 'neutral'} size={38} />}
                right={d.isCurrent ? <Pill label="This device" tone="accent" /> : <Button title="Sign out" kind="danger" size="sm" onPress={() => signOut(d.id, name)} />}
                last={i === items.length - 1} />
            );
          })}
        </Card>
      )}
    </Screen>
  );
}

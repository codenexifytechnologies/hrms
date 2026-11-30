import { Stack, router } from 'expo-router';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, Empty, ErrorView, IconBadge, ListRow, LoadingCards, Screen, T } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { appRoute } from '@/lib/notificationRoutes';
import { useNotifications, useReadAll, useReadNotification } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';

export default function Notifications() {
  const { colors } = useTheme();
  const q = useNotifications();
  const read = useReadNotification();
  const readAll = useReadAll();
  const { toast } = useFeedback();
  const items = q.data?.items ?? [];

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Stack.Screen options={{
        headerRight: () => (q.data?.unread ?? 0) > 0
          ? <Button title="Mark all read" kind="ghost" size="sm" loading={readAll.isPending} onPress={() => readAll.mutate(undefined, { onSuccess: () => toast('All caught up.') })} />
          : null,
      }} />
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : items.length === 0 ? (
        <Empty icon="notifications-off-outline" title="No notifications" message="Approvals, reminders and announcements show up here." />
      ) : (
        <Card padded={false}>
          {items.map((n, i) => {
            const target = appRoute(n.link);
            return (
              <View key={n.id} style={!n.isRead ? { backgroundColor: colors.accentSoft } : undefined}>
                <ListRow
                  title={n.title}
                  subtitle={`${n.message}\n${timeAgo(n.createdAtUtc)}`}
                  left={<IconBadge icon={n.isRead ? 'notifications-outline' : 'notifications'} tone={n.isRead ? 'neutral' : 'accent'} size={36} />}
                  right={!n.isRead ? <T v="caption" color={colors.accent}>●</T> : undefined}
                  chevron={!!target}
                  onPress={() => {
                    if (!n.isRead) read.mutate(n.id);
                    if (target) router.push(target);
                  }}
                  last={i === items.length - 1}
                />
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFeedback } from '@/components/Feedback';
import { Avatar, Button, Card, CONTENT_MAX, Empty, ErrorView, Field, LoadingCards, Pill, Row, T } from '@/components/ui';
import { timeAgo } from '@/lib/format';
import { useLike, usePost, useVote, useWall } from '@/lib/queries';
import type { WallPost } from '@/lib/types';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function PostCard({ p }: { p: WallPost }) {
  const { colors } = useTheme();
  const like = useLike();
  const vote = useVote();
  const { toast } = useFeedback();
  return (
    <Card accent={p.kind === 'Announcement' ? colors.warning : p.kind === 'Praise' ? colors.success : undefined}>
      <Row gap={spacing.md}>
        <Avatar name={p.authorName} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{p.authorName}</T>
          <T v="caption" muted>{timeAgo(p.createdAtUtc)}</T>
        </View>
        {p.isPinned ? <Pill label="Pinned" tone="accent" icon="pin" /> : p.kind !== 'Post' ? <Pill label={p.kind} tone={p.kind === 'Praise' ? 'success' : p.kind === 'Announcement' ? 'warning' : 'info'} /> : null}
      </Row>
      {p.kind === 'Praise' && p.recipients.length > 0 ? (
        <T v="bodyStrong" color={colors.success} style={{ marginTop: spacing.md }}>🏅 {p.badge} · {p.recipients.map((r) => r.name).join(', ')}</T>
      ) : null}
      {p.title ? <T v="heading" style={{ marginTop: spacing.md }}>{p.title}</T> : null}
      <T style={{ marginTop: spacing.sm }}>{p.body}</T>
      {p.poll ? (
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          {p.poll.options.map((o) => {
            const mine = p.poll!.myOptionId === o.id;
            const showResults = p.poll!.resultsVisible || p.poll!.myOptionId != null || p.poll!.closed;
            return (
              <Pressable key={o.id} disabled={p.poll!.closed || vote.isPending}
                onPress={() => vote.mutate({ id: p.id, optionId: o.id }, { onError: (e) => toast(e.message, 'error') })}
                accessibilityRole="radio" accessibilityState={{ selected: mine }}
                style={{ borderWidth: 1.5, borderColor: mine ? colors.accent : colors.border, borderRadius: radius.md, overflow: 'hidden' }}>
                {showResults ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${o.percent}%`, backgroundColor: colors.accentSoft }} /> : null}
                <Row style={{ justifyContent: 'space-between', padding: spacing.md }}>
                  <T v="bodyStrong">{o.text}</T>
                  {showResults ? <T v="small" muted>{o.percent}%</T> : null}
                </Row>
              </Pressable>
            );
          })}
          <T v="caption" muted>{p.poll.totalVotes} vote{p.poll.totalVotes === 1 ? '' : 's'}{p.poll.closed ? ' · closed' : ''}</T>
        </View>
      ) : null}
      <Row gap={spacing.xl} style={{ marginTop: spacing.md }}>
        <Pressable onPress={() => like.mutate(p.id, { onError: (e) => toast(e.message, 'error') })} hitSlop={8} accessibilityRole="button"
          accessibilityLabel={p.likedByMe ? 'Unlike' : 'Like'} accessibilityState={{ selected: p.likedByMe }}>
          <Row gap={6}>
            <Ionicons name={p.likedByMe ? 'heart' : 'heart-outline'} size={20} color={p.likedByMe ? colors.danger : colors.textMuted} />
            <T v="small" muted>{p.likeCount}</T>
          </Row>
        </Pressable>
        <Row gap={6}>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textMuted} />
          <T v="small" muted>{p.commentCount}</T>
        </Row>
      </Row>
    </Card>
  );
}

export default function Wall() {
  const { colors, columns } = useTheme();
  const insets = useSafeAreaInsets();
  const q = useWall();
  const post = usePost();
  const { toast } = useFeedback();
  const [text, setText] = useState('');
  const posts = q.data?.pages.flatMap((p) => p.items) ?? [];
  const cols = Math.min(columns, 2);

  const send = () => {
    if (text.trim().length < 2) return;
    post.mutate(text.trim(), { onSuccess: () => { setText(''); toast('Posted.'); }, onError: (e) => toast(e.message, 'error') });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        key={cols}
        data={posts}
        numColumns={cols}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap: spacing.md }}
        columnWrapperStyle={cols > 1 ? { gap: spacing.md, alignItems: 'flex-start' } : undefined}
        ListHeaderComponent={
          <Card>
            <Field label="Share something" value={text} onChangeText={setText} placeholder="What’s happening at work?" multiline maxLength={2000} style={{ minHeight: 60, textAlignVertical: 'top' }} />
            <Row style={{ justifyContent: 'flex-end' }}><Button title="Post" icon="send" size="sm" loading={post.isPending} disabled={text.trim().length < 2} onPress={send} /></Row>
          </Card>
        }
        renderItem={({ item }) => <View style={{ flex: 1 }}><PostCard p={item} /></View>}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="chatbubbles-outline" title="Nothing here yet" message="Be the first to post." />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
    </View>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { Card, Empty, IconBadge, ListRow, Screen, T } from '@/components/ui';
import { useMe } from '@/lib/queries';
import { openWebPortal, webLinks } from '@/lib/webPortal';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Setup screens that live on the website, opened in the browser. */
export default function WebPortal() {
  const { colors } = useTheme();
  const me = useMe();
  const links = webLinks(me.data).filter((l) => l.show);
  return (
    <Screen onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <T v="small" muted style={{ marginBottom: spacing.md }}>
          These setup screens have big forms and tables, so they open in your browser. You may need to sign in there once.
        </T>
        {links.length === 0 ? <Empty icon="globe-outline" title="Nothing to set up" message="Your role has no setup screens on the website." /> : (
          <Card padded={false}>
            {links.map((l, i) => (
              <ListRow key={l.path} title={l.title} subtitle={l.subtitle} left={<IconBadge icon={l.icon} tone="neutral" size={36} />}
                right={<Ionicons name="open-outline" size={18} color={colors.textMuted} />} chevron={false}
                onPress={() => openWebPortal(l.path)} last={i === links.length - 1} />
            ))}
          </Card>
        )}
      </View>
    </Screen>
  );
}

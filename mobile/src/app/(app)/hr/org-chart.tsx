import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { createContext, useContext, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Avatar, Empty, ErrorView, LoadingCards, Row, Screen, T, noAutofill } from '@/components/ui';
import type { OrgNode } from '@/lib/hrTypes';
import { useOrgChart } from '@/lib/hrQueries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** One colour per reporting level, the same bands as the web portal's org chart. */
const LEVELS = ['#1F5EFF', '#7C4DFF', '#00A389', '#F28C28', '#E0457B'];
const levelColor = (depth: number) => LEVELS[Math.min(depth, LEVELS.length - 1)];

const count = (n: OrgNode): number => n.reports.reduce((s, r) => s + 1 + count(r), 0);
const depthOf = (ns: OrgNode[]): number => (ns.length ? 1 + Math.max(...ns.map((n) => depthOf(n.reports))) : 0);
const matches = (n: OrgNode, q: string) => [n.name, n.designation, n.department, n.code].some((s) => s?.toLowerCase().includes(q));
const hasMatch = (n: OrgNode, q: string): boolean => matches(n, q) || n.reports.some((r) => hasMatch(r, q));

/** Tree-wide state: search text and the "expand / collapse all" generation, so every node can react to it. */
const TreeCtx = createContext({ q: '', all: { open: false, gen: 0 } });

function Node({ n, depth, last }: { n: OrgNode; depth: number; last: boolean }) {
  const { colors } = useTheme();
  const { q, all } = useContext(TreeCtx);
  const [state, setState] = useState({ open: depth < 1, gen: 0 });
  // A new expand/collapse-all press wins over the node's own toggle until the user taps it again.
  const open = q ? hasMatch(n, q) : all.gen > state.gen ? all.open : state.open;
  const toggle = () => setState({ open: !open, gen: all.gen });
  const team = count(n);
  const color = levelColor(depth);
  const hit = !!q && matches(n, q);
  if (q && !hasMatch(n, q)) return null;
  return (
    <View style={{ flexDirection: 'row' }}>
      {depth > 0 ? (
        // Connector: a vertical rail (stopping at the last sibling) and an elbow into this card.
        <View style={{ width: 18 }}>
          <View style={{ position: 'absolute', left: 6, top: 0, bottom: last ? undefined : 0, height: last ? 34 : undefined, width: 2, backgroundColor: colors.border }} />
          <View style={{ position: 'absolute', left: 6, top: 32, width: 12, height: 2, backgroundColor: colors.border }} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{
          flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingRight: spacing.sm, marginTop: spacing.sm, overflow: 'hidden',
          borderRadius: radius.lg, borderWidth: hit ? 2 : 1, borderColor: hit ? '#F5B841' : colors.border, borderLeftWidth: 4, borderLeftColor: color,
          backgroundColor: colors.surface,
        }}>
        <Pressable onPress={() => router.push({ pathname: '/hr/employee/[id]', params: { id: String(n.id) } })}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, paddingLeft: spacing.md, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}
          accessibilityRole="button" accessibilityLabel={`${n.name}${n.designation ? `, ${n.designation}` : ''}, level ${depth + 1}`}>
          <Avatar name={n.name} size={40} color={color} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong" numberOfLines={1}>{n.name}</T>
            <T v="small" muted numberOfLines={1}>{n.designation || 'No designation'}</T>
            <Row gap={6} style={{ marginTop: 3 }} wrap>
              {n.department ? <Chip icon="git-branch-outline" label={n.department} /> : null}
              <Chip label={n.code} />
            </Row>
          </View>
        </Pressable>
          {n.reports.length ? (
            <Pressable onPress={toggle} hitSlop={10} accessibilityRole="button" accessibilityState={{ expanded: open }}
              accessibilityLabel={open ? `Hide ${n.name}'s team` : `Show ${n.name}'s team of ${team}`}
              style={{ alignItems: 'center', justifyContent: 'center', minWidth: 44, height: 44, borderRadius: radius.pill, backgroundColor: open ? color : colors.surfaceAlt }}>
              <T v="caption" color={open ? '#fff' : colors.text} style={{ fontWeight: '700' }}>{n.reports.length}</T>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={12} color={open ? '#fff' : colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        {open && n.reports.length ? (
          <View style={{ paddingLeft: 14 }}>
            {n.reports.map((r, i) => <Node key={r.id} n={r} depth={depth + 1} last={i === n.reports.length - 1} />)}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Chip({ label, icon }: { label: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 7, paddingVertical: 1, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, maxWidth: '100%' }}>
      {icon ? <Ionicons name={icon} size={11} color={colors.textMuted} /> : null}
      <T v="caption" muted numberOfLines={1}>{label}</T>
    </View>
  );
}

function Stat({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
      <Ionicons name={icon} size={16} color={colors.accent} />
      <T v="title" style={{ marginTop: 4 }}>{value}</T>
      <T v="caption" muted>{label}</T>
    </View>
  );
}

function PersonCard({ n, size, onPress, color }: { n: OrgNode; size: 'sm' | 'md' | 'lg'; onPress?: () => void; color: string }) {
  const { colors } = useTheme();
  const big = size === 'lg';
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${n.name}${n.designation ? `, ${n.designation}` : ''}${n.reports.length ? `, ${n.reports.length} direct reports` : ''}`}
      style={({ pressed }) => ({
        flexDirection: 'row', alignItems: 'center', gap: spacing.sm, width: '100%', maxWidth: big ? 420 : 360, alignSelf: 'center',
        padding: big ? spacing.md : spacing.sm, borderRadius: radius.lg, borderWidth: big ? 2 : 1, borderColor: big ? colors.accent : colors.border,
        backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
      })}>
      <Avatar name={n.name} size={big ? 60 : size === 'sm' ? 32 : 40} color={color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T v={big ? 'title' : 'bodyStrong'} numberOfLines={big ? 2 : 1}>{n.name}</T>
        <T v="small" muted numberOfLines={big ? 2 : 1}>{n.designation || 'No designation'}</T>
        {big ? (
          <Row gap={6} style={{ marginTop: 6 }} wrap>
            {n.department ? <Chip icon="git-branch-outline" label={n.department} /> : null}
            <Chip label={n.code} />
          </Row>
        ) : null}
      </View>
      {!big && n.reports.length ? (
        <View style={{ minWidth: 26, height: 26, paddingHorizontal: 6, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
          <T v="caption" color={colors.accent} style={{ fontWeight: '700' }}>{n.reports.length}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Microsoft Teams style: the chosen person with their chain of managers above and direct reports below. Tap anyone to
 * move the focus to them; the top chip returns to the company level (everyone without a manager).
 */
function FocusView({ roots, focusId, setFocusId }: { roots: OrgNode[]; focusId: number | null; setFocusId: (id: number | null) => void }) {
  const { colors } = useTheme();
  const { byId, parent } = useMemo(() => {
    const byId = new Map<number, OrgNode>(), parent = new Map<number, OrgNode | null>();
    const walk = (ns: OrgNode[], p: OrgNode | null) => ns.forEach((n) => { byId.set(n.id, n); parent.set(n.id, p); walk(n.reports, n); });
    walk(roots, null);
    return { byId, parent };
  }, [roots]);
  const n = focusId != null ? byId.get(focusId) : undefined;
  const chain: OrgNode[] = [];
  for (let p = n ? parent.get(n.id) : null; p; p = parent.get(p.id) ?? null) chain.unshift(p);
  const line = <View style={{ width: 2, height: 14, backgroundColor: colors.border, alignSelf: 'center' }} />;
  const list = n ? n.reports : roots;
  return (
    <View style={{ marginTop: spacing.lg }}>
      <Pressable onPress={() => setFocusId(null)} accessibilityRole="button" accessibilityLabel="Company level"
        style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, backgroundColor: n ? colors.surface : colors.accentSoft }}>
        <Ionicons name="business-outline" size={14} color={n ? colors.textMuted : colors.accent} />
        <T v="caption" color={n ? colors.textMuted : colors.accent}>Company · {byId.size} people</T>
      </Pressable>
      {chain.map((m, i) => <View key={m.id}>{line}<PersonCard n={m} size="sm" color={levelColor(i)} onPress={() => setFocusId(m.id)} /></View>)}
      {n ? <>{line}<PersonCard n={n} size="lg" color={levelColor(chain.length)} /></> : null}
      {n ? (
        <Row gap={spacing.sm} style={{ justifyContent: 'center', marginTop: spacing.md }} wrap>
          <Pressable onPress={() => router.push({ pathname: '/hr/employee/[id]', params: { id: String(n.id) } })} accessibilityRole="button"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, height: 40, borderRadius: radius.pill, backgroundColor: colors.accentSoft }}>
            <Ionicons name="person-outline" size={15} color={colors.accent} /><T v="small" color={colors.accent}>Open profile</T>
          </Pressable>
          {chain.length ? (
            <Pressable onPress={() => setFocusId(chain[chain.length - 1].id)} accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, height: 40, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt }}>
              <Ionicons name="arrow-up" size={15} color={colors.text} /><T v="small">Up to manager</T>
            </Pressable>
          ) : null}
        </Row>
      ) : null}
      <Row gap={spacing.sm} style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <T v="caption" muted>{n ? (list.length ? `${list.length} DIRECT REPORT${list.length === 1 ? '' : 'S'}` : 'NO DIRECT REPORTS') : `TOP LEVEL · ${list.length}`}</T>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'center' }}>
        {list.map((r) => (
          <View key={r.id} style={{ flexGrow: 1, flexBasis: 280, maxWidth: 400 }}>
            <PersonCard n={r} size="md" color={levelColor(chain.length + (n ? 1 : 0))} onPress={() => setFocusId(r.id)} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Who reports to whom: a Teams-style focus view (default) or the full tree with search and expand/collapse. */
export default function OrgChart() {
  const { colors } = useTheme();
  const q = useOrgChart();
  const [mode, setMode] = useState<'focus' | 'tree'>('focus');
  const [focusId, setFocusId] = useState<number | null | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [all, setAll] = useState({ open: false, gen: 0 });
  const roots = useMemo(() => q.data ?? [], [q.data]);
  const stats = useMemo(() => {
    let managers = 0;
    const walk = (ns: OrgNode[]) => ns.forEach((n) => { if (n.reports.length) managers++; walk(n.reports); });
    walk(roots);
    return { people: roots.reduce((s, n) => s + 1 + count(n), 0), managers, levels: depthOf(roots) };
  }, [roots]);
  const term = search.trim().toLowerCase();
  const ctx = useMemo(() => ({ q: term.length > 1 ? term : '', all }), [term, all]);
  const none = !!ctx.q && !roots.some((n) => hasMatch(n, ctx.q));
  // Start on the head of the company when there is exactly one, else on the company level.
  const focus = focusId === undefined ? (roots.length === 1 ? roots[0].id : null) : focusId;
  // In focus mode the search jumps to people instead of filtering the tree.
  const picks = useMemo(() => {
    if (mode !== 'focus' || !ctx.q) return [];
    const out: OrgNode[] = [];
    const walk = (ns: OrgNode[]) => ns.forEach((n) => { if (matches(n, ctx.q)) out.push(n); walk(n.reports); });
    walk(roots);
    return out.slice(0, 8);
  }, [mode, ctx.q, roots]);

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 820, alignSelf: 'center' }}>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !roots.length ? <Empty icon="git-network-outline" title="No reporting lines yet" message="Set each employee's manager to build the chart." /> : (
          <>
            <Row gap={spacing.sm}>
              <Stat icon="people-outline" label="People" value={stats.people} />
              <Stat icon="person-circle-outline" label="Managers" value={stats.managers} />
              <Stat icon="layers-outline" label="Levels" value={stats.levels} />
            </Row>
            <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, height: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
                <Ionicons name="search" size={16} color={colors.textMuted} />
                <TextInput {...noAutofill} value={search} onChangeText={setSearch} placeholder="Find a name, role or team" placeholderTextColor={colors.textMuted}
                  style={{ flex: 1, color: colors.text, fontSize: 15 }} accessibilityLabel="Search the org chart" autoCorrect={false} />
                {search ? <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityLabel="Clear search"><Ionicons name="close-circle" size={18} color={colors.textMuted} /></Pressable> : null}
              </View>
              {mode === 'tree' ? (
                <Pressable onPress={() => setAll((a) => ({ open: !a.open, gen: a.gen + 1 }))} accessibilityRole="button" accessibilityLabel={all.open ? 'Collapse all' : 'Expand all'}
                  style={{ width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft }}>
                  <Ionicons name={all.open ? 'contract-outline' : 'expand-outline'} size={18} color={colors.accent} />
                </Pressable>
              ) : null}
            </Row>
            <Row gap={0} style={{ marginTop: spacing.md, alignSelf: 'center', padding: 3, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt }}>
              {(['focus', 'tree'] as const).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, height: 36, borderRadius: radius.pill, backgroundColor: mode === m ? colors.surface : 'transparent' }}>
                  <Ionicons name={m === 'focus' ? 'person-circle-outline' : 'git-network-outline'} size={15} color={mode === m ? colors.accent : colors.textMuted} />
                  <T v="small" color={mode === m ? colors.accent : colors.textMuted}>{m === 'focus' ? 'Focus' : 'Full tree'}</T>
                </Pressable>
              ))}
            </Row>
            {mode === 'focus' ? (
              <>
                {picks.length ? (
                  <View style={{ marginTop: spacing.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' }}>
                    {picks.map((p) => (
                      <Pressable key={p.id} onPress={() => { setFocusId(p.id); setSearch(''); }} accessibilityRole="button"
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, backgroundColor: pressed ? colors.surfaceAlt : 'transparent' })}>
                        <Avatar name={p.name} size={30} />
                        <View style={{ flex: 1, minWidth: 0 }}><T v="bodyStrong" numberOfLines={1}>{p.name}</T><T v="caption" muted numberOfLines={1}>{p.designation || p.code}</T></View>
                      </Pressable>
                    ))}
                  </View>
                ) : ctx.q ? <T v="small" muted style={{ marginTop: spacing.sm, textAlign: 'center' }}>Nobody matches “{search.trim()}”.</T> : null}
                <FocusView roots={roots} focusId={focus} setFocusId={setFocusId} />
              </>
            ) : (<>
            <Row gap={spacing.md} wrap style={{ marginTop: spacing.md }}>
              {['Top level', 'Level 2', 'Level 3', 'Level 4', 'Level 5+'].map((l, i) => (
                <Row key={l} gap={4}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: LEVELS[i] }} /><T v="caption" muted>{l}</T></Row>
              ))}
            </Row>
            {none ? <Empty icon="search-outline" title="No match" message={`Nobody matches “${search.trim()}”.`} /> : (
              <TreeCtx.Provider value={ctx}>
                <View style={{ marginTop: spacing.xs }}>
                  {roots.map((n, i) => <Node key={n.id} n={n} depth={0} last={i === roots.length - 1} />)}
                </View>
              </TreeCtx.Provider>
            )}
            </>)}
          </>
        )}
      </View>
    </Screen>
  );
}

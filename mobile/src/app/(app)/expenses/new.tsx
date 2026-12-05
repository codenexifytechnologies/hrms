import Ionicons from '@expo/vector-icons/Ionicons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { SelectField } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Button, Card, ErrorView, Field, LoadingCards, Row, Screen, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { appendFile, type LocalFile } from '@/lib/files';
import { money, todayIso } from '@/lib/format';
import { useExpenses, useSubmitExpense } from '@/lib/selfServiceQueries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Item = { key: number; categoryId: number | null; date: string; description: string; amount: string; receipt: LocalFile | null };
const MAX_ITEMS = 10;
let nextKey = 1;
const blank = (): Item => ({ key: nextKey++, categoryId: null, date: todayIso(), description: '', amount: '', receipt: null });

/** A new expense claim: one or more items, each with a receipt photo (camera or gallery). */
export default function NewExpense() {
  const { colors } = useTheme();
  const q = useExpenses();
  const submit = useSubmitExpense();
  const run = useRun();
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<Item[]>(() => [blank()]);
  const [touched, setTouched] = useState(false);
  const categories = q.data?.categories ?? [];

  const update = (key: number, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const total = items.reduce((s, i) => s + (parseAmount(i.amount) ?? 0), 0);

  const pick = async (key: number, source: 'camera' | 'gallery') => {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: false };
    let res: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      res = await ImagePicker.launchCameraAsync(opts);
    } else {
      res = await ImagePicker.launchImageLibraryAsync(opts);
    }
    const a = res.canceled ? null : res.assets[0];
    if (!a) return;
    // Phone photos can be 5-15 MB (and HEIC/PNG); the server takes JPEG/PNG/PDF up to 5 MB, so shrink to a
    // readable 1600px JPEG (well under 1 MB) before attaching.
    let uri = a.uri;
    try {
      const context = ImageManipulator.manipulate(a.uri);
      if ((a.width ?? 0) > 1600 || (a.height ?? 0) > 1600) {
        context.resize(a.width >= a.height ? { width: 1600, height: null } : { width: null, height: 1600 });
      }
      const image = await context.renderAsync();
      uri = (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 })).uri;
    } catch {
      // keep the original photo; the server will say if it is too large
    }
    update(key, { receipt: { uri, name: `receipt-${key}.jpg`, type: 'image/jpeg' } });
  };

  const problems = (): string | null => {
    if (!title.trim()) return 'Say what the claim is for.';
    for (const [n, i] of items.entries()) {
      const c = categories.find((x) => x.id === i.categoryId);
      const amount = parseAmount(i.amount);
      if (!c) return `Item ${n + 1}: choose a category.`;
      if (!amount || amount <= 0) return `Item ${n + 1}: enter the amount.`;
      if (c.maxPerItem != null && amount > c.maxPerItem) return `Item ${n + 1}: ${c.name} is limited to ${money(c.maxPerItem)} per item.`;
      if (c.receiptRequired && !i.receipt) return `Item ${n + 1}: ${c.name} needs a receipt.`;
      if (!i.description.trim()) return `Item ${n + 1}: add a short description.`;
    }
    return null;
  };
  const problem = touched ? problems() : null;

  const send = async () => {
    setTouched(true);
    if (problems()) return;
    const form = new FormData();
    form.append('claim', JSON.stringify({
      title: title.trim(),
      items: items.map((i) => ({ categoryId: i.categoryId, date: i.date, description: i.description.trim(), amount: parseAmount(i.amount) })),
    }));
    for (const [n, i] of items.entries()) if (i.receipt) await appendFile(form, `receipt_${n}`, i.receipt);
    const r = await run(() => submit.mutateAsync(form), 'Claim submitted for approval.');
    if (r) router.replace({ pathname: '/expenses/[id]', params: { id: String(r.id), mode: 'mine' } });
  };

  if (q.isLoading) return <Screen><LoadingCards count={2} /></Screen>;
  if (q.isError) return <Screen><ErrorView error={q.error} onRetry={() => q.refetch()} /></Screen>;

  return (
    <Screen footer={
      <View style={{ gap: spacing.xs }}>
        {problem ? <T v="small" color={colors.danger} center>{problem}</T> : null}
        <Button title={`Submit claim · ${money(total)}`} icon="send" size="lg" full loading={submit.isPending} onPress={send} />
      </View>
    }>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <Field required label="What is this claim for?" value={title} onChangeText={setTitle} placeholder="e.g. Client visit to Mumbai" maxLength={150} />
        {items.map((i, n) => {
          const c = categories.find((x) => x.id === i.categoryId);
          return (
            <Card key={i.key} style={{ marginBottom: spacing.md }}>
              <Row style={{ justifyContent: 'space-between', marginBottom: spacing.sm }}>
                <T v="heading">Item {n + 1}</T>
                {items.length > 1 ? (
                  <Pressable onPress={() => setItems((l) => l.filter((x) => x.key !== i.key))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove item ${n + 1}`}>
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </Pressable>
                ) : null}
              </Row>
              <SelectField required label="Category" value={i.categoryId} onChange={(v) => update(i.key, { categoryId: v })}
                options={categories.map((x) => ({ value: x.id, label: x.name, hint: [x.maxPerItem != null ? `Up to ${money(x.maxPerItem)}` : null, x.receiptRequired ? 'Receipt needed' : null].filter(Boolean).join(' · ') || undefined }))} />
              <DateField required label="Date" value={i.date} onChange={(v) => update(i.key, { date: v })} />
              <Field required label="Description" value={i.description} onChangeText={(t) => update(i.key, { description: t })} placeholder="e.g. Cab from airport" maxLength={200} />
              <Field required label="Amount (₹)" value={i.amount} onChangeText={(t) => update(i.key, { amount: t })} keyboardType="numeric" placeholder="0"
                hint={c?.maxPerItem != null ? `Limit ${money(c.maxPerItem)} per item` : undefined} />
              {i.receipt ? (
                <Row gap={spacing.md}>
                  <Image source={{ uri: i.receipt.uri }} style={{ width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.surfaceAlt }} accessibilityLabel="Receipt photo" />
                  <View style={{ flex: 1 }}><T v="small" numberOfLines={1}>{i.receipt.name}</T></View>
                  <Button title="Remove" kind="ghost" size="sm" onPress={() => update(i.key, { receipt: null })} />
                </Row>
              ) : (
                <View>
                  <T v="caption" muted style={{ marginBottom: spacing.xs }}>{c?.receiptRequired ? 'RECEIPT (REQUIRED)' : 'RECEIPT'}</T>
                  <Row gap={spacing.sm}>
                    <View style={{ flex: 1 }}><Button title="Camera" kind="secondary" icon="camera-outline" full onPress={() => pick(i.key, 'camera')} /></View>
                    <View style={{ flex: 1 }}><Button title="Gallery" kind="secondary" icon="images-outline" full onPress={() => pick(i.key, 'gallery')} /></View>
                  </Row>
                </View>
              )}
            </Card>
          );
        })}
        {items.length < MAX_ITEMS ? <Button title="Add another item" kind="ghost" icon="add" full onPress={() => setItems((l) => [...l, blank()])} /> : null}
      </View>
    </Screen>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, htmlToText, toIsoDate } from '@/lib/format';
import { useDeclineLetter, useSendSignCode, useSignLetter, useSignature } from '@/lib/selfServiceQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Read a letter and accept it: type your name, tick "I agree", and enter the 6-digit code emailed to you (valid 10 minutes).
 * A signed PDF is then added to your documents.
 */
export default function SignLetter() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useSignature(Number(id));
  const code = useSendSignCode();
  const sign = useSignLetter();
  const decline = useDeclineLetter();
  const run = useRun();
  const { confirm } = useFeedback();
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [agree, setAgree] = useState(false);
  const s = q.data;
  const pending = s?.status === 'Pending';

  const submit = async () => {
    if (await run(() => sign.mutateAsync({ id: Number(id), code: otp.trim(), typedName: name.trim(), agree }), 'Signed. A signed copy has been added to your documents.')) router.back();
  };
  const refuse = async () => {
    const reason = await confirm({ title: 'Decline this letter?', message: 'HR will be told, with your reason.', confirm: 'Decline', danger: true, input: { placeholder: 'Reason (required)', required: true } });
    if (typeof reason === 'string' && await run(() => decline.mutateAsync({ id: Number(id), reason }), 'HR has been told you declined.')) router.back();
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !s ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}><T v="title">{s.subject}</T><T v="small" muted>{s.letterNumber} · from {s.requestedBy}</T></View>
            <Pill label={pending ? 'To sign' : s.status} tone={statusTone(s.status)} />
          </Row>
          {s.message ? <Card style={{ marginTop: spacing.md }}><T v="caption" muted>MESSAGE FROM HR</T><T>{s.message}</T></Card> : null}
          {s.textChanged ? <T v="small" color={colors.danger} style={{ marginTop: spacing.sm }}>This letter was changed after it was sent. Ask HR for a fresh request before signing.</T> : null}
          <SectionTitle>Letter</SectionTitle>
          <Card><T>{htmlToText(s.bodyHtml)}</T></Card>

          {s.status === 'Signed' ? (
            <Card style={{ marginTop: spacing.lg }}>
              <Row gap={spacing.sm}><Ionicons name="checkmark-circle" size={22} color={colors.success} /><T v="bodyStrong">Signed by {s.signedName}{s.signedAtUtc ? ` on ${formatDate(toIsoDate(new Date(s.signedAtUtc)))}` : ''}</T></Row>
              {s.signedDocumentId ? <View style={{ marginTop: spacing.md }}><Button title="Open signed copy" icon="document-outline" kind="secondary" full
                onPress={() => run(() => openFile(`/api/v1/me/sign/signed/${s.signedDocumentId}`))} /></View> : null}
            </Card>
          ) : s.status === 'Declined' ? (
            <Card style={{ marginTop: spacing.lg }}><T v="bodyStrong">You declined this letter.</T>{s.declineReason ? <T muted>“{s.declineReason}”</T> : null}</Card>
          ) : pending ? (
            <>
              <SectionTitle>Accept electronically</SectionTitle>
              <Card>
                <Field required label="Type your full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={150} placeholder={s.employeeName} />
                <Pressable onPress={() => setAgree((a) => !a)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }} style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
                  <Ionicons name={agree ? 'checkbox' : 'square-outline'} size={24} color={agree ? colors.accent : colors.textMuted} />
                  <T style={{ flex: 1 }}>I have read this letter and agree to it. My typed name is my electronic signature.</T>
                </Pressable>
                {s.codeSent ? (
                  <Field required label="6-digit code" value={otp} onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6}
                    textContentType="oneTimeCode" autoComplete="one-time-code" hint={`Sent to ${s.maskedEmail ?? 'your email'}. Valid for 10 minutes.`} />
                ) : null}
                <View style={{ gap: spacing.sm }}>
                  <Button title={s.codeSent ? 'Send a new code' : 'Email me a code'} kind={s.codeSent ? 'ghost' : 'secondary'} icon="mail-outline" full loading={code.isPending}
                    onPress={() => run(() => code.mutateAsync(Number(id)), 'A 6-digit code was sent to your email.')} />
                  {s.codeSent ? <Button title="Sign letter" icon="create-outline" size="lg" full loading={sign.isPending} disabled={!agree || !name.trim() || otp.length !== 6} onPress={submit} /> : null}
                  <Button title="Decline" kind="ghost" full onPress={refuse} />
                </View>
              </Card>
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

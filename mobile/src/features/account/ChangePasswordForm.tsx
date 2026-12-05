import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { useFeedback } from '@/components/Feedback';
import { Button, Field, T } from '@/components/ui';
import { api, deviceInfo, session, type Tokens } from '@/lib/api';
import { spacing } from '@/theme/theme';

/** Changes the password; this device stays signed in (new tokens), every other device is signed out. */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const { passwordChanged, signOut } = useAuth();
  const { toast } = useFeedback();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tooShort = next.length > 0 && next.length < 10;
  const mismatch = repeat.length > 0 && repeat !== next;
  const valid = current.length > 0 && next.length >= 10 && next === repeat && next !== current;

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<Tokens & { signInAgain?: boolean }>('/api/v1/me/password', {
        method: 'POST', body: { currentPassword: current, newPassword: next, refreshToken: session.refreshToken, ...deviceInfo() },
      });
      if (r?.signInAgain || !r?.accessToken) {
        toast('Password changed. Please sign in with your new password.', 'info');
        await signOut();
        return;
      }
      await passwordChanged(r);
      toast('Password changed. Other devices were signed out.');
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t change the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <Field required label="Current password" value={current} onChangeText={setCurrent} secureTextEntry textContentType="password" autoComplete="current-password" />
      <Field required label="New password" value={next} onChangeText={setNext} secureTextEntry textContentType="newPassword" autoComplete="new-password"
        error={tooShort ? 'Use at least 10 characters.' : next && next === current ? 'Choose a password different from the current one.' : null}
        hint="At least 10 characters." />
      <Field required label="Repeat new password" value={repeat} onChangeText={setRepeat} secureTextEntry textContentType="newPassword" autoComplete="new-password"
        error={mismatch ? 'The passwords don’t match.' : null} onSubmitEditing={submit} />
      {error ? <T v="small" color="#D92D20" style={{ marginBottom: spacing.md }}>{error}</T> : null}
      <Button title="Change password" size="lg" full loading={busy} disabled={!valid} onPress={submit} />
    </View>
  );
}

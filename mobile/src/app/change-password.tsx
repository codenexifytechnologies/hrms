import { View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { Button, Card, Screen, T } from '@/components/ui';
import { ChangePasswordForm } from '@/features/account/ChangePasswordForm';
import { spacing } from '@/theme/theme';

/** Shown right after signing in with a temporary password set by HR. */
export default function ForcedChangePassword() {
  const { signOut } = useAuth();
  return (
    <Screen>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', paddingTop: spacing.xxxl }}>
        <T v="title">Choose your own password</T>
        <T muted style={{ marginTop: spacing.xs, marginBottom: spacing.xl }}>
          You signed in with a temporary password. Pick a new one to continue.
        </T>
        <Card><ChangePasswordForm /></Card>
        <View style={{ marginTop: spacing.lg }}>
          <Button title="Sign out" kind="ghost" onPress={signOut} />
        </View>
      </View>
    </Screen>
  );
}

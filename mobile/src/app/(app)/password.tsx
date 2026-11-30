import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Screen, T } from '@/components/ui';
import { ChangePasswordForm } from '@/features/account/ChangePasswordForm';
import { spacing } from '@/theme/theme';

export default function ChangePassword() {
  return (
    <Screen>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <T muted style={{ marginBottom: spacing.lg }}>You stay signed in on this device. Every other phone, tablet and browser is signed out.</T>
        <Card><ChangePasswordForm onDone={() => router.back()} /></Card>
      </View>
    </Screen>
  );
}

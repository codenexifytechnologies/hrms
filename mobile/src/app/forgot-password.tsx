import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { AuthHero } from '@/components/AuthHero';
import { Button, Field, Row, T } from '@/components/ui';
import { useKeyboardReveal } from '@/components/useKeyboardReveal';
import { api, ApiError } from '@/lib/api';
import { brand, radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * "Forgot your password?" Sends a reset link by email through the server's existing reset flow (single-use link,
 * expires in 30 minutes, only a hash stored). The answer is the same whether or not the account exists.
 */
export default function ForgotPassword() {
  const params = useLocalSearchParams<{ company?: string; email?: string }>();
  const { lastCompany, lastEmail } = useAuth();
  const { colors, sizeClass, isLandscape } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollRef, contentRef, reveal } = useKeyboardReveal();
  const [company, setCompany] = useState(params.company || lastCompany);
  const [email, setEmail] = useState(params.email || lastEmail);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [appear] = useState(() => new Animated.Value(0));
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);

  const emailError = touched && !EMAIL.test(email.trim()) ? 'Enter a valid email address, like name@company.com.' : null;
  const companyError = touched && company.trim().length === 0 ? 'Enter your company code.' : null;
  const wide = sizeClass === 'expanded' || (sizeClass === 'medium' && isLandscape);

  const submit = async () => {
    setTouched(true);
    if (busy || !EMAIL.test(email.trim()) || company.trim().length === 0) return;
    setBusy(true);
    setError(null);
    try {
      await api('/api/v1/auth/forgot-password', { method: 'POST', auth: false, body: { companyCode: company.trim().toLowerCase(), email: email.trim() } });
      setSentTo(email.trim());
      appear.setValue(0);
      Animated.timing(appear, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 0 ? 'Can’t reach the server. Check your internet connection and try again.'
        : e instanceof ApiError && e.status === 429 ? 'Too many attempts. Please wait a minute and try again.'
        : 'Something went wrong. Please try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/sign-in'));

  const header = (
    <AuthHero wide={wide} onBack={back} backLabel="Back to sign in" title="Forgot your password?"
      subtitle="Enter your company code and work email. We’ll email you a secure link to choose a new password. The link works once and expires in 30 minutes." />
  );

  const form = sentTo ? (
    <Animated.View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border },
      { opacity: appear, transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}
      accessibilityLiveRegion="polite">
      <View style={[styles.success, { backgroundColor: colors.successSoft }]}>
        <Ionicons name="mail-open-outline" size={30} color={colors.success} />
      </View>
      <T v="title" style={{ textAlign: 'center', marginTop: spacing.lg }}>Check your email</T>
      <T muted style={{ textAlign: 'center', marginTop: spacing.sm }}>
        If an account matches <T style={{ fontWeight: '700' }}>{sentTo}</T> at <T style={{ fontWeight: '700' }}>{company.trim().toLowerCase()}</T>, a reset link is on its way. Check your inbox and spam folder.
      </T>
      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <Button title="Back to sign in" size="lg" full icon="log-in-outline" onPress={back} />
        <Button title="Use a different email" kind="ghost" full onPress={() => { setSentTo(null); setTouched(false); }} />
      </View>
    </Animated.View>
  ) : (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Field required label="Company code" value={company} onChangeText={setCompany} autoCapitalize="none" autoCorrect={false} placeholder="e.g. acme"
        textContentType="organizationName" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailRef.current?.focus()}
        onFocus={reveal} error={companyError} />
      <Field required label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
        placeholder="you@company.com" textContentType="emailAddress" autoComplete="email" returnKeyType="send" onSubmitEditing={submit}
        inputRef={emailRef} onFocus={reveal} onBlur={() => email.length > 0 && setTouched(true)} error={emailError} />
      {error ? (
        <View style={[styles.error, { backgroundColor: colors.dangerSoft }]} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <T v="small" color={colors.danger} style={{ flex: 1 }}>{error}</T>
        </View>
      ) : null}
      <Button title="Send Reset Link" size="lg" full icon="paper-plane-outline" loading={busy} onPress={submit} />
      <Pressable onPress={back} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'center', marginTop: spacing.lg }}>
        <Row gap={6}>
          <Ionicons name="arrow-back" size={15} color={colors.accent} />
          <T v="small" color={colors.accent} style={{ fontWeight: '700' }}>Back to sign in</T>
        </Row>
      </Pressable>
      <T v="caption" muted style={{ textAlign: 'center', marginTop: spacing.md }}>For your security, we never say whether an email is registered.</T>
    </View>
  );

  return (
    // "padding" on both platforms: the app is edge-to-edge on Android, where the window no longer shrinks for the keyboard.
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: wide ? colors.background : brand.navy }} behavior="padding">
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, backgroundColor: brand.navy }}>{header}</View>
          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.wideForm} keyboardShouldPersistTaps="handled">
            <View ref={contentRef} style={{ width: '100%', maxWidth: 440 }}>{form}</View>
          </ScrollView>
        </View>
      ) : (
        <ScrollView ref={scrollRef} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View ref={contentRef} style={{ flexGrow: 1 }}>
            {header}
            <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + spacing.xxl }]}>
              <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>{form}</View>
            </View>
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, marginTop: -spacing.xxl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  card: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: spacing.xl },
  wideForm: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  success: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md },
});

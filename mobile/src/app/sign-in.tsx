import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useRef, useState, type ComponentProps, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View, type TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/AuthProvider';
import { AuthHero, BrandTitle } from '@/components/AuthHero';
import { PoweredBy } from '@/components/BrandLogo';
import { Button, Field, Row, T } from '@/components/ui';
import { useKeyboardReveal } from '@/components/useKeyboardReveal';
import { session } from '@/lib/api';
import { brand, radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const features: [ComponentProps<typeof Ionicons>['name'], string][] = [
  ['finger-print', 'Clock in and out in a tap'],
  ['calendar', 'Apply for leave and track balances'],
  ['checkmark-done', 'Approve requests on the go'],
  ['wallet', 'Payslips whenever you need them'],
];

export default function SignIn() {
  const { signIn, lastCompany, lastEmail } = useAuth();
  const { colors, sizeClass, isLandscape } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollRef, contentRef, reveal } = useKeyboardReveal();
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [company, setCompany] = useState(lastCompany);
  const [email, setEmail] = useState(lastEmail);
  const [password, setPassword] = useState('');
  const [server, setServer] = useState(session.server);
  const [showServer, setShowServer] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wide = sizeClass === 'expanded' || (sizeClass === 'medium' && isLandscape);
  const valid = company.trim().length > 0 && /\S+@\S+\.\S+/.test(email.trim()) && password.length > 0 && /^https?:\/\/\S+$/i.test(server.trim());

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn({ server: server.trim(), companyCode: company, email, password });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const hero = (
    <AuthHero wide={wide} title={<BrandTitle />} subtitle="Attendance, leave, payslips and approvals — your workplace in your pocket.">
      {wide ? (
        <View style={{ marginTop: spacing.xxxl, gap: spacing.md }}>
          {features.map(([icon, text]) => (
            <Row key={text} gap={spacing.md}>
              <View style={styles.bullet}><Ionicons name={icon} size={16} color="#FFFFFF" /></View>
              <T color="rgba(255,255,255,0.9)">{text}</T>
            </Row>
          ))}
        </View>
      ) : null}
    </AuthHero>
  );

  const form = (
    <View style={[styles.formCard, { backgroundColor: colors.surface, borderColor: colors.border }, wide ? { maxWidth: 440, width: '100%' } : null]}>
      <T v="title">Sign in</T>
      <T muted style={{ marginTop: spacing.xs, marginBottom: spacing.xl }}>Use the company code and email your HR team gave you.</T>
      <Field required label="Company code" value={company} onChangeText={setCompany} autoCapitalize="none" autoCorrect={false} placeholder="e.g. acme"
        textContentType="organizationName" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => emailRef.current?.focus()} onFocus={reveal} />
      <Field required label="Work email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address"
        placeholder="you@company.com" textContentType="username" autoComplete="email" inputRef={emailRef}
        returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordRef.current?.focus()} onFocus={reveal} />
      <Field required label="Password" value={password} onChangeText={setPassword} secureTextEntry={!showPassword} textContentType="password"
        autoComplete="password" inputRef={passwordRef} returnKeyType="go" onSubmitEditing={submit} onFocus={reveal}
        right={
          <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        } />
      <Pressable onPress={() => router.push({ pathname: '/forgot-password', params: { ...(company.trim() ? { company: company.trim() } : {}), ...(email.trim() ? { email: email.trim() } : {}) } })}
        accessibilityRole="link" hitSlop={8} style={styles.forgot}>
        <T v="small" color={colors.accent} style={{ fontWeight: '700' }}>Forgot password?</T>
      </Pressable>
      {error ? (
        <View style={[styles.error, { backgroundColor: colors.dangerSoft }]} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <T v="small" color={colors.danger} style={{ flex: 1 }}>{error}</T>
        </View>
      ) : null}
      <Button title="Sign in" size="lg" full loading={busy} disabled={!valid} onPress={submit} />
      <Row style={{ justifyContent: 'flex-end', marginTop: spacing.lg }}>
        <Pressable onPress={() => setShowServer((v) => !v)} accessibilityRole="button" hitSlop={8}>
          <Row gap={4}>
            <Ionicons name="server-outline" size={14} color={colors.textMuted} />
            <T v="small" muted>Server</T>
          </Row>
        </Pressable>
      </Row>
      {showServer ? (
        <View style={{ marginTop: spacing.lg }}>
          <Field required label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url"
            onFocus={reveal} hint="Only change this if your company hosts its own HRMS." />
        </View>
      ) : null}
    </View>
  );

  const powered = <View style={{ marginTop: spacing.xl }}><PoweredBy ink={colors.text} muted={colors.textMuted} /></View>;

  // "padding" on both platforms: the app is edge-to-edge on Android, where the window no longer shrinks for the keyboard.
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: wide ? colors.background : brand.navy }} behavior="padding">
      {wide ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <View style={{ flex: 1, backgroundColor: brand.navy }}>{hero}</View>
          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={styles.wideForm} keyboardShouldPersistTaps="handled">
            <View ref={contentRef} style={{ width: '100%', alignItems: 'center' }}>{form}{powered}</View>
          </ScrollView>
        </View>
      ) : (
        <ScrollView ref={scrollRef} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
          <View ref={contentRef} style={{ flexGrow: 1 }}>
            {hero}
            <View style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + spacing.xxl }]}>
              <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>{form}{powered}</View>
            </View>
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bullet: { width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  sheet: { flex: 1, marginTop: -spacing.xxl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.lg },
  formCard: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth, padding: spacing.xl },
  wideForm: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  forgot: { alignSelf: 'flex-end', marginTop: -spacing.xs, marginBottom: spacing.lg, paddingVertical: 2 },
  error: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md },
});

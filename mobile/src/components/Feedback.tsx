import Ionicons from '@expo/vector-icons/Ionicons';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing, type } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Row, T, noAutofill } from './ui';

type ToastKind = 'success' | 'error' | 'info';
type ConfirmOptions = {
  title: string; message?: string; confirm?: string; cancel?: string; danger?: boolean;
  /** Ask for a text (e.g. a reason for rejecting). When `inputRequired`, the confirm button needs text. */
  input?: { placeholder?: string; required?: boolean };
};

type FeedbackValue = {
  toast: (message: string, kind?: ToastKind) => void;
  /** Resolves with true / the typed text when confirmed, or null when cancelled. */
  confirm: (o: ConfirmOptions) => Promise<string | true | null>;
};

const FeedbackContext = createContext<FeedbackValue | null>(null);

/** Toasts and confirmation dialogs that look the same on Android, iOS and web (Alert does nothing on web). */
export function FeedbackProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toastState, setToast] = useState<{ message: string; kind: ToastKind; id: number } | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const [dialog, setDialog] = useState<(ConfirmOptions & { resolve: (v: string | true | null) => void }) | null>(null);
  const [text, setText] = useState('');

  const toast = useCallback((message: string, kind: ToastKind = 'success') => setToast({ message, kind, id: Date.now() }), []);

  useEffect(() => {
    if (!toastState) return;
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
    const t = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start(() => setToast(null));
    }, toastState.kind === 'error' ? 4500 : 2600);
    return () => clearTimeout(t);
  }, [toastState, opacity]);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<string | true | null>((resolve) => {
    setText('');
    setDialog({ ...o, resolve });
  }), []);

  const close = (v: string | true | null) => {
    dialog?.resolve(v);
    setDialog(null);
  };

  const toastColors = { success: colors.success, error: colors.danger, info: colors.info };
  const icon = { success: 'checkmark-circle', error: 'alert-circle', info: 'information-circle' } as const;
  const needText = !!dialog?.input?.required && text.trim().length === 0;

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}
      {toastState ? (
        <Animated.View pointerEvents="none" style={[styles.toastWrap, { opacity, bottom: insets.bottom + 90 }]}>
          <View style={[styles.toast, { backgroundColor: colors.text }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Ionicons name={icon[toastState.kind]} size={20} color={toastColors[toastState.kind]} />
            <Text style={[type.bodyStrong, { color: colors.background, flexShrink: 1 }]}>{toastState.message}</Text>
          </View>
        </Animated.View>
      ) : null}
      <Modal visible={!!dialog} transparent animationType="fade" onRequestClose={() => close(null)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close(null)} accessibilityLabel="Close" />
          <View style={[styles.dialog, { backgroundColor: colors.surface }]} accessibilityViewIsModal>
            <T v="heading">{dialog?.title ?? ''}</T>
            {dialog?.message ? <T muted style={{ marginTop: spacing.sm }}>{dialog.message}</T> : null}
            {dialog?.input ? (
              <TextInput
                value={text} onChangeText={setText} placeholder={dialog.input.placeholder} placeholderTextColor={colors.textMuted} multiline autoFocus {...noAutofill}
                style={[type.body, styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: colors.background }]}
              />
            ) : null}
            <Row gap={spacing.sm} style={{ justifyContent: 'flex-end', marginTop: spacing.xl }}>
              <Button title={dialog?.cancel ?? 'Cancel'} kind="secondary" onPress={() => close(null)} />
              <Button title={dialog?.confirm ?? 'OK'} kind={dialog?.danger ? 'danger' : 'primary'} disabled={needText}
                onPress={() => close(dialog?.input ? text.trim() : true)} />
            </Row>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback(): FeedbackValue {
  const v = useContext(FeedbackContext);
  if (!v) throw new Error('useFeedback must be used inside FeedbackProvider');
  return v;
}

const styles = StyleSheet.create({
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg },
  toast: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, maxWidth: 520 },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  dialog: { width: '100%', maxWidth: 440, borderRadius: radius.xl, padding: spacing.xl },
  input: { minHeight: 90, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.lg, textAlignVertical: 'top' },
});

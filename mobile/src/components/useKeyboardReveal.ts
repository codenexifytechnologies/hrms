import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Keyboard, Platform, TextInput, type ScrollView, type View } from 'react-native';

/**
 * Keeps the field being typed in visible above the on-screen keyboard.
 *
 * The app draws edge-to-edge on Android, so the window no longer shrinks when the keyboard opens and a field low on the
 * screen (like the password) ends up behind it. Wrap the screen in a KeyboardAvoidingView (behavior "padding" on both
 * platforms), put `scrollRef` on its ScrollView and `contentRef` on the View inside it, and pass `reveal` to each field's
 * onFocus: whenever the keyboard opens or focus moves to another field, the focused field is scrolled to just under the
 * top of the visible area.
 */
export function useKeyboardReveal(offset = 110) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentRef = useRef<ComponentRef<typeof View>>(null);

  const scrollToFocused = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const content = contentRef.current;
    if (!input || !content) return;
    input.measureLayout(content, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - offset), animated: true }), () => undefined);
  }, [offset]);

  useEffect(() => {
    // iOS reports before the keyboard animates in; Android after it is shown (then the padding has been applied).
    const sub = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setTimeout(scrollToFocused, 50));
    return () => sub.remove();
  }, [scrollToFocused]);

  /** For each field's onFocus: moving between fields while the keyboard is open. */
  const reveal = useCallback(() => {
    if (Keyboard.isVisible()) setTimeout(scrollToFocused, 50);
  }, [scrollToFocused]);

  return { scrollRef, contentRef, reveal };
}

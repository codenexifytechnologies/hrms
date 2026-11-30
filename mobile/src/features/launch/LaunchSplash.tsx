import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { AnimatedBrandMark } from '@/components/BrandLogo';
import { brand, fonts } from '@/theme/theme';

/**
 * Must match scripts/make-icons.py (SPLASH_IMAGE_WIDTH, MARK_DP) and app.json's expo-splash-screen "imageWidth": the
 * native splash draws the mark at exactly this size, so the first animated frame is identical to it (no jump, no flash).
 */
export const MARK_DP = 78;

/** Native: the native splash already showed the mark, so the sequence is shorter. Web has no native splash. */
const NATIVE = Platform.OS !== 'web';
const MIN_SHOW_MS = NATIVE ? 2100 : 2600;
const useNative = NATIVE; // transforms/opacity on the UI thread where available

const useAnim = (initial = 0) => useState(() => new Animated.Value(initial))[0];

const lerp = (v: Animated.Value, from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

type Props = {
  /** Fonts loaded and the saved session read: the screen behind (sign-in or Home) is ready to show. */
  ready: boolean;
  onDone: () => void;
};

/**
 * Launch splash, shown once per app start on top of the first screen:
 * the native splash (mark on navy) hands over to this identical frame, the mark zooms in with a soft glow and pulse,
 * "Codenexify Technologies" is revealed below it, then the whole layer fades out to sign-in or Home.
 *
 * It never adds a wait of its own beyond the ~2 s animation: the session check and the first screen (with its data
 * requests) run underneath at the same time. If start-up takes longer, the logo keeps pulsing until it is ready.
 */
export function LaunchSplash({ ready, onDone }: Props) {
  const appear = useAnim(NATIVE ? 1 : 0); // web: fade the mark in (native already shows it)
  const zoom = useAnim();
  const text = useAnim();
  const tag = useAnim();
  const exit = useAnim();
  const [minShown, setMinShown] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((r) => {
      if (cancelled) return;
      setReduced(r);
      if (r) {
        // Reduce motion: the finished layout, no movement; shown only briefly.
        [appear, zoom, text, tag].forEach((v) => v.setValue(1));
        timer = setTimeout(() => setMinShown(true), 700);
        return;
      }
      const t = (v: Animated.Value, duration: number, delay = 0, easing = Easing.out(Easing.cubic)) =>
        Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: useNative });
      Animated.parallel([
        t(appear, 450, 0),
        t(zoom, 750, NATIVE ? 150 : 1300, Easing.out(Easing.back(1.4))),
        t(text, 600, NATIVE ? 500 : 1650),
        t(tag, 650, NATIVE ? 800 : 1950),
      ]).start();
      timer = setTimeout(() => setMinShown(true), MIN_SHOW_MS);
    });
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [appear, zoom, text, tag]);

  useEffect(() => {
    if (!ready || !minShown) return;
    let done = false;
    const finish = () => { if (!done) { done = true; onDone(); } };
    // pointerEvents off as soon as the fade starts, so the screen underneath is usable straight away.
    const raf = requestAnimationFrame(() => setLeaving(true));
    Animated.timing(exit, { toValue: 1, duration: reduced ? 160 : 380, easing: Easing.in(Easing.quad), useNativeDriver: useNative }).start(finish);
    const fallback = setTimeout(finish, 1200); // never leave the overlay up if an animation callback is lost
    return () => { cancelAnimationFrame(raf); clearTimeout(fallback); };
  }, [ready, minShown, reduced, exit, onDone]);

  // First layout of this identical frame: now the native splash can go (no blank frame in between).
  const hideNative = () => { try { SplashScreen.hide(); } catch { /* web: nothing to hide */ } };

  return (
    <Animated.View
      onLayout={hideNative}
      pointerEvents={leaving ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, styles.root, { opacity: lerp(exit, 1, 0) }]}
      accessible accessibilityLabel="Codenexify Technologies" accessibilityRole="image"
    >
      <StatusBar style="light" />
      <Animated.View style={{ transform: [{ scale: lerp(exit, 1, 1.08) }] }}>
        {/* The column is exactly the mark's size, so the mark sits where the native splash drew it. */}
        <View style={styles.column}>
          <Animated.View style={[styles.glow, { opacity: lerp(zoom, 0, 1), transform: [{ scale: lerp(zoom, 0.55, 1) }] }]} />
          <Animated.View style={{ opacity: appear, transform: [{ translateY: lerp(zoom, 0, -46) }, { scale: lerp(zoom, NATIVE ? 1 : 0.86, 1.32) }] }}>
            <AnimatedBrandMark size={MARK_DP} drawn={NATIVE} />
          </Animated.View>
          <Animated.View style={[styles.textBlock, { opacity: text, transform: [{ translateY: lerp(text, 14, 0) }] }]}>
            <Text style={styles.word} allowFontScaling={false}>
              Code<Text style={{ color: brand.blueLight }}>nexify</Text>
            </Text>
            <Animated.View style={[styles.rule, { opacity: tag, transform: [{ scaleX: tag }] }]} />
            <Animated.Text style={[styles.tag, { opacity: tag }]} allowFontScaling={false}>TECHNOLOGIES</Animated.Text>
          </Animated.View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const MARK_W = MARK_DP * (820 / 864);

const styles = StyleSheet.create({
  root: { backgroundColor: brand.navy, alignItems: 'center', justifyContent: 'center', zIndex: 1000, elevation: 1000 },
  column: { width: MARK_W, height: MARK_DP, alignItems: 'center' },
  glow: {
    position: 'absolute', width: 260, height: 260, borderRadius: 130, top: MARK_DP / 2 - 130 - 46, left: MARK_W / 2 - 130,
    backgroundColor: 'rgba(91,140,255,0.10)', borderWidth: 1, borderColor: 'rgba(91,140,255,0.16)',
  },
  textBlock: { position: 'absolute', top: MARK_DP + 6, width: 320, alignItems: 'center' },
  word: { fontFamily: fonts.display, fontSize: 34, color: '#FFFFFF', letterSpacing: -0.6 },
  rule: { width: 56, height: 3, borderRadius: 2, backgroundColor: brand.blue, marginTop: 10 },
  tag: { marginTop: 10, color: 'rgba(255,255,255,0.72)', fontSize: 12, fontWeight: '700', letterSpacing: 5.5 },
});

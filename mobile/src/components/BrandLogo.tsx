import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { brand } from '@/theme/theme';

/**
 * The Codenexify brand mark, the same geometry as the web portal's _BrandMark (viewBox 120 80 820 864): a hexagonal "C"
 * with a link to an outer node. Hexagon and centre node use `ink`, the link and outer node use `node`.
 */
const VIEWBOX = '120 80 820 864';
const C_PATH = 'M832 327 512 142 192 327v370l320 185 320-185';
const C_LENGTH = 1850; // perimeter of the five sides, ~369.6 each
const BAR_LENGTH = 328;

/** One Animated.Value for the component's lifetime (created once, never read from a ref during render). */
const useAnim = (initial = 0) => useState(() => new Animated.Value(initial))[0];

/**
 * The value's current number, re-rendered as it animates. The SVG shapes take plain numbers this way, which works the same
 * on iOS, Android and web (animated SVG props leak native-only attributes into the DOM on web). The mark is tiny, so
 * re-rendering it per frame is cheap.
 */
function useValue(v: Animated.Value, initial = 0) {
  const [n, setN] = useState(initial);
  useEffect(() => {
    const id = v.addListener(({ value }) => setN(value));
    return () => v.removeListener(id);
  }, [v]);
  return n;
}

const reduceMotion = () => AccessibilityInfo.isReduceMotionEnabled().catch(() => false);

/** Static mark, for small places such as "Powered by". */
export function BrandMark({ size, ink = brand.navy, node = brand.blue }: { size: number; ink?: string; node?: string }) {
  return (
    <Svg width={size * (820 / 864)} height={size} viewBox={VIEWBOX}>
      <Path d={C_PATH} fill="none" stroke={ink} strokeWidth={92} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M512 512h328" stroke={node} strokeWidth={52} />
      <Circle cx={512} cy={512} r={76} fill={ink} />
      <Circle cx={840} cy={512} r={76} fill={node} />
    </Svg>
  );
}

/**
 * Animated mark: the hexagon draws itself, the link shoots out to the outer node, both nodes pop in, then the outer node
 * keeps sending out a soft pulse. With "reduce motion" on, it shows the finished mark straight away.
 * `drawn` starts from the finished mark (only the pulse runs): used when the native splash already showed the mark.
 */
export function AnimatedBrandMark({ size, ink = '#FFFFFF', node = brand.blueLight, loop = true, drawn = false }: { size: number; ink?: string; node?: string; loop?: boolean; drawn?: boolean }) {
  const start = drawn ? 1 : 0;
  const draw = useAnim(start);
  const bar = useAnim(start);
  const dots = useAnim(start);
  const pulse = useAnim();

  useEffect(() => {
    let cancelled = false;
    let pulseLoop: Animated.CompositeAnimation | undefined;
    void reduceMotion().then((reduced) => {
      if (cancelled) return;
      if (reduced) { draw.setValue(1); bar.setValue(1); dots.setValue(1); return; }
      const intro = drawn ? Animated.delay(250) : Animated.sequence([
        Animated.timing(draw, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
        Animated.parallel([
          Animated.spring(dots, { toValue: 1, friction: 4, tension: 90, useNativeDriver: false }),
          Animated.timing(bar, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
        ]),
      ]);
      intro.start(({ finished }) => {
        if (!finished || !loop || cancelled) return;
        pulseLoop = Animated.loop(Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: false }),
          Animated.delay(900),
        ]));
        pulseLoop.start();
      });
    });
    return () => { cancelled = true; pulseLoop?.stop(); };
  }, [draw, bar, dots, pulse, loop, drawn]);

  const d = useValue(draw, start);
  const b = useValue(bar, start);
  const r = Math.max(0, useValue(dots, start) * 76); // the spring overshoots a little, which gives the nodes their "pop"
  const p = useValue(pulse);
  const ringOpacity = p < 0.15 ? (p / 0.15) * 0.55 : 0.55 * (1 - (p - 0.15) / 0.85);

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size * (820 / 864)} height={size} viewBox={VIEWBOX}>
        <Circle cx={840} cy={512} r={76 + p * 94} fill="none" stroke={node} strokeWidth={14} opacity={ringOpacity} />
        <Path d={C_PATH} fill="none" stroke={ink} strokeWidth={92} strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray={`${C_LENGTH} ${C_LENGTH}`} strokeDashoffset={C_LENGTH * (1 - d)} />
        <Path d="M512 512h328" stroke={node} strokeWidth={52} strokeDasharray={`${BAR_LENGTH} ${BAR_LENGTH}`} strokeDashoffset={BAR_LENGTH * (1 - b)} />
        <Circle cx={512} cy={512} r={r} fill={ink} />
        <Circle cx={840} cy={512} r={r} fill={node} />
      </Svg>
    </View>
  );
}

/** Fades and slides a block in after `delay` ms. */
function useEntrance(delay: number) {
  const v = useAnim();
  useEffect(() => {
    let cancelled = false;
    void reduceMotion().then((reduced) => {
      if (cancelled) return;
      if (reduced) v.setValue(1);
      else Animated.timing(v, { toValue: 1, duration: 520, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
    });
    return () => { cancelled = true; };
  }, [v, delay]);
  return v;
}

/** "Powered by [mark] Codenexify HRMS", as in the portal's sidebar footer. */
export function PoweredBy({ ink, muted }: { ink: string; muted: string }) {
  const v = useEntrance(300);
  return (
    <Animated.View style={[styles.powered, { opacity: v }]} accessibilityLabel="Powered by Codenexify HRMS">
      <BrandMark size={16} ink={ink} node={brand.blue} />
      <Text style={[styles.poweredText, { color: muted }]}>
        Powered by <Text style={{ color: ink, fontWeight: '800' }}>Code<Text style={{ color: brand.blue }}>nexify</Text></Text> HRMS
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  powered: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  poweredText: { fontSize: 12, fontWeight: '500' },
});

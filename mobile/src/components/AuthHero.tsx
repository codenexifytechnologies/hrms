import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimatedBrandMark } from '@/components/BrandLogo';
import { T } from '@/components/ui';
import { brand, spacing } from '@/theme/theme';

/** Fades and lifts a block into place after `delay` ms (instant with "reduce motion"). */
function useRise(delay: number) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduced) => {
      if (cancelled) return;
      if (reduced) v.setValue(1);
      else Animated.timing(v, { toValue: 1, duration: 560, delay, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
    });
    return () => { cancelled = true; };
  }, [v, delay]);
  return { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };
}

type Props = {
  title: ReactNode;
  subtitle: string;
  /** Tablet / landscape: left-aligned panel beside the form. */
  wide?: boolean;
  onBack?: () => void;
  backLabel?: string;
  /** Extra content under the subtitle (e.g. feature list on tablets); it rises in last. */
  children?: ReactNode;
};

/**
 * Navy header of the sign-in and password screens: the Codenexify mark draws itself (hexagon, link, nodes, then a soft
 * pulse), and the title, subtitle and extras rise into place one after another.
 */
export function AuthHero({ title, subtitle, wide, onBack, backLabel = 'Back', children }: Props) {
  const insets = useSafeAreaInsets();
  const titleIn = useRise(900);
  const subIn = useRise(1050);
  const extraIn = useRise(1250);
  const align = wide ? 'flex-start' : 'center';
  const textAlign = wide ? 'left' : 'center';

  return (
    <View style={[styles.hero, wide ? styles.heroWide : { paddingTop: insets.top + (onBack ? spacing.md : spacing.xxl) }]}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel={backLabel}
          style={[styles.back, wide && { position: 'absolute', top: insets.top + spacing.xl, left: 56 }]}>
          <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
        </Pressable>
      ) : null}
      <View style={{ alignItems: align, marginTop: onBack && !wide ? spacing.md : 0 }}>
        <View style={styles.markHalo}>
          <AnimatedBrandMark size={wide ? 76 : 64} />
        </View>
        <Animated.View style={[{ marginTop: spacing.lg }, titleIn]}>
          <T v="display" color="#FFFFFF" style={{ textAlign }} accessibilityRole="header">{title}</T>
        </Animated.View>
        <Animated.View style={subIn}>
          <T color="rgba(255,255,255,0.78)" style={{ marginTop: spacing.sm, maxWidth: 420, textAlign }}>{subtitle}</T>
        </Animated.View>
        {children ? <Animated.View style={[{ alignSelf: 'stretch' }, extraIn]}>{children}</Animated.View> : null}
      </View>
    </View>
  );
}

/** "Codenexify HRMS" with the brand's two-tone wordmark (as on the web portal). */
export function BrandTitle() {
  return (
    <>
      Code<T v="display" color={brand.blueLight}>nexify</T> HRMS
    </>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: brand.navy, paddingHorizontal: spacing.xxl, paddingBottom: spacing.xxxl + spacing.xl },
  heroWide: { flex: 1, justifyContent: 'center', paddingHorizontal: 56 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  markHalo: { padding: 14, borderRadius: 28, backgroundColor: 'rgba(91,140,255,0.10)', borderWidth: 1, borderColor: 'rgba(91,140,255,0.18)' },
});

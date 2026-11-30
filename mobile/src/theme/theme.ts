/** Design tokens: Codenexify brand (navy + blue) with light and dark palettes. */
export const brand = {
  navy: '#0B1F3A',
  blue: '#1F5EFF',
  blueLight: '#5B8CFF',
};

export type Palette = {
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textOnAccent: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  shadow: string;
  overlay: string;
};

const light: Omit<Palette, 'accent' | 'accentSoft'> = {
  background: '#F4F6FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F0F3F9',
  border: '#E1E6F0',
  text: '#101828',
  textMuted: '#5B6478',
  textOnAccent: '#FFFFFF',
  success: '#0E9F6E',
  successSoft: '#E3F6EE',
  warning: '#B7791F',
  warningSoft: '#FDF3DC',
  danger: '#D92D20',
  dangerSoft: '#FDECEA',
  info: '#2563EB',
  infoSoft: '#E7EEFE',
  shadow: 'rgba(16, 24, 40, 0.08)',
  overlay: 'rgba(11, 31, 58, 0.45)',
};

const dark: Omit<Palette, 'accent' | 'accentSoft'> = {
  background: '#0A1220',
  surface: '#121C2E',
  surfaceAlt: '#18243A',
  border: '#24324C',
  text: '#EEF2F8',
  textMuted: '#9AA6BC',
  textOnAccent: '#FFFFFF',
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.14)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.14)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  info: '#60A5FA',
  infoSoft: 'rgba(96, 165, 250, 0.14)',
  shadow: 'rgba(0, 0, 0, 0.35)',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

/** Mixes a hex colour with white/black: amount 0..1. */
function mix(hex: string, target: string, amount: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(hex);
  const [r2, g2, b2] = p(target);
  const c = (a: number, b: number) => Math.round(a + (b - a) * amount).toString(16).padStart(2, '0');
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}

const isHex = (v: string | null | undefined): v is string => !!v && /^#[0-9a-fA-F]{6}$/.test(v);

export function buildPalette(scheme: 'light' | 'dark', brandColor?: string | null): Palette {
  const base = scheme === 'dark' ? dark : light;
  const accent = isHex(brandColor) ? brandColor : brand.blue;
  // In dark mode a deep brand colour is lifted so text and icons stay readable.
  const accentShown = scheme === 'dark' ? mix(accent, '#FFFFFF', 0.25) : accent;
  return {
    ...base,
    accent: accentShown,
    accentSoft: scheme === 'dark' ? mix(accent, '#0A1220', 0.78) : mix(accent, '#FFFFFF', 0.88),
  };
}

/** Display face for greetings and big numbers (loaded in the root layout); everything else uses the system font. */
export const fonts = {
  display: 'BricolageGrotesque_700Bold',
  displaySemi: 'BricolageGrotesque_600SemiBold',
} as const;

/** The workday palette used by the home hero: night sky, sunlight, worked time. */
export const day = {
  night: '#0B1F3A',
  nightDeep: '#081629',
  sun: '#F5B841',
  sunGlow: 'rgba(245, 184, 65, 0.28)',
  worked: '#2FB67C',
  mist: '#EEF2F8',
} as const;

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

export const type = {
  display: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.4 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.2 },
  heading: { fontSize: 17, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, fontWeight: '600' as const },
  small: { fontSize: 13, fontWeight: '400' as const },
  caption: { fontSize: 12, fontWeight: '500' as const, letterSpacing: 0.2 },
};

/** Window-size classes (Material-style): phone, large phone / small tablet, tablet / landscape. */
export type SizeClass = 'compact' | 'medium' | 'expanded';
export const breakpoints = { medium: 600, expanded: 900 } as const;
export const sizeClassFor = (width: number): SizeClass =>
  width >= breakpoints.expanded ? 'expanded' : width >= breakpoints.medium ? 'medium' : 'compact';

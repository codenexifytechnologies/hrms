import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { buildPalette, sizeClassFor, type Palette, type SizeClass } from './theme';
import { storage } from '@/lib/storage';

export type Appearance = 'system' | 'light' | 'dark';

type ThemeValue = {
  colors: Palette;
  scheme: 'light' | 'dark';
  appearance: Appearance;
  setAppearance: (a: Appearance) => void;
  setBrandColor: (c: string | null) => void;
  sizeClass: SizeClass;
  width: number;
  height: number;
  isLandscape: boolean;
  /** Number of columns for card grids at the current width. */
  columns: number;
};

const ThemeContext = createContext<ThemeValue | null>(null);
const APPEARANCE_KEY = 'cnx.appearance';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const { width, height } = useWindowDimensions();
  const [appearance, setAppearanceState] = useState<Appearance>('system');
  const [brandColor, setBrandColor] = useState<string | null>(null);

  useEffect(() => {
    storage.get(APPEARANCE_KEY).then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setAppearanceState(v);
    });
  }, []);

  const setAppearance = useCallback((a: Appearance) => {
    setAppearanceState(a);
    void storage.set(APPEARANCE_KEY, a);
  }, []);

  const scheme: 'light' | 'dark' = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  const colors = useMemo(() => buildPalette(scheme, brandColor), [scheme, brandColor]);

  // Root background behind the app (visible during navigation transitions and on Android edge-to-edge).
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  const sizeClass = sizeClassFor(width);
  const value = useMemo<ThemeValue>(
    () => ({
      colors, scheme, appearance, setAppearance, setBrandColor, sizeClass, width, height,
      isLandscape: width > height,
      columns: sizeClass === 'expanded' ? 3 : sizeClass === 'medium' ? 2 : 1,
    }),
    [colors, scheme, appearance, setAppearance, sizeClass, width, height],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}

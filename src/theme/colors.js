import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Easing, Platform, useColorScheme } from 'react-native';

const FONT_STACK = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

// Inspired by OwnBank's clean look: white page, soft grey tiles, black pill
// buttons, and bright green / yellow / black accent tiles.
const BRAND_GREEN = '#0A7339';

export const Colors = {
  // Green for links, active tabs and icons; black for primary buttons.
  primary: BRAND_GREEN,
  primaryDark: '#075C2D',
  primaryAction: '#0D0F12',
  primaryActionPressed: '#2A2D33',
  primarySoft: '#E5F8EC',
  primaryLight: '#E5F8EC',
  heroSurface: '#FFFFFF',
  heroBorder: '#ECEEF1',
  navy: '#0D0F12',
  navyMid: '#1A1D22',
  cyan: '#0E7490',
  cyanBright: '#0E7490',
  cyanSoft: '#ECF8FB',
  blue: BRAND_GREEN,
  blueDark: '#075C2D',
  blueSoft: '#E5F8EC',
  purple: '#5B3CC4',
  purpleSoft: '#EFE9FD',
  // White page; content sits on soft grey tiles with no borders or shadows.
  background: '#FFFFFF',
  surface: '#F4F5F7',
  // Raised layers (sheets, dialogs, the tab bar, the active segment).
  elevated: '#FFFFFF',
  text: '#0D0F12',
  muted: '#5B616E',
  divider: '#E5E7EB',
  amber: '#A15C07',
  amberBright: '#D97706',
  amberBg: '#FFF7E0',
  amberSoft: '#FFF7E0',
  red: '#C0262D',
  redBg: '#FEF0F0',
  dangerAction: '#C0262D',
  dangerActionPressed: '#9F1F25',
  white: '#FFFFFF',
  onPrimary: '#FFFFFF',
  overlay: 'rgba(13,15,18,0.5)',

  success: '#15803D',
  successBg: '#EAF8EF',
  warning: '#A15C07',
  warningBg: '#FFF7E0',
  error: '#C0262D',
  errorBg: '#FEF0F0',
  info: '#3D4350',
  infoBg: '#EEF0F3',
  notification: '#E5372E',
  textPrimary: '#0D0F12',
  textSecondary: '#30343B',
  border: '#ECEEF1',
  borderStrong: '#D8DBE0',
  surfaceMuted: '#EAECEF',
  ink: '#0D0F12',
  gray: '#7B818C',
  // Soft initials backgrounds; each patient keeps the same one everywhere.
  avatarTints: [
    { bg: '#E3F7EA', fg: '#0F6B37' },
    { bg: '#FFF4D1', fg: '#7A5200' },
    { bg: '#E8EEFD', fg: '#1F4FB8' },
    { bg: '#F1EBFC', fg: '#6941C6' },
    { bg: '#FCEBEF', fg: '#B42D52' },
    { bg: '#E5F3F6', fg: '#16707F' },
  ],
  // Accent pairs for tool icons, stats and charts. Each fg passes 4.5:1 on its bg.
  accents: {
    green: { bg: '#E3F7EA', fg: '#0F6B37', solid: '#22C55E' },
    yellow: { bg: '#FFF4D1', fg: '#7A5200', solid: '#F5C518' },
    blue: { bg: '#E8EEFD', fg: '#1F4FB8', solid: '#3B6FE6' },
    violet: { bg: '#EFE9FD', fg: '#5B3CC4', solid: '#7C5CE6' },
    teal: { bg: '#E2F4F1', fg: '#0F6E62', solid: '#14A38F' },
    amber: { bg: '#FDF1E2', fg: '#94450A', solid: '#E58A1F' },
    rose: { bg: '#FCE9EE', fg: '#A8264B', solid: '#E0496F' },
  },
  heroGradient: ['#46E388', '#1FBF62'],
  // Solid bento tiles. Text colours pass 4.5:1 on their tile.
  tiles: {
    green: { bg: '#3DDC7E', fg: '#04230F', muted: 'rgba(4,35,15,0.72)' },
    amber: { bg: '#FFD84D', fg: '#2B2100', muted: 'rgba(43,33,0,0.72)' },
    ink: { bg: '#0D0F12', fg: '#FFFFFF', muted: 'rgba(255,255,255,0.7)' },
  },
};

const DarkColors = {
  ...Colors,
  primary: '#4ADE80',
  primaryDark: '#86EFAC',
  primaryAction: '#3DDC7E',
  primaryActionPressed: '#30C26C',
  primarySoft: '#11271A',
  primaryLight: '#11271A',
  heroSurface: '#16181C',
  heroBorder: '#24272D',
  navy: '#0B0C0F',
  navyMid: '#16181C',
  cyan: '#38BDF8',
  cyanBright: '#7DD3FC',
  cyanSoft: '#16242E',
  blue: '#4ADE80',
  blueDark: '#86EFAC',
  blueSoft: '#11271A',
  purple: '#A78BFA',
  purpleSoft: '#241D36',
  background: '#0B0C0F',
  surface: '#16181C',
  elevated: '#1C1F24',
  text: '#F3F4F6',
  muted: '#A3A9B4',
  divider: '#24272D',
  amber: '#F5C04A',
  amberBright: '#FACC15',
  amberBg: '#2A2210',
  amberSoft: '#2A2210',
  red: '#F87171',
  redBg: '#2A1618',
  dangerAction: '#DC2626',
  dangerActionPressed: '#B91C1C',
  // Text on the green primary button.
  onPrimary: '#04230F',
  overlay: 'rgba(0,0,0,0.7)',
  success: '#4ADE80',
  successBg: '#11271A',
  warning: '#F5C04A',
  warningBg: '#2A2210',
  error: '#F87171',
  errorBg: '#2A1618',
  info: '#C9CDD6',
  infoBg: '#1F2228',
  notification: '#F87171',
  textPrimary: '#F3F4F6',
  textSecondary: '#D0D4DB',
  border: '#24272D',
  borderStrong: '#353A42',
  surfaceMuted: '#1F2228',
  ink: '#F3F4F6',
  gray: '#757B86',
  avatarTints: [
    { bg: '#13291C', fg: '#86E0A8' },
    { bg: '#2A2410', fg: '#F2D27A' },
    { bg: '#1B2438', fg: '#9DB8F8' },
    { bg: '#241D36', fg: '#C4B1F5' },
    { bg: '#2E1820', fg: '#F2A0B6' },
    { bg: '#142A2F', fg: '#7FCCDA' },
  ],
  accents: {
    green: { bg: '#13291C', fg: '#86E0A8', solid: '#4ADE80' },
    yellow: { bg: '#2A2410', fg: '#F2D27A', solid: '#FACC15' },
    blue: { bg: '#1B2438', fg: '#9DB8F8', solid: '#7AA2F7' },
    violet: { bg: '#241D36', fg: '#C4B1F5', solid: '#A78BFA' },
    teal: { bg: '#132925', fg: '#6FD6C4', solid: '#2DD4BF' },
    amber: { bg: '#2C2015', fg: '#F2B47A', solid: '#F5A524' },
    rose: { bg: '#2E1820', fg: '#F2A0B6', solid: '#FB7185' },
  },
  heroGradient: ['#38D677', '#1A9E52'],
  tiles: {
    green: { bg: '#34CF74', fg: '#04230F', muted: 'rgba(4,35,15,0.75)' },
    amber: { bg: '#F2C94C', fg: '#231A00', muted: 'rgba(35,26,0,0.75)' },
    ink: { bg: '#23262E', fg: '#FFFFFF', muted: 'rgba(255,255,255,0.7)' },
  },
};

/**
 * Labels, tags and status pills use the app's own solid colours (the bright
 * green and yellow of the Home tiles, and black) instead of pale tints.
 */
function makePills(colors) {
  return {
    green: { bg: colors.tiles.green.bg, fg: colors.tiles.green.fg },
    yellow: { bg: colors.tiles.amber.bg, fg: colors.tiles.amber.fg },
    ink: { bg: colors.tiles.ink.bg, fg: colors.tiles.ink.fg },
    neutral: { bg: colors.surfaceMuted, fg: colors.text },
  };
}
Colors.pills = makePills(Colors);
DarkColors.pills = makePills(DarkColors);

const PILL_FOR_TONE = { green: 'green', teal: 'green', yellow: 'yellow', amber: 'yellow', rose: 'ink', blue: 'ink', violet: 'ink' };

/** The pill colours for an accent tone name (green, amber, rose…) or a pill name. */
export function pillFor(colors, tone) {
  return colors.pills[tone] || colors.pills[PILL_FOR_TONE[tone]] || colors.pills.neutral;
}

/** Status pills: reviewed is green, waiting is yellow, flagged is black. */
export function statusPill(colors, status) {
  if (status === 'Reviewed') return colors.pills.green;
  if (status === 'Flagged') return colors.pills.ink;
  if (status === 'Processing' || status === 'Example') return colors.pills.neutral;
  return colors.pills.yellow;
}

const THEME_MODE_KEY = '@prescription_reader:theme_mode';
const THEME_MODES = ['system', 'light', 'dark'];
export const AppThemeContext = createContext(null);

export function AppThemeProvider({ children }) {
  const systemScheme = useColorScheme() || 'light';
  const [themeMode, setThemeModeState] = useState('system');
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const readPreference = useCallback(async () => {
    const savedMode = await AsyncStorage.getItem(THEME_MODE_KEY);
    return THEME_MODES.includes(savedMode) ? savedMode : 'system';
  }, []);

  useEffect(() => {
    let active = true;
    readPreference()
      .then((mode) => {
        if (!active) return;
        setThemeModeState(mode);
        setLoadError(null);
      })
      .catch((error) => {
        if (active) setLoadError(error);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [readPreference]);

  const reload = useCallback(async () => {
    setReady(false);
    setLoadError(null);
    try {
      setThemeModeState(await readPreference());
    } catch (error) {
      setLoadError(error);
    } finally {
      setReady(true);
    }
  }, [readPreference]);

  const setThemeMode = useCallback(async (nextMode) => {
    if (!THEME_MODES.includes(nextMode)) {
      throw new TypeError(`Unsupported theme mode: ${nextMode}`);
    }
    await AsyncStorage.setItem(THEME_MODE_KEY, nextMode);
    setThemeModeState(nextMode);
    setLoadError(null);
  }, []);

  const isDark = (themeMode === 'system' ? systemScheme : themeMode) === 'dark';
  const value = useMemo(
    () => ({
      colors: isDark ? DarkColors : Colors,
      spacing: Spacing,
      radius: Radius,
      typography: Typography,
      icon: Icon,
      layout: Layout,
      shadow: Shadow,
      motion: Motion,
      themeMode,
      setThemeMode,
      systemScheme,
      isDark,
      ready,
      loadError,
      reload,
    }),
    [isDark, loadError, ready, reload, setThemeMode, systemScheme, themeMode]
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export const Spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  page: 16,
  lg: 24,
  section: 24,
  xl: 32,
  xxl: 40,
};

export const Radius = {
  xs: 4,
  sm: 8,
  control: 14,
  md: 14,
  card: 20,
  lg: 20,
  xl: 24,
  tile: 24,
  sheet: 24,
  badge: 999,
  full: 999,
};

export const Typography = {
  // Set per weight by src/theme/fonts.js; leave undefined here.
  family: undefined,
  fontStack: FONT_STACK,
  size: {
    caption: 13,
    label: 13,
    small: 14,
    body: 15,
    subtitle: 17,
    section: 17,
    page: 17,
    title: 22,
    display: 28,
  },
  weight: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
  tracking: {
    tight: -0.4,
    snug: -0.2,
  },
  lineHeight: {
    caption: 18,
    label: 18,
    small: 20,
    body: 22,
    subtitle: 24,
    section: 24,
    page: 24,
    title: 28,
    display: 34,
  },
  numeric: {
    fontVariant: ['tabular-nums'],
  },
};

// Rounded outline icons, a touch bolder for a friendly, clear look.
export const Icon = {
  size: 20,
  strokeWidth: 2,
};

export const Layout = {
  hairline: 1,
  touchTarget: 44,
  controlHeight: 48,
  inputHeight: 48,
  headerHeight: 52,
  appHeaderHeight: 56,
  avatar: 36,
  profileAvatar: 52,
  listRowHeight: 64,
  sectionHeaderHeight: 32,
  icon: Icon.size,
  pagePadding: Spacing.page,
  cardPadding: Spacing.md,
  sectionGap: Spacing.md + Spacing.xxs,
  // The tab bar is a floating pill: its height, its gap above the bottom edge
  // on phones without a home bar, and how far it tucks into the home-bar area
  // (so it sits just above the home indicator, like Facebook's tab bar).
  bottomNavHeight: 68,
  navBottom: 12,
  navInsetTuck: 14,
  navMaxWidth: 400,
  navHorizontalInset: 16,
  scrollBottomPadding: 132,
};

const CARD_SHADOW_CSS = 'none';
const NAV_SHADOW_CSS = '0 8px 24px rgba(11,13,18,.10)';

export const Shadow = {
  // Cards are flat: the grey tile on the white page is enough separation.
  card: {},
  nav:
    Platform.OS === 'web'
      ? { boxShadow: NAV_SHADOW_CSS }
      : {
          shadowColor: '#0B0D12',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.1,
          shadowRadius: 24,
          elevation: 6,
        },
  css: {
    card: CARD_SHADOW_CSS,
    nav: NAV_SHADOW_CSS,
  },
};

export const Motion = {
  duration: 150,
  easing: Easing.out(Easing.cubic),
  webTransition: {
    transitionProperty: 'background-color, border-color, opacity, transform',
    transitionDuration: '150ms',
    transitionTimingFunction: 'ease-out',
  },
};

export const CSS_VARIABLES = {
  '--shadow-card': Shadow.css.card,
  '--shadow-nav': Shadow.css.nav,
  '--font-family': FONT_STACK,
  '--radius-card': `${Radius.card}px`,
  '--radius-control': `${Radius.control}px`,
  '--control-height': `${Layout.controlHeight}px`,
  '--page-padding': `${Spacing.page}px`,
  '--section-gap': `${Spacing.section}px`,
  '--icon-size': `${Icon.size}px`,
  '--icon-stroke': `${Icon.strokeWidth}`,
};

const getCSSColorVariables = (colors) => ({
  '--primary': colors.primary,
  '--primary-dark': colors.primaryDark,
  '--primary-action': colors.primaryAction,
  '--primary-soft': colors.primarySoft,
  '--blue': colors.blue,
  '--blue-dark': colors.blueDark,
  '--blue-soft': colors.blueSoft,
  '--purple': colors.purple,
  '--bg': colors.background,
  '--surface': colors.surface,
  '--text': colors.text,
  '--muted': colors.muted,
  '--divider': colors.divider,
  '--amber': colors.amberBright,
  '--amber-bg': colors.amberBg,
  '--amber-soft': colors.amberSoft,
  '--purple-soft': colors.purpleSoft,
  '--red': colors.red,
  '--red-bg': colors.redBg,
});

export function useThemeVariables() {
  const theme = useAppTheme();
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    const root = document.documentElement;
    const variables = { ...CSS_VARIABLES, ...getCSSColorVariables(theme.colors) };
    Object.entries(variables).forEach(([name, value]) => {
      root.style.setProperty(name, value);
    });
    root.style.setProperty('color-scheme', theme.isDark ? 'dark' : 'light');
    // Browser toolbar colour follows the in-app appearance setting, not just the OS.
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', theme.colors.background);
    });
    if (document.body) {
      document.body.style.backgroundColor = theme.colors.background;
      document.body.style.color = theme.colors.text;
      document.body.style.fontFamily = FONT_STACK;
    }
    if (!document.getElementById('scango-motion-style') && document.head) {
      const style = document.createElement('style');
      style.id = 'scango-motion-style';
      style.textContent =
        '@media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; } }';
      document.head.appendChild(style);
    }
    return undefined;
  }, [theme.colors, theme.isDark]);
}

export function useAppTheme() {
  const theme = useContext(AppThemeContext);
  if (!theme) {
    throw new Error('useAppTheme must be used within AppThemeProvider.');
  }
  return theme;
}

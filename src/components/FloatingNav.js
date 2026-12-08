import React, { useEffect, useMemo, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock3, Home, LayoutGrid, ScanLine, Workflow } from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { navBottomOffset } from '../utils/navLayout';

const TABS = [
  { name: 'Home', labelKey: 'tabs.home', Icon: Home },
  { name: 'Flow', labelKey: 'tabs.flow', Icon: Workflow },
  { name: 'Scan', labelKey: 'tabs.scan', Icon: ScanLine },
  { name: 'History', labelKey: 'tabs.history', Icon: Clock3 },
  { name: 'Services', labelKey: 'tabs.services', Icon: LayoutGrid },
];

/**
 * @param {{
 *   state?: { routes: Array<{ name: string }>; index?: number };
 *   navigation?: { navigate: (name: string, params?: object) => void };
 * }} props
 */
export default function FloatingNav({ state, navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [focusedTab, setFocusedTab] = useState(null);
  const activeRoute = state?.routes?.[state.index ?? 0];

  useEffect(() => {
    const show = () => setKeyboardVisible(true);
    const hide = () => setKeyboardVisible(false);
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove?.());
  }, []);

  if (!activeRoute || keyboardVisible) return null;

  return (
    <View
      style={[
        styles.wrapper,
        Platform.OS !== 'web' && { paddingBottom: navBottomOffset(insets.bottom, theme.layout) },
      ]}
      pointerEvents="box-none"
      accessible
      accessibilityRole="tablist"
      accessibilityLabel="Primary navigation"
    >
      <View style={styles.container}>
        <View style={styles.edge} />
        {TABS.map(({ name, labelKey, Icon }) => {
          const label = t(labelKey);
          const focused = activeRoute.name === name;
          const commonProps = {
            onPress: () =>
              navigation?.navigate(
                name,
                name === 'Scan' ? { initialMode: 'camera' } : undefined
              ),
            onFocus: () => setFocusedTab(name),
            onBlur: () => setFocusedTab(null),
            accessibilityRole: 'tab',
            accessibilityState: { selected: focused },
            accessibilityLabel: `${label} tab`,
          };

          if (name === 'Scan') {
            // Only the green circle is tappable. Half a gap either side of it
            // is a dead zone, so a tap meant for Scan doesn't open Flow or
            // History, and the other way round.
            return (
              <View key={name} style={styles.scanSlot} pointerEvents="box-none">
                <Pressable {...commonProps} style={[styles.scanTab, focusedTab === name && styles.focused]}>
                  {({ pressed, hovered }) => (
                    <View
                      style={[
                        styles.scanButton,
                        hovered && styles.scanButtonHovered,
                        pressed && styles.scanButtonPressed,
                      ]}
                    >
                      <Icon size={26} color={theme.colors.tiles.green.fg} strokeWidth={2.4} />
                    </View>
                  )}
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable
              key={name}
              {...commonProps}
              style={({ hovered }) => [
                styles.tab,
                hovered && styles.tabHovered,
                focused && styles.tabSelected,
                focusedTab === name && styles.focused,
              ]}
            >
              {({ pressed }) => (
                <View style={[styles.tabInner, pressed && styles.tabPressed]}>
                  <Icon
                    size={ICON_SIZE}
                    color={focused || pressed ? NAV_ACTIVE : NAV_IDLE}
                    strokeWidth={focused ? 2.4 : 2}
                  />
                  <View style={[styles.dot, focused && styles.dotActive]} />
                </View>
              )}
            </Pressable>
          );
        })}
        <View style={styles.edge} />
      </View>
    </View>
  );
}

const SCAN_SIZE = 56;
const ICON_SIZE = 24;
const TAB_SIZE = 48; // minimum touch width of an icon tab
// The pill is dark in both themes, so its icons are light.
const NAV_ACTIVE = '#FFFFFF';
const NAV_IDLE = 'rgba(255,255,255,0.5)';

const createStyles = ({ colors, radius, layout, motion }) =>
  StyleSheet.create({
    // Transparent strip across the bottom; only the pill inside is drawn.
    wrapper: {
      position: Platform.OS === 'web' ? 'fixed' : 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      paddingHorizontal: layout.navHorizontalInset,
      paddingBottom:
        Platform.OS === 'web'
          ? `max(${layout.navBottom}px, calc(env(safe-area-inset-bottom) - ${layout.navInsetTuck}px))`
          : 0,
      zIndex: 20,
    },
    // The floating pill.
    container: {
      width: '100%',
      maxWidth: layout.navMaxWidth,
      height: layout.bottomNavHeight,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 4,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.ink.bg,
      borderWidth: layout.hairline,
      borderColor: 'rgba(255,255,255,0.08)',
      ...Shadow.nav,
    },
    // Even spacing. Each icon tab starts at its 48 dp touch width (24 dp of
    // that is padding around the icon); the Scan slot starts at the circle plus
    // the same 24 dp; each end starts at half of it. Then every slot gets one
    // equal share of the free space (the ends half a share). So the visible gap
    // between any two neighbours, and at both ends, is the same, whether the
    // neighbour is a 24 dp icon or the 56 dp Scan button.
    edge: { flexGrow: 0.5, flexShrink: 1, flexBasis: (TAB_SIZE - ICON_SIZE) / 2 },
    // Icon tabs, with a small green dot under the active one.
    tab: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: TAB_SIZE,
      minWidth: TAB_SIZE,
      height: layout.bottomNavHeight - 8,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingTop: 5,
      borderRadius: radius.full,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    tabSelected: {},
    tabHovered: {
      backgroundColor: 'rgba(255,255,255,0.08)',
    },
    tabInner: { alignItems: 'center', gap: 5, ...(Platform.OS === 'web' ? motion.webTransition : null) },
    tabPressed: { transform: [{ scale: 0.88 }] },
    dot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: 'transparent' },
    dotActive: { backgroundColor: colors.tiles.green.bg },
    // The round green Scan button sits in the middle of the pill. Only the
    // circle can be tapped; about 18 dp either side of it is a dead zone, so
    // Flow and History are not hit by mistake.
    scanSlot: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: SCAN_SIZE + TAB_SIZE - ICON_SIZE,
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    scanTab: {
      width: SCAN_SIZE,
      height: SCAN_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: SCAN_SIZE / 2,
    },
    scanButton: {
      width: SCAN_SIZE,
      height: SCAN_SIZE,
      borderRadius: SCAN_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    scanButtonHovered: { opacity: 0.92 },
    scanButtonPressed: { transform: [{ scale: 0.94 }] },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 1,
      outlineStyle: 'solid',
    },
  });

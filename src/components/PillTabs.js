import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';
import { animateNextLayout } from '../utils/motion';

/**
 * A scrolling row of pill tabs, each with a count bubble. The selected pill is
 * filled green; the rest sit on the surface colour. Used by the Help Center
 * (topics, FAQ, search results), the History and Patients filters and the Flow steps.
 *
 * `bleed` is the side padding of the parent: the row scrolls out to the screen
 * edge, so a cut-off pill shows that there is more.
 *
 * @param {{
 *   items: Array<{ key: string; label: string; count: number; accessibilityLabel?: string }>;
 *   value: string;
 *   onChange: (key: string) => void;
 *   accessibilityLabel?: string;
 *   bleed?: number;
 *   style?: object;
 * }} props
 */
export default function PillTabs({ items, value, onChange, accessibilityLabel, bleed = 0, style }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const scrollRef = useRef(null);
  const pillX = useRef({});
  const rowWidth = useRef(0);

  // Keep the selected pill in view, e.g. when Flow changes step as you scroll,
  // and start from the left again when the set of pills changes.
  const signature = items.map((item) => `${item.key}:${item.label}`).join('|');
  useEffect(() => {
    const pill = pillX.current[value];
    if (!pill || !rowWidth.current) {
      scrollRef.current?.scrollTo({ x: 0, animated: false });
      return;
    }
    const x = Math.max(0, pill.x + pill.width / 2 - rowWidth.current / 2);
    scrollRef.current?.scrollTo({ x, animated: true });
  }, [value, signature]);

  return (
    <ScrollView
      ref={scrollRef}
      onLayout={(event) => {
        rowWidth.current = event.nativeEvent.layout.width;
      }}
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, { marginHorizontal: -bleed }, style]}
      contentContainerStyle={[styles.row, { paddingHorizontal: bleed }]}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
    >
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => {
              if (item.key === value) return;
              // Let the list below change smoothly instead of jumping.
              animateNextLayout();
              onChange(item.key);
            }}
            onLayout={(event) => {
              pillX.current[item.key] = event.nativeEvent.layout;
            }}
            style={({ pressed }) => [styles.pill, selected && styles.pillActive, pressed && styles.pressed]}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={item.accessibilityLabel || `${item.label}, ${item.count}`}
          >
            <Text style={[styles.label, selected && styles.labelActive]} numberOfLines={1}>
              {item.label}
            </Text>
            <View style={[styles.count, selected && styles.countActive]}>
              <Text style={[styles.countText, selected && styles.countTextActive]}>{item.count}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    // A horizontal row must not stretch to fill the height.
    scroll: { flexGrow: 0, flexShrink: 0 },
    row: { gap: spacing.xs },
    pill: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingLeft: spacing.md,
      paddingRight: 6,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    pillActive: { backgroundColor: colors.tiles.green.bg },
    pressed: { opacity: 0.75, transform: [{ scale: 0.96 }] },
    label: { fontSize: 15, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    labelActive: { fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    count: {
      minWidth: 28,
      height: 28,
      paddingHorizontal: 6,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    countActive: { backgroundColor: 'rgba(4,35,15,0.14)' },
    countText: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      color: colors.muted,
      ...typography.numeric,
    },
    countTextActive: { color: colors.tiles.green.fg },
  });

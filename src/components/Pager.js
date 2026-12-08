import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { visiblePages } from '../utils/paging';


/**
 * Previous / next buttons with page numbers, in the app's colours: the
 * current page is the green pill, the arrows are black circles.
 *
 * @param {{ page: number; pageCount: number; onChange: (page: number) => void }} props
 */
export default function Pager({ page, pageCount, onChange }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { tiles, muted } = theme.colors;
  if (pageCount <= 1) return null;

  const first = page === 0;
  const last = page === pageCount - 1;

  return (
    <View style={styles.bar} accessibilityRole="toolbar" accessibilityLabel={`Page ${page + 1} of ${pageCount}`}>
      <Pressable
        style={({ pressed }) => [styles.arrow, first && styles.arrowDisabled, pressed && styles.pressed]}
        onPress={() => onChange(page - 1)}
        disabled={first}
        accessibilityRole="button"
        accessibilityLabel="Previous page"
        accessibilityState={{ disabled: first }}
        hitSlop={4}
      >
        <ChevronLeft size={20} color={first ? muted : tiles.ink.fg} strokeWidth={2.4} />
      </Pressable>

      <View style={styles.numbers}>
        {visiblePages(page, pageCount).map((item) =>
          typeof item === 'number' ? (
            <Pressable
              key={item}
              style={({ pressed }) => [styles.number, item === page && styles.numberActive, pressed && styles.pressed]}
              onPress={() => onChange(item)}
              accessibilityRole="button"
              accessibilityLabel={`Page ${item + 1}`}
              accessibilityState={{ selected: item === page }}
            >
              <Text style={[styles.numberText, item === page && styles.numberTextActive]}>{item + 1}</Text>
            </Pressable>
          ) : (
            <Text key={item} style={styles.gap}>
              …
            </Text>
          ),
        )}
      </View>

      <Pressable
        style={({ pressed }) => [styles.arrow, last && styles.arrowDisabled, pressed && styles.pressed]}
        onPress={() => onChange(page + 1)}
        disabled={last}
        accessibilityRole="button"
        accessibilityLabel="Next page"
        accessibilityState={{ disabled: last }}
        hitSlop={4}
      >
        <ChevronRight size={20} color={last ? muted : tiles.ink.fg} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

const createStyles = ({ colors, radius, typography }) =>
  StyleSheet.create({
    bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingVertical: 4 },
    arrow: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.ink.bg,
    },
    arrowDisabled: { backgroundColor: colors.surface },
    pressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
    numbers: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
    number: {
      minWidth: 36,
      height: 36,
      paddingHorizontal: 6,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numberActive: { backgroundColor: colors.tiles.green.bg },
    numberText: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.muted, ...typography.numeric },
    numberTextActive: { color: colors.tiles.green.fg, fontWeight: typography.weight.bold },
    gap: { width: 16, textAlign: 'center', fontSize: typography.size.small, color: colors.muted },
  });

import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Search as SearchIcon, X } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   value: string;
 *   onChangeText: (value: string) => void;
 *   placeholder?: string;
 *   accessibilityLabel?: string;
 *   onFocus?: () => void;
 *   onBlur?: () => void;
 *   autoFocus?: boolean;
 *   style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
 * }} props
 */
export default function SearchInput({
  value,
  onChangeText,
  placeholder = 'Search',
  accessibilityLabel,
  onFocus,
  onBlur,
  autoFocus = false,
  style,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.container, focused && styles.focused, style]}>
      <SearchIcon size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.muted}
        onFocus={() => {
          setFocused(true);
          if (onFocus) onFocus();
        }}
        onBlur={() => {
          setFocused(false);
          if (onBlur) onBlur();
        }}
        autoFocus={autoFocus}
        autoCapitalize="words"
        autoCorrect={false}
        accessible
        accessibilityLabel={accessibilityLabel || placeholder}
        returnKeyType="search"
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          style={styles.clear}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: {
      height: layout.inputHeight,
      minHeight: layout.inputHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.full,
    },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    input: {
      flex: 1,
      minWidth: 0,
      fontSize: typography.size.body,
      color: colors.text,
      paddingVertical: 0,
    },
    clear: {
      width: layout.touchTarget,
      height: layout.inputHeight,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

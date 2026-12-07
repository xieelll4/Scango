import React, { useMemo } from 'react';
import { Animated, PanResponder, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CheckCheck, Flag, Trash2 } from 'lucide-react-native';
import { Motion, useAppTheme } from '../theme/colors';
import { useReducedMotion } from '../hooks/useReducedMotion';

const ACTION_WIDTH = 76;

/**
 * @param {{
 *   children: React.ReactNode;
 *   onReview?: () => void;
 *   onFlag?: () => void;
 *   onDelete?: () => void;
 *   reviewedDisabled?: boolean;
 *   flaggedDisabled?: boolean;
 * }} props
 */
export default function SwipeableRow({
  children,
  onReview,
  onFlag,
  onDelete,
  reviewedDisabled = false,
  flaggedDisabled = false,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reducedMotion = useReducedMotion();
  const translateX = useMemo(() => new Animated.Value(0), []);
  const baseX = useMemo(() => new Animated.Value(0), []);
  const isOpen = useMemo(() => new Animated.Value(0), []);
  const secondaryAction = onFlag || onDelete;
  const actionCount = (onReview ? 1 : 0) + (secondaryAction ? 1 : 0);
  const openOffset = ACTION_WIDTH * actionCount;
  const duration = reducedMotion ? 0 : Motion.duration;

  const slideTo = (value) => {
    Animated.timing(translateX, {
      toValue: value,
      duration,
      easing: Motion.easing,
      useNativeDriver: true,
    }).start();
  };

  const responder = PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, gesture) =>
      Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderGrant: () => {
      baseX.setValue(isOpen.__getValue() ? -openOffset : 0);
    },
    onPanResponderMove: (_, gesture) => {
      const next = Math.max(-openOffset, Math.min(0, baseX.__getValue() + gesture.dx));
      translateX.setValue(next);
    },
    onPanResponderRelease: (_, gesture) => {
      const shouldOpen = gesture.dx < -20 || (isOpen.__getValue() && gesture.dx < 20);
      isOpen.setValue(shouldOpen && openOffset > 0 ? 1 : 0);
      slideTo(isOpen.__getValue() ? -openOffset : 0);
    },
    onPanResponderTerminate: () => {
      slideTo(isOpen.__getValue() ? -openOffset : 0);
    },
  });

  const close = () => {
    isOpen.setValue(0);
    slideTo(0);
  };

  const accessibilityActions = [];
  if (onReview && !reviewedDisabled) {
    accessibilityActions.push({ name: 'review', label: 'Review prescription' });
  }
  if (onFlag && !flaggedDisabled) accessibilityActions.push({ name: 'flag', label: 'Flag' });
  if (onDelete) accessibilityActions.push({ name: 'delete', label: 'Delete' });

  return (
    <View style={styles.wrapper}>
      {openOffset > 0 ? (
        <View style={[styles.actions, { width: openOffset }]}>
          {onReview ? (
            <TouchableOpacity
              style={[styles.action, styles.reviewAction]}
              onPress={() => {
                onReview();
                close();
              }}
              disabled={reviewedDisabled}
              accessibilityRole="button"
              accessibilityLabel="Review prescription"
            >
              <CheckCheck size={theme.icon.size} color={theme.colors.primaryDark} strokeWidth={theme.icon.strokeWidth} />
              <Text style={[styles.actionText, styles.reviewText]}>Review</Text>
            </TouchableOpacity>
          ) : null}
          {onFlag ? (
            <TouchableOpacity
              style={[styles.action, styles.flagAction]}
              onPress={() => {
                onFlag();
                close();
              }}
              disabled={flaggedDisabled}
              accessibilityRole="button"
              accessibilityLabel="Flag prescription"
            >
              <Flag size={theme.icon.size} color={theme.colors.amber} strokeWidth={theme.icon.strokeWidth} />
              <Text style={[styles.actionText, styles.flagText]}>Flag</Text>
            </TouchableOpacity>
          ) : null}
          {!onFlag && onDelete ? (
            <TouchableOpacity
              style={[styles.action, styles.deleteAction]}
              onPress={() => {
                onDelete();
                close();
              }}
              accessibilityRole="button"
              accessibilityLabel="Delete item"
            >
              <Trash2 size={theme.icon.size} color={theme.colors.red} strokeWidth={theme.icon.strokeWidth} />
              <Text style={[styles.actionText, styles.deleteText]}>Delete</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
      <Animated.View
        {...responder.panHandlers}
        style={[styles.content, { transform: [{ translateX }] }]}
        accessible
        accessibilityActions={accessibilityActions}
        onAccessibilityAction={(event) => {
          const action = event.nativeEvent.actionName;
          if (action === 'review' && onReview) onReview();
          if (action === 'flag' && onFlag) onFlag();
          if (action === 'delete' && onDelete) onDelete();
        }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const createStyles = ({ colors, radius, typography }) =>
  StyleSheet.create({
    wrapper: {
      position: 'relative',
      overflow: 'hidden',
      borderRadius: radius.card,
    },
    actions: {
      position: 'absolute',
      right: 0,
      top: 0,
      bottom: 0,
      flexDirection: 'row',
    },
    action: {
      width: ACTION_WIDTH,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
    },
    reviewAction: { backgroundColor: colors.primarySoft },
    flagAction: { backgroundColor: colors.amberBg },
    deleteAction: { backgroundColor: colors.redBg },
    actionText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
    },
    reviewText: { color: colors.primaryDark },
    flagText: { color: colors.amber },
    deleteText: { color: colors.red },
    content: { backgroundColor: colors.surface },
  });

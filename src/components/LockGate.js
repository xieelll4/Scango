import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fingerprint } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { lockService } from '../services/lockService';
import { FILL } from '../theme/fill';
import LogoMark from './LogoMark';

const RELOCK_AFTER_MS = 30_000; // short trips to the camera roll or share sheet don't lock
// After the opening animation, let the lock screen settle before the prompt pops up.
const PROMPT_DELAY_MS = 450;

/**
 * Fingerprint lock screen, shown before anyone reaches the app when the lock
 * is on and the phone has a fingerprint set up. Never on the web. It locks
 * again after the app has been in the background for 30 seconds.
 *
 * `promptReady` holds back the first fingerprint prompt until the opening
 * animation has finished.
 */
export default function LockGate({ children, promptReady = true }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  // 'checking' covers the app until we know whether it should lock, so records never flash.
  const [state, setState] = useState(Platform.OS === 'web' ? 'open' : 'checking');
  const [failed, setFailed] = useState(false);
  const enabledRef = useRef(false);
  const backgroundAtRef = useRef(0);
  const promptingRef = useRef(false);
  const promptReadyRef = useRef(promptReady);
  const pendingRef = useRef(false);
  const [fade] = useState(() => new Animated.Value(1));

  const unlock = useCallback(
    async (method = 'fingerprint') => {
      if (promptingRef.current) return;
      promptingRef.current = true;
      const ok = await lockService.authenticate('Unlock Prescription Reader', method);
      promptingRef.current = false;
      setFailed(!ok);
      if (ok) {
        Animated.timing(fade, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }).start(() => setState('open'));
      }
    },
    [fade]
  );

  // Prompt now, or as soon as the opening animation is done.
  const requestUnlock = useCallback(() => {
    if (promptReadyRef.current) unlock();
    else pendingRef.current = true;
  }, [unlock]);

  useEffect(() => {
    promptReadyRef.current = promptReady;
    if (!promptReady || !pendingRef.current) return undefined;
    pendingRef.current = false;
    const timer = setTimeout(() => unlock(), PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [promptReady, unlock]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let active = true;
    let canLock = false;
    Promise.all([lockService.getSettings(), lockService.getCapability()]).then(([settings, capability]) => {
      if (!active) return;
      canLock = capability.supported;
      enabledRef.current = settings.lockEnabled && canLock;
      if (enabledRef.current) {
        setState('locked');
        requestUnlock();
      } else {
        setState('open');
      }
    });
    const unsubscribe = lockService.subscribe((settings) => {
      enabledRef.current = settings.lockEnabled && canLock;
    });
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        backgroundAtRef.current = Date.now();
      } else if (next === 'active' && enabledRef.current && backgroundAtRef.current) {
        const away = Date.now() - backgroundAtRef.current;
        backgroundAtRef.current = 0;
        if (away > RELOCK_AFTER_MS) {
          setFailed(false);
          fade.setValue(1);
          setState('locked');
          requestUnlock();
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
      subscription.remove();
    };
  }, [fade, requestUnlock]);

  const covered = state !== 'open';

  return (
    <View style={styles.root}>
      <View
        style={styles.root}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        {children}
      </View>
      {covered ? (
        <Animated.View
          style={[styles.overlay, { opacity: fade, paddingTop: insets.top + 48, paddingBottom: insets.bottom + 24 }]}
          accessibilityViewIsModal
        >
          {state === 'locked' ? (
            <>
              <View style={styles.brand}>
                <LogoMark size={56} />
                <Text style={styles.title}>Prescription Reader</Text>
                <Text style={styles.subtitle}>Locked to keep your prescriptions private</Text>
              </View>

              <View style={styles.middle}>
                <Pressable
                  style={({ pressed }) => [styles.unlock, pressed && styles.pressed]}
                  onPress={() => unlock('fingerprint')}
                  accessibilityRole="button"
                  accessibilityLabel="Unlock with your fingerprint"
                  hitSlop={16}
                >
                  <View style={styles.ring}>
                    <View style={styles.circle}>
                      <Fingerprint size={64} color={theme.colors.tiles.green.fg} strokeWidth={1.6} />
                    </View>
                  </View>
                  <Text style={styles.unlockText}>Touch to unlock with your fingerprint</Text>
                </Pressable>
                {failed ? (
                  <Text style={styles.error} accessibilityRole="alert">
                    Not unlocked. Touch the fingerprint to try again.
                  </Text>
                ) : null}
              </View>

              <Pressable
                style={({ pressed }) => [styles.pin, pressed && styles.pressed]}
                onPress={() => unlock('pin')}
                accessibilityRole="button"
                accessibilityLabel="Use your phone PIN instead"
                hitSlop={8}
              >
                <Text style={styles.pinText}>Use phone PIN instead</Text>
              </Pressable>
            </>
          ) : null}
        </Animated.View>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    root: { flex: 1 },
    overlay: {
      ...FILL,
      backgroundColor: colors.background,
      alignItems: 'center',
      paddingHorizontal: spacing.xl,
      zIndex: 1000,
    },
    brand: { alignItems: 'center', gap: spacing.xs },
    title: {
      marginTop: spacing.sm,
      fontSize: typography.size.title,
      lineHeight: typography.lineHeight.title,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
    },
    subtitle: { fontSize: typography.size.small, color: colors.muted, textAlign: 'center' },
    middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingBottom: 64 },
    unlock: { alignItems: 'center', gap: spacing.lg, padding: spacing.md },
    ring: {
      padding: 12,
      borderRadius: radius.full,
      backgroundColor: colors.accents.green.bg,
    },
    circle: {
      width: 128,
      height: 128,
      borderRadius: 64,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
    },
    pressed: { opacity: 0.6 },
    unlockText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      color: colors.text,
      textAlign: 'center',
    },
    error: { color: colors.red, fontSize: typography.size.small, fontWeight: typography.weight.semibold },
    pin: {
      minHeight: 48,
      justifyContent: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    pinText: { fontSize: typography.size.body, fontWeight: typography.weight.semibold, color: colors.text },
  });

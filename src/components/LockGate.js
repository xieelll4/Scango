import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fingerprint, KeyRound, ScanFace } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { lockService } from '../services/lockService';
import { useProfile } from '../hooks/useProfile';
import { getInitials } from './Avatar';
import BottomSheet from './BottomSheet';
import { FILL } from '../theme/fill';

const RELOCK_AFTER_MS = 30_000; // short trips to the camera roll or share sheet don't lock
// After the opening animation, let the unlock screen settle before Face ID pops up.
const PROMPT_DELAY_MS = 450;

/**
 * The unlock screen shown before anyone reaches the app: the user's avatar and
 * name, a big Face ID / fingerprint button, and "Other login methods" for the
 * phone passcode. Shown when app lock is on (the default) and the phone has a
 * passcode; never on the web.
 *
 * `promptReady` holds back the first Face ID prompt until the opening
 * animation has finished.
 */
export default function LockGate({ children, promptReady = true }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  // 'checking' covers the app until we know whether it should lock, so records never flash.
  const [state, setState] = useState(Platform.OS === 'web' ? 'open' : 'checking');
  const [capability, setCapability] = useState(null);
  const [failed, setFailed] = useState(false);
  const [showMethods, setShowMethods] = useState(false);
  const enabledRef = useRef(false);
  const backgroundAtRef = useRef(0);
  const promptingRef = useRef(false);
  const promptReadyRef = useRef(promptReady);
  const pendingModeRef = useRef(null);
  const [fade] = useState(() => new Animated.Value(1));

  const biometric = Boolean(capability?.enrolled);
  const method = capability?.label || 'Face ID';

  const unlock = useCallback(async (mode) => {
    if (promptingRef.current) return;
    promptingRef.current = true;
    const ok = await lockService.authenticate('Unlock Prescription Reader', mode);
    promptingRef.current = false;
    if (lockService.isFaceIdBlocked()) {
      // Face ID isn't usable here: show the passcode option instead.
      setCapability((current) => (current?.enrolled ? { ...current, enrolled: false, faceIdBlocked: true } : current));
    }
    setFailed(!ok);
    if (ok) {
      setShowMethods(false);
      // Fade the lock screen away to reveal the app.
      Animated.timing(fade, {
        toValue: 0,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start(() => setState('open'));
    }
  }, [fade]);

  // Prompt now, or as soon as the opening animation is done.
  const requestUnlock = useCallback(
    (mode) => {
      if (promptReadyRef.current) unlock(mode);
      else pendingModeRef.current = mode;
    },
    [unlock]
  );

  useEffect(() => {
    promptReadyRef.current = promptReady;
    if (!promptReady || !pendingModeRef.current) return undefined;
    const mode = pendingModeRef.current;
    pendingModeRef.current = null;
    const timer = setTimeout(() => unlock(mode), PROMPT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [promptReady, unlock]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    let active = true;
    let canLock = false;
    let firstMode = 'any';
    Promise.all([lockService.getSettings(), lockService.getCapability()]).then(([settings, found]) => {
      if (!active) return;
      setCapability(found);
      canLock = found.supported;
      firstMode = found.enrolled ? 'biometric' : 'any';
      enabledRef.current = settings.lockEnabled && canLock;
      if (enabledRef.current) {
        setState('locked');
        requestUnlock(firstMode);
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
          requestUnlock(firstMode);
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
  const MainIcon = !biometric ? KeyRound : /face/i.test(method) ? ScanFace : Fingerprint;
  const mainLabel = biometric ? `Tap to unlock with ${method}` : 'Tap to unlock with your phone passcode';
  const name = profile?.name?.trim() || 'Pharmacist';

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
          style={[styles.overlay, { opacity: fade, paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 }]}
          accessibilityViewIsModal
        >
          {state === 'locked' ? (
            <>
              <View style={styles.user}>
                <View style={styles.avatar}>
                  <Text style={styles.initials}>{getInitials(name)}</Text>
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
              </View>

              <View style={styles.middle}>
                <Pressable
                  style={({ pressed }) => [styles.unlock, pressed && styles.pressed]}
                  onPress={() => unlock(biometric ? 'biometric' : 'any')}
                  accessibilityRole="button"
                  accessibilityLabel={mainLabel}
                  hitSlop={16}
                >
                  <MainIcon size={80} color={theme.colors.text} strokeWidth={1.75} />
                  <Text style={styles.unlockText}>{mainLabel}</Text>
                </Pressable>
                {failed ? <Text style={styles.error}>Not unlocked. Try again.</Text> : null}
                {capability?.faceIdBlocked ? (
                  <Text style={styles.note}>
                    Face ID works in the installed app. In Expo Go, unlock with your phone passcode.
                  </Text>
                ) : null}
              </View>

              {biometric ? (
                <Pressable
                  style={({ pressed }) => [styles.other, pressed && styles.pressed]}
                  onPress={() => setShowMethods(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Other login methods"
                  hitSlop={8}
                >
                  <Text style={styles.otherText}>Other login methods</Text>
                </Pressable>
              ) : (
                <View style={styles.other} />
              )}
            </>
          ) : null}
        </Animated.View>
      ) : null}

      <BottomSheet
        visible={covered && showMethods}
        title="Other login methods"
        message="Unlock with the passcode you use to open your phone."
        options={[
          {
            label: 'Use phone passcode',
            value: 'passcode',
            keepOpen: true,
            onPress: () => unlock('any'),
          },
        ]}
        onClose={() => setShowMethods(false)}
      />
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
    user: { alignItems: 'center', gap: spacing.sm, maxWidth: '100%' },
    // Solid initials circle with a thin dark outline.
    avatar: {
      width: 56,
      height: 56,
      borderRadius: radius.full,
      borderWidth: 1.5,
      borderColor: colors.text,
      backgroundColor: colors.tiles.green.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initials: { fontSize: 20, fontWeight: typography.weight.bold, color: colors.tiles.green.fg, letterSpacing: 0.5 },
    name: { fontSize: 20, color: colors.textSecondary },
    middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingBottom: 96 },
    unlock: { alignItems: 'center', gap: spacing.lg, padding: spacing.md },
    pressed: { opacity: 0.6 },
    unlockText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      color: colors.textSecondary,
      textAlign: 'center',
    },
    error: { color: colors.red, fontSize: typography.size.small },
    note: {
      maxWidth: 280,
      color: colors.muted,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      textAlign: 'center',
    },
    other: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md },
    otherText: { fontSize: typography.size.body, color: colors.textSecondary },
  });

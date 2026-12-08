import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fingerprint, KeyRound, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import Card from '../components/Card';
import Button from '../components/Button';
import IconTile from '../components/IconTile';
import PinPrompt from '../components/PinPrompt';
import Toast from '../components/Toast';
import { useProfile } from '../hooks/useProfile';
import { sessionService } from '../services/sessionService';
import { isEncryptionAvailable } from '../services/secureStorage';
import { lockService } from '../services/lockService';

/** Fingerprint lock, sign-off PIN and storage encryption, in one place. */
export default function SecurityScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { profile } = useProfile();
  const [pinStep, setPinStep] = useState(null);
  const currentPinRef = useRef('');
  const [toast, setToast] = useState(null);
  const [encrypted, setEncrypted] = useState(null);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [lockCapability, setLockCapability] = useState(null);
  const [lockBusy, setLockBusy] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([isEncryptionAvailable(), lockService.getSettings(), lockService.getCapability()]).then(
      ([isEncrypted, settings, capability]) => {
        if (!active) return;
        setEncrypted(isEncrypted);
        setLockEnabled(settings.lockEnabled);
        setLockCapability(capability);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const toggleLock = async (next) => {
    setLockBusy(true);
    try {
      const changed = await lockService.setLockEnabled(next);
      if (changed) {
        setLockEnabled(next);
        setToast({ id: Date.now(), message: next ? 'Fingerprint lock is on.' : 'Fingerprint lock is off.' });
      }
    } catch (error) {
      setToast({ id: Date.now(), message: error?.message || 'Fingerprint lock could not be changed.' });
    } finally {
      setLockBusy(false);
    }
  };

  // PIN: set (new), change (current, then new) or remove (current).
  const startPin = (remove = false) => {
    currentPinRef.current = '';
    setPinStep(profile.hasPin ? (remove ? 'remove' : 'current') : 'new');
  };
  const submitPin = async (pin) => {
    try {
      if (pinStep === 'current') {
        if (!sessionService.verifyPin(pin)) return 'That PIN is not right.';
        currentPinRef.current = pin;
        setPinStep('new');
        return undefined;
      }
      if (pinStep === 'remove') {
        await sessionService.setPin(null, pin);
        setPinStep(null);
        setToast({ id: Date.now(), message: 'Sign-off PIN removed.' });
        return undefined;
      }
      await sessionService.setPin(pin, currentPinRef.current);
      currentPinRef.current = '';
      setPinStep(null);
      setToast({ id: Date.now(), message: 'Sign-off PIN saved.' });
      return undefined;
    } catch (pinError) {
      return pinError?.message || 'The PIN could not be saved.';
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Header title="Security" onBack={() => navigation.goBack()} embedded />
        <Text style={styles.lead}>Control who can open the app and sign off prescriptions on this device.</Text>

        <Card style={styles.listCard}>
          <View style={styles.row}>
            <IconTile icon={Fingerprint} tone="green" />
            <View style={styles.copy}>
              <Text style={styles.title}>Fingerprint lock</Text>
              <Text style={styles.subtitle}>
                {lockCapability && !lockCapability.supported
                  ? lockCapability.reason
                  : lockEnabled
                    ? 'On · fingerprint needed to open the app'
                    : 'Off · anyone with this phone can open the app'}
              </Text>
            </View>
            <Switch
              value={lockEnabled && Boolean(lockCapability?.supported)}
              onValueChange={(next) => void toggleLock(next)}
              disabled={lockBusy || !lockCapability?.supported}
              trackColor={{ true: theme.colors.primary, false: theme.colors.border }}
              accessibilityLabel="Fingerprint lock"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.row}>
            <IconTile icon={KeyRound} tone="violet" />
            <View style={styles.copy}>
              <Text style={styles.title}>Sign-off PIN</Text>
              <Text style={styles.subtitle}>{profile.hasPin ? 'On · asked at every sign-off' : 'Off'}</Text>
            </View>
            <Button label={profile.hasPin ? 'Change' : 'Set PIN'} variant="secondary" onPress={() => startPin(false)} />
          </View>
          {profile.hasPin ? (
            <Button label="Remove PIN" variant="text" onPress={() => startPin(true)} style={styles.removePin} />
          ) : null}

          <View style={styles.divider} />

          <View style={styles.row}>
            <IconTile icon={ShieldCheck} tone={encrypted ? 'green' : 'neutral'} />
            <View style={styles.copy}>
              <Text style={styles.title}>{encrypted === null ? 'Checking encryption…' : 'Encryption'}</Text>
              <Text style={styles.subtitle}>
                {encrypted
                  ? 'On · records are locked to this device'
                  : Platform.OS === 'web'
                    ? 'Off in the browser · on in the phone app'
                    : 'Off · this device has no secure key store'}
              </Text>
            </View>
          </View>
        </Card>

        <Text style={styles.note}>
          Fingerprint lock asks for your fingerprint when the app opens, and again after it has been in the background
          for 30 seconds. If your finger is not recognised, you can use your phone PIN instead. The sign-off PIN is
          asked for each time a prescription is signed off.
        </Text>
      </ScrollView>

      <PinPrompt
        visible={Boolean(pinStep)}
        title={pinStep === 'new' ? 'New sign-off PIN' : pinStep === 'remove' ? 'Remove sign-off PIN' : 'Current PIN'}
        message={pinStep === 'new' ? '4 to 8 digits.' : 'Enter your current PIN.'}
        confirmLabel={pinStep === 'new' ? 'Save PIN' : pinStep === 'remove' ? 'Remove' : 'Next'}
        onSubmit={submitPin}
        onCancel={() => setPinStep(null)}
      />
      <Toast visible={Boolean(toast)} message={toast?.message || ''} onDismiss={() => setToast(null)} />
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.md,
    },
    lead: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.textSecondary,
    },
    listCard: { gap: 0, padding: 0, overflow: 'hidden' },
    row: {
      minHeight: 64,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    title: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    subtitle: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    removePin: { alignSelf: 'flex-start', marginLeft: 60, marginTop: -8 },
    divider: {
      height: layout.hairline,
      backgroundColor: colors.divider,
      marginLeft: spacing.md + 36 + spacing.sm,
    },
    note: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
      paddingHorizontal: spacing.xxs,
    },
  });

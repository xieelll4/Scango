import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyRound, ShieldCheck } from 'lucide-react-native';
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

/** Sign-off PIN and storage encryption, in one place. */
export default function SecurityScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { profile } = useProfile();
  const [pinStep, setPinStep] = useState(null);
  const currentPinRef = useRef('');
  const [toast, setToast] = useState(null);
  const [encrypted, setEncrypted] = useState(null);

  useEffect(() => {
    let active = true;
    isEncryptionAvailable().then((isEncrypted) => {
      if (active) setEncrypted(isEncrypted);
    });
    return () => {
      active = false;
    };
  }, []);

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
        <Text style={styles.lead}>Control who can sign off and open the app on this device.</Text>

        <Card style={styles.listCard}>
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
          The sign-off PIN is asked for each time a prescription is signed off, so only you can sign as you.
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

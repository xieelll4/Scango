import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { RefreshCw } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Card from './Card';
import Button from './Button';

/** Short, readable label for the code this phone is running. */
function runningLabel() {
  if (!Updates.isEnabled) return 'Development version';
  if (Updates.isEmergencyLaunch) {
    const reason = String(Updates.emergencyLaunchReason || '').slice(0, 120);
    return `Original version (the last update failed to start${reason ? `: ${reason}` : ''})`;
  }
  if (Updates.isEmbeddedLaunch || !Updates.updateId) return 'Original version (no update installed yet)';
  const when = Updates.createdAt
    ? Updates.createdAt.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : '';
  return `Update ${Updates.updateId.slice(0, 8)}${when ? ` · ${when}` : ''}`;
}

/**
 * Settings card: which version the phone runs, and a button that downloads
 * and starts the newest update right away (instead of waiting for restarts).
 */
export default function AppUpdateCard({ onMessage }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const version = Constants.expoConfig?.version || '1.0.0';

  const checkNow = async () => {
    setBusy(true);
    setStatus('');
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        setStatus('You have the latest version.');
        return;
      }
      setStatus('Downloading the update…');
      await Updates.fetchUpdateAsync();
      onMessage?.('Update installed. Restarting…');
      await Updates.reloadAsync();
    } catch (error) {
      setStatus(`Could not check for updates. Check the internet connection and try again.${error?.message ? ` (${String(error.message).slice(0, 120)})` : ''}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.title}>App version {version}</Text>
      <Text style={styles.body} accessibilityLabel={`Running: ${runningLabel()}`}>
        {runningLabel()}
      </Text>
      {Updates.isEnabled ? (
        <View style={styles.actions}>
          <Button
            label="Check for updates"
            icon={RefreshCw}
            variant="secondary"
            onPress={() => void checkNow()}
            loading={busy}
            disabled={busy}
            accessibilityLabel="Check for app updates and install the newest one"
          />
        </View>
      ) : null}
      {status ? (
        <Text style={styles.status} accessibilityRole="alert">
          {status}
        </Text>
      ) : null}
    </Card>
  );
}

const createStyles = ({ colors, spacing, typography }) =>
  StyleSheet.create({
    card: { gap: spacing.xs },
    title: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    body: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted },
    actions: { flexDirection: 'row', marginTop: spacing.xs },
    status: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.text },
  });

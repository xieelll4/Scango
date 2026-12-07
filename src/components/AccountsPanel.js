import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ArrowLeftRight, Check, IdCard, KeyRound, Plus, Trash2, X } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { sessionService } from '../services/sessionService';
import Avatar from './Avatar';
import Button from './Button';
import PinPrompt from './PinPrompt';
import ConfirmDialog from './ConfirmDialog';
import PressableScale from './PressableScale';
import FadeIn from './FadeIn';
import { animateNextLayout } from '../utils/motion';

/**
 * The pharmacists who use this device, one card each: switch (with their
 * PIN), add, remove. The signed-in pharmacist's card is outlined in green.
 * @param {{ onMessage: (message: string) => void }} props
 */
export default function AccountsPanel({ onMessage }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [accounts, setAccounts] = useState(() => sessionService.listAccounts());
  const [currentId, setCurrentId] = useState(() => sessionService.getUser().id);
  const [switchTarget, setSwitchTarget] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', licenseNo: '', pin: '' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      sessionService.subscribeUser((user) => {
        setCurrentId(user.id);
        setAccounts(sessionService.listAccounts());
      }),
    []
  );

  const switchTo = async (account, pin) => {
    try {
      await sessionService.switchAccount(account.id, pin);
      setSwitchTarget(null);
      onMessage(`Signed in as ${account.name}`);
      return undefined;
    } catch (error) {
      return error?.message || 'Could not switch.';
    }
  };

  const startSwitch = (account) => {
    if (account.hasPin) setSwitchTarget(account);
    else void switchTo(account);
  };

  const add = async () => {
    setFormError('');
    if (form.pin && !/^\d{4,8}$/.test(form.pin)) {
      setFormError('Use a PIN of 4 to 8 digits, or leave it empty.');
      return;
    }
    setBusy(true);
    try {
      const account = await sessionService.addAccount(form);
      setAccounts(sessionService.listAccounts());
      setForm({ name: '', licenseNo: '', pin: '' });
      animateNextLayout();
      setAdding(false);
      onMessage(`${account.name} added`);
    } catch (error) {
      setFormError(error?.message || 'Could not add the pharmacist.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const target = removeTarget;
    setRemoveTarget(null);
    try {
      await sessionService.removeAccount(target.id);
      setAccounts(sessionService.listAccounts());
      onMessage(`${target.name} removed from this device`);
    } catch (error) {
      onMessage(error?.message || 'Could not remove.');
    }
  };

  const openForm = (open) => {
    animateNextLayout();
    setFormError('');
    setAdding(open);
  };

  return (
    <View style={styles.list}>
      {accounts.map((account) => {
        const isCurrent = account.id === currentId;
        return (
          <View key={account.id} style={[styles.card, isCurrent && styles.cardCurrent]}>
            <View style={styles.top}>
              <Avatar name={account.name} size={44} />
              <View style={styles.copy}>
                <Text style={styles.name} numberOfLines={1}>
                  {account.name}
                </Text>
                <Text style={styles.role}>{isCurrent ? 'Signed in on this phone' : 'Pharmacist'}</Text>
              </View>
              {isCurrent ? (
                <View style={styles.currentChip}>
                  <Check size={13} color={theme.colors.tiles.green.fg} strokeWidth={2.8} />
                  <Text style={styles.currentText}>You</Text>
                </View>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
                  onPress={() => setRemoveTarget(account)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${account.name}`}
                  hitSlop={6}
                >
                  <Trash2 size={16} color={theme.colors.muted} strokeWidth={2} />
                </Pressable>
              )}
            </View>

            <View style={styles.footer}>
              <View style={styles.chips}>
                <View style={[styles.chip, account.licenseNo && styles.chipOn]}>
                  <IdCard size={12} color={account.licenseNo ? theme.colors.accents.blue.fg : theme.colors.muted} strokeWidth={2.2} />
                  <Text style={[styles.chipText, account.licenseNo && { color: theme.colors.accents.blue.fg }]} numberOfLines={1}>
                    {account.licenseNo ? `Lic. ${account.licenseNo}` : 'No licence no.'}
                  </Text>
                </View>
                <View style={[styles.chip, account.hasPin && styles.chipPin]}>
                  <KeyRound size={12} color={account.hasPin ? theme.colors.accents.green.fg : theme.colors.muted} strokeWidth={2.2} />
                  <Text style={[styles.chipText, account.hasPin && { color: theme.colors.accents.green.fg }]}>
                    {account.hasPin ? 'PIN on' : 'No PIN'}
                  </Text>
                </View>
              </View>
              {!isCurrent ? (
                <PressableScale
                  style={styles.switchButton}
                  onPress={() => startSwitch(account)}
                  accessibilityRole="button"
                  accessibilityLabel={`Switch to ${account.name}`}
                >
                  <ArrowLeftRight size={14} color={theme.colors.onPrimary} strokeWidth={2.4} />
                  <Text style={styles.switchText}>Switch</Text>
                </PressableScale>
              ) : null}
            </View>
          </View>
        );
      })}

      {adding ? (
        <FadeIn>
          <View style={[styles.card, styles.form]}>
            <View style={styles.formHead}>
              <Text style={styles.formTitle}>New pharmacist</Text>
              <Pressable
                style={({ pressed }) => [styles.iconButton, pressed && styles.iconPressed]}
                onPress={() => openForm(false)}
                accessibilityRole="button"
                accessibilityLabel="Close the new pharmacist form"
                hitSlop={6}
              >
                <X size={16} color={theme.colors.muted} strokeWidth={2.2} />
              </Pressable>
            </View>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(name) => setForm((value) => ({ ...value, name }))}
              placeholder="Name"
              placeholderTextColor={theme.colors.gray}
              autoCapitalize="words"
              accessibilityLabel="New pharmacist name"
            />
            <TextInput
              style={styles.input}
              value={form.licenseNo}
              onChangeText={(licenseNo) => setForm((value) => ({ ...value, licenseNo }))}
              placeholder="PRC licence no. (optional)"
              placeholderTextColor={theme.colors.gray}
              autoCapitalize="characters"
              accessibilityLabel="Licence number"
            />
            <TextInput
              style={styles.input}
              value={form.pin}
              onChangeText={(pin) => setForm((value) => ({ ...value, pin: pin.replace(/\D/g, '').slice(0, 8) }))}
              placeholder="Sign-off PIN, 4–8 digits (optional)"
              placeholderTextColor={theme.colors.gray}
              keyboardType="number-pad"
              secureTextEntry
              accessibilityLabel="Sign-off PIN"
            />
            {formError ? (
              <Text style={styles.error} accessibilityRole="alert">
                {formError}
              </Text>
            ) : (
              <Text style={styles.helper}>A PIN is asked when switching to them and when they sign off.</Text>
            )}
            <View style={styles.formButtons}>
              <Button label="Cancel" variant="secondary" onPress={() => openForm(false)} style={styles.flex} />
              <Button label="Add" onPress={() => void add()} loading={busy} disabled={!form.name.trim()} style={styles.flex} />
            </View>
          </View>
        </FadeIn>
      ) : (
        <PressableScale
          style={styles.addCard}
          onPress={() => openForm(true)}
          accessibilityRole="button"
          accessibilityLabel="Add a pharmacist"
        >
          <View style={styles.addIcon}>
            <Plus size={20} color={theme.colors.tiles.green.fg} strokeWidth={2.6} />
          </View>
          <View style={styles.copy}>
            <Text style={styles.addText}>Add pharmacist</Text>
            <Text style={styles.role}>Each pharmacist signs off under their own name</Text>
          </View>
        </PressableScale>
      )}

      <PinPrompt
        visible={Boolean(switchTarget)}
        title={switchTarget ? `Switch to ${switchTarget.name}` : ''}
        message="Enter their PIN."
        confirmLabel="Switch"
        onSubmit={(pin) => switchTo(switchTarget, pin)}
        onCancel={() => setSwitchTarget(null)}
      />
      <ConfirmDialog
        visible={Boolean(removeTarget)}
        title={removeTarget ? `Remove ${removeTarget.name}?` : ''}
        message="Their past sign-offs stay on the records. They can be added again later."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => void remove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    list: { gap: spacing.sm },
    card: {
      padding: spacing.md,
      gap: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1.5,
      borderColor: 'transparent',
      backgroundColor: colors.surface,
    },
    cardCurrent: { borderColor: colors.tiles.green.bg },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    name: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    role: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    currentChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.green.bg,
    },
    currentText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    iconPressed: { opacity: 0.6 },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: layout.hairline,
      borderTopColor: colors.divider,
    },
    chips: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      maxWidth: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.background,
    },
    chipOn: { backgroundColor: colors.accents.blue.bg },
    chipPin: { backgroundColor: colors.accents.green.bg },
    chipText: { flexShrink: 1, fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted },
    switchButton: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      // Black in light mode, green in dark mode, like the app's other main buttons.
      backgroundColor: colors.primaryAction,
    },
    switchText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.onPrimary },
    addCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
    },
    addIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
    },
    addText: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    form: { gap: spacing.xs },
    formHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xxs },
    formTitle: { fontSize: typography.size.subtitle, fontWeight: typography.weight.bold, color: colors.text },
    input: {
      minHeight: layout.inputHeight,
      borderRadius: radius.control,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.elevated,
      paddingHorizontal: spacing.md,
      fontSize: typography.size.body,
      color: colors.text,
    },
    helper: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    error: { fontSize: typography.size.caption, color: colors.red },
    formButtons: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xxs },
    flex: { flex: 1 },
  });

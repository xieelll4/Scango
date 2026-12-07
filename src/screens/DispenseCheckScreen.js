import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { Camera, CameraView } from 'expo-camera';
import { Barcode, CheckCircle2, ChevronRight, HelpCircle, Link2, XCircle } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import Header from '../components/Header';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import FadeIn from '../components/FadeIn';
import { Skeleton, SkeletonList } from '../components/Skeleton';
import { storageService } from '../services/storageService';
import { sessionService } from '../services/sessionService';
import { checkBarcode, cleanCode, linkBarcode } from '../services/barcodeService';
import { recordField } from '../utils/patients';

const BARCODE_TYPES = ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'datamatrix', 'qr'];

const drugLabel = (record) =>
  [recordField(record, 'drugName'), recordField(record, 'strength')].filter(Boolean).join(' ');

/**
 * Checks a medicine box against a saved prescription by its barcode.
 * Opened from a saved record (params.recordId) or from Home, where the
 * pharmacist first picks the prescription.
 */
export default function DispenseCheckScreen({ navigation, route }) {
  const theme = useAppTheme();
  const t = useT();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isFocused = useIsFocused();
  const [records, setRecords] = useState(null);
  const [record, setRecord] = useState(null);
  const [permission, setPermission] = useState(null);
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const scanningRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      storageService.getHistory().then((history) => {
        if (!active) return;
        setRecords(history);
        const wanted = route?.params?.recordId;
        if (wanted) setRecord(history.find((item) => item.id === wanted) || null);
      });
      return () => {
        active = false;
      };
    }, [route?.params?.recordId])
  );

  useEffect(() => {
    if (!record || Platform.OS === 'web') return;
    let active = true;
    (async () => {
      try {
        const existing = await Camera.getCameraPermissionsAsync();
        const status = existing.granted ? existing : await Camera.requestCameraPermissionsAsync();
        if (active) setPermission(status.granted ? 'granted' : 'denied');
      } catch {
        if (active) setPermission('denied');
      }
    })();
    return () => {
      active = false;
    };
  }, [record]);

  const runCheck = useCallback(
    async (value) => {
      const clean = cleanCode(value);
      if (!clean || !record) return;
      setBusy(true);
      try {
        const outcome = await checkBarcode(clean, record);
        setResult({ ...outcome, code: clean });
        const user = sessionService.getUser();
        await storageService.appendAudit(record.id, {
          action: 'dispense-check',
          at: new Date().toISOString(),
          by: user.name,
          accountId: user.id,
          detail: `${{ match: 'Match', 'drug-mismatch': 'Wrong medicine', 'strength-mismatch': 'Wrong strength', unknown: 'New barcode' }[outcome.status]} · ${clean}`,
        });
      } finally {
        setBusy(false);
      }
    },
    [record]
  );

  const onScanned = useCallback(
    ({ data }) => {
      if (scanningRef.current || result || !data) return;
      scanningRef.current = true;
      setCode(cleanCode(data));
      runCheck(data).finally(() => {
        scanningRef.current = false;
      });
    },
    [result, runCheck]
  );

  const link = async () => {
    if (!result?.code || !record) return;
    setBusy(true);
    try {
      await linkBarcode(result.code, {
        drugName: recordField(record, 'drugName'),
        strength: recordField(record, 'strength'),
        by: sessionService.getUser().name,
      });
      await runCheck(result.code);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setResult(null);
    setCode('');
  };

  // Step 1: choose the prescription.
  if (!record) {
    const reviewed = (records || []).slice(0, 12);
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        {records && reviewed.length === 0 ? (
          <Header title={t('dispense.title')} onBack={() => navigation.goBack()} />
        ) : null}
        {!records ? (
          <View style={styles.content}>
            <Header title={t('dispense.title')} onBack={() => navigation.goBack()} embedded />
            <Skeleton width="62%" height={16} />
            <SkeletonList count={5} avatar={0} />
          </View>
        ) : reviewed.length === 0 ? (
          <EmptyState
            icon={Barcode}
            tone="violet"
            title="No saved prescriptions"
            subtitle="Save a reviewed scan first, then check the box against it."
          />
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <Header title={t('dispense.title')} onBack={() => navigation.goBack()} embedded />
            <Text style={styles.lead}>Which prescription are you filling?</Text>
            <FadeIn style={styles.list}>
              {reviewed.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setRecord(item)}
                  style={({ pressed }) => [styles.pickRow, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <View style={styles.pickText}>
                    <Text style={styles.pickTitle} numberOfLines={1}>
                      {drugLabel(item) || 'Unnamed medicine'}
                    </Text>
                    <Text style={styles.pickMeta} numberOfLines={1}>
                      {recordField(item, 'patientName') || 'Unknown patient'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={theme.colors.gray} />
                </Pressable>
              ))}
            </FadeIn>
          </ScrollView>
        )}
      </SafeAreaView>
    );
  }

  const tone = !result
    ? null
    : result.status === 'match'
      ? theme.colors.accents.green
      : result.status === 'unknown'
        ? theme.colors.accents.amber
        : theme.colors.accents.rose;
  const ResultIcon = !result ? null : result.status === 'match' ? CheckCircle2 : result.status === 'unknown' ? HelpCircle : XCircle;
  const statusText = {
    match: t('dispense.match'),
    'drug-mismatch': t('dispense.drugMismatch'),
    'strength-mismatch': t('dispense.strengthMismatch'),
    unknown: t('dispense.unknown'),
  };
  const showCamera = Platform.OS !== 'web' && permission === 'granted' && isFocused && !result;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header title={t('dispense.title')} onBack={() => navigation.goBack()} embedded />
        <View style={styles.target}>
          <Text style={styles.targetLabel}>{t('dispense.for')}</Text>
          <Text style={styles.targetDrug} numberOfLines={2}>
            {drugLabel(record) || 'Unnamed medicine'}
          </Text>
          <Text style={styles.targetMeta}>{recordField(record, 'patientName')}</Text>
        </View>

        {result ? (
          <View style={[styles.result, { backgroundColor: tone.bg }]} accessibilityLiveRegion="polite">
            <ResultIcon size={36} color={tone.fg} strokeWidth={2} />
            <Text style={[styles.resultTitle, { color: tone.fg }]}>{statusText[result.status]}</Text>
            {result.link ? (
              <Text style={[styles.resultDetail, { color: tone.fg }]}>
                {t('dispense.box')}: {[result.link.drugName, result.link.strength].filter(Boolean).join(' ')}
              </Text>
            ) : (
              <Text style={[styles.resultDetail, { color: tone.fg }]}>{t('dispense.unknownHelp')}</Text>
            )}
            <Text style={[styles.code, { color: tone.fg }]}>{result.code}</Text>
          </View>
        ) : showCamera ? (
          <View style={styles.cameraFrame}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
              onBarcodeScanned={onScanned}
            />
            <View style={styles.scanLine} pointerEvents="none" />
            <Text style={styles.cameraHint}>{t('dispense.subtitle')}</Text>
          </View>
        ) : (
          <View style={styles.placeholder}>
            <Barcode size={40} color={theme.colors.accents.violet.fg} strokeWidth={1.6} />
            <Text style={styles.placeholderText}>
              {Platform.OS === 'web'
                ? 'Type or paste the barcode number from the box.'
                : permission === 'denied'
                  ? 'Camera access is off. Type the barcode number instead.'
                  : t('dispense.subtitle')}
            </Text>
          </View>
        )}

        {result ? (
          <View style={styles.actions}>
            {result.status === 'unknown' ? (
              <Button
                label={t('dispense.link', { drug: drugLabel(record) })}
                icon={Link2}
                onPress={link}
                loading={busy}
              />
            ) : null}
            <Button label={t('dispense.again')} variant="secondary" onPress={reset} />
          </View>
        ) : (
          <View style={styles.manual}>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder={t('dispense.manual')}
              placeholderTextColor={theme.colors.gray}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType={Platform.OS === 'web' ? 'default' : 'number-pad'}
              returnKeyType="done"
              onSubmitEditing={() => runCheck(code)}
              accessibilityLabel={t('dispense.manual')}
            />
            <Button label={t('dispense.check')} onPress={() => runCheck(code)} disabled={!cleanCode(code)} loading={busy} />
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      padding: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    lead: { fontSize: typography.size.body, color: colors.muted, fontFamily: typography.family },
    list: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' },
    pickRow: {
      minHeight: layout.listRowHeight,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      borderBottomWidth: layout.hairline,
      borderBottomColor: colors.divider,
    },
    pressed: { backgroundColor: colors.surfaceMuted },
    pickText: { flex: 1, minWidth: 0 },
    pickTitle: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      fontFamily: typography.family,
    },
    pickMeta: { fontSize: typography.size.small, color: colors.muted, fontFamily: typography.family },
    target: {
      backgroundColor: colors.accents.violet.bg,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: 2,
    },
    targetLabel: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.accents.violet.fg,
      fontFamily: typography.family,
    },
    targetDrug: {
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold,
      color: colors.text,
      fontFamily: typography.family,
    },
    targetMeta: { fontSize: typography.size.small, color: colors.muted, fontFamily: typography.family },
    cameraFrame: {
      height: 260,
      borderRadius: radius.card,
      overflow: 'hidden',
      backgroundColor: '#000',
      alignItems: 'center',
      justifyContent: 'flex-end',
    },
    scanLine: {
      position: 'absolute',
      left: '12%',
      right: '12%',
      top: '50%',
      height: 2,
      backgroundColor: colors.accents.rose.solid,
    },
    cameraHint: {
      color: '#fff',
      fontSize: typography.size.small,
      marginBottom: spacing.sm,
      fontFamily: typography.family,
    },
    placeholder: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
    },
    placeholderText: {
      textAlign: 'center',
      fontSize: typography.size.body,
      color: colors.muted,
      fontFamily: typography.family,
    },
    result: { alignItems: 'center', gap: spacing.xs, padding: spacing.lg, borderRadius: radius.card },
    resultTitle: {
      fontSize: typography.size.title,
      fontWeight: typography.weight.bold,
      fontFamily: typography.family,
      textAlign: 'center',
    },
    resultDetail: { fontSize: typography.size.body, textAlign: 'center', fontFamily: typography.family },
    code: { fontSize: typography.size.caption, opacity: 0.8, fontFamily: typography.family, ...typography.numeric },
    actions: { gap: spacing.sm },
    manual: { gap: spacing.sm },
    input: {
      minHeight: layout.inputHeight,
      borderRadius: radius.control,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.md,
      fontSize: typography.size.body,
      color: colors.text,
      fontFamily: typography.family,
    },
  });

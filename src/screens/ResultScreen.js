import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  AlertTriangle,
  Barcode,
  Camera,
  Check,
  FileHeart,
  FileDown,
  History as HistoryIcon,
  Pencil,
  RefreshCw,
  ArrowUpRight,
  CalendarDays,
  Stethoscope,
  X,
} from 'lucide-react-native';
import SafetyAlerts from '../components/SafetyAlerts';
import CollapsibleRow from '../components/CollapsibleRow';
import Avatar from '../components/Avatar';
import { runSafetyChecks, patientKey } from '../utils/safetyChecks';
import { shareHtmlAsPdf, sharePrescriptionPdf } from '../utils/prescriptionPdf';
import { buildInstructionsHtml } from '../utils/instructions';
import { persistPhotos } from '../services/photoStore';
import StoredImage from '../components/StoredImage';
import CopyablePhoto from '../components/CopyablePhoto';
import HandwritingHelper from '../components/HandwritingHelper';
import PinPrompt from '../components/PinPrompt';
import { useLanguage, useT } from '../i18n';
import { getDrugs } from '../data/drugRegistry';
import { useAppTheme } from '../theme/colors';
import {
  getConfidenceColor,
  getConfidenceLabel,
  isLowConfidence,
} from '../utils/confidenceUtils';
import Header from '../components/Header';
import EditFieldModal from '../components/EditFieldModal';
import Disclaimer from '../components/Disclaimer';
import AIExtractionSummary from '../components/AIExtractionSummary';
import AIUploadConsentCard from '../components/AIUploadConsentCard';
import { Skeleton, SkeletonTiles } from '../components/Skeleton';
import { aiReviewService } from '../services/aiReviewService';
import { ocrService, findDrugReference, parsePrescriptionText } from '../services/ocrService';
import { recognizeImages } from '../services/onDeviceOcr';
import { storageService } from '../services/storageService';
import { sessionService } from '../services/sessionService';
import { notificationService, NOTIFICATION_TYPES } from '../services/notificationService';
import { FILL } from '../theme/fill';
import { pastedTextStore } from '../services/pastedTextStore';
import { FIELDS, fieldsFromRecord } from '../utils/recordFields';
import MedicationList from '../components/MedicationList';
import {
  DOCUMENT_FIELD_KEYS,
  allMedicationsConfirmed,
  confirmedCount,
  editMedication,
  fieldsFromScan,
  medFieldLabel,
  medicationAsFields,
  medicationsFromScan,
  medicationsNeedingAttention,
  setMedicationConfirmed,
  syncFieldIntoFirstMedicine,
  syncFirstMedicine,
} from '../utils/medications';

const nowIso = () => new Date().toISOString();

const AUDIT_LABELS = {
  scanned: 'Scanned',
  edited: 'Edited',
  reviewed: 'Signed off as reviewed',
  flagged: 'Flagged for clarification',
  exported: 'PDF summary exported',
  'patient-sheet': 'Patient sheet printed',
  'dispense-check': 'Box checked',
  restored: 'Restored from backup',
};


// Patient and medicine get a full-width tile; the rest pair up.
const WIDE_FIELDS = new Set(['patientName', 'drugName']);

/** Shows a stored ISO timestamp as a readable date; anything else as typed. */
const displayValue = (key, value) => {
  if (key === 'date' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    }
  }
  return value;
};

const STATUS_BADGES = {
  Reviewed: { label: 'Reviewed', dot: '#3DDC7E' },
  Flagged: { label: 'Flagged', dot: '#FB7185' },
  review: { label: 'Needs review', dot: '#FFD84D' },
  new: { label: 'New scan', dot: '#9CA3AF' },
};


export default function ResultScreen({ navigation, route }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { language } = useLanguage();
  const [openedAt] = useState(nowIso);
  const [pinVisible, setPinVisible] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const record = route.params?.record;
  const isSample = Boolean(record?.isSample);
  const imageUri = route.params?.imageUri || record?.imageUri;
  const fileName = route.params?.fileName || record?.fileName;
  const pages = useMemo(() => {
    const list = route.params?.pages || record?.pages;
    return Array.isArray(list) && list.length ? list : imageUri ? [imageUri] : [];
  }, [route.params?.pages, record?.pages, imageUri]);
  const [pageIndex, setPageIndex] = useState(0);
  const shownImage = pages[pageIndex] || imageUri;
  // Text pasted on the Paste text screen (held in memory, never in the URL),
  // or the text a saved record was read from.
  const textId = route.params?.textId;
  const pastedText = textId ? pastedTextStore.get(textId) : '';
  // Text the on-device reader found in the photo: { text, confidence }.
  const [ocrRead, setOcrRead] = useState(null);
  const [ocrProgress, setOcrProgress] = useState(null);
  // Set from the error card when the pharmacist asks for the demo sample.
  const [forceDemo, setForceDemo] = useState(false);
  // Text copied from this photo with the phone's own reader (Live Text or
  // Google Lens), which handles handwriting. It replaces the app's reading.
  const [copiedText, setCopiedText] = useState('');
  const sourceText = copiedText || pastedText || ocrRead?.text || record?.sourceText || '';
  const fromText = Boolean(copiedText || pastedText) || record?.extractionSource === 'pasted_text';
  const fromCamera = Boolean(ocrRead) || record?.extractionSource === 'device_ocr';
  const ocrQuality = ocrRead?.confidence ?? record?.ocrConfidence ?? null;
  // A new photo with AI reading off is read on this phone.
  const readingOnDevice = !record && !textId && !aiReviewService.isEnabled() && !forceDemo && !copiedText;
  const [editLog, setEditLog] = useState([]);
  const [patientContext, setPatientContext] = useState({ records: [], allergies: [] });
  const [exporting, setExporting] = useState(false);
  const [fields, setFields] = useState(null);
  // Every medicine on the prescription (AI scans); empty for one-medicine readings.
  const [medications, setMedications] = useState(() => (Array.isArray(record?.medications) ? record.medications : []));
  const hasMedicationList = medications.length > 0;
  const [demoMode, setDemoMode] = useState(Boolean(record?.isSample));
  const [aiGenerated, setAiGenerated] = useState(record?.extractionSource === 'ai_backend');
  const [analysisWarnings, setAnalysisWarnings] = useState([]);
  const [analysisMetadata, setAnalysisMetadata] = useState(record?.analysisMetadata || null);
  const [consentRequired, setConsentRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editKey, setEditKey] = useState(null);
  const [verified, setVerified] = useState(Boolean(record?.verified && !record?.isSample));
  const [flagIssue, setFlagIssue] = useState(record?.status === 'Flagged');
  const [saving, setSaving] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [showFullText, setShowFullText] = useState(false);

  const load = useCallback(async ({ uploadConsent = false } = {}) => {
    setLoading(true);
    setError(null);
    setConsentRequired(false);
    try {
      // Only AI scans and saved records have a medicine list; other readers show one medicine.
      if (!record) setMedications([]);
      if (record) {
        setDemoMode(Boolean(record.isSample));
        setAiGenerated(record.extractionSource === 'ai_backend');
        setAnalysisWarnings(
          Array.isArray(record.extractionWarnings) ? record.extractionWarnings : []
        );
        setAnalysisMetadata(record.analysisMetadata || null);
        if (record.status === 'Reviewed' && !record.isSample) setVerified(true);
        setFields(fieldsFromRecord(record));
        setMedications(Array.isArray(record.medications) ? record.medications : []);
      } else if (copiedText) {
        const result = parsePrescriptionText(copiedText, { source: 'pasted_text' });
        setDemoMode(false);
        setAiGenerated(false);
        setAnalysisWarnings([]);
        setAnalysisMetadata(null);
        setFields(result.fields);
      } else if (textId) {
        // Pasted text is read on the device; it is never sent to the AI server.
        if (!pastedText) throw new Error('The pasted text is no longer available. Go back and paste it again.');
        const result = await ocrService.processPrescription(null, { rawText: pastedText });
        setDemoMode(false);
        setAiGenerated(false);
        setAnalysisWarnings([]);
        setAnalysisMetadata(null);
        setFields(result.fields);
      } else if (aiReviewService.isEnabled()) {
        const configurationError = aiReviewService.getConfigurationError();
        if (configurationError) throw new Error(configurationError);
        if (!uploadConsent) {
          setConsentRequired(true);
          return;
        }
        // Every medicine on the prescription (POST /api/scan). Nothing is confirmed
        // automatically: each medicine has to be checked by the user.
        const result = await aiReviewService.scanPrescription(pages.length ? pages : imageUri, {
          consent: uploadConsent,
        });
        const scanned = medicationsFromScan(result.prescription);
        setDemoMode(false);
        setAiGenerated(true);
        setAnalysisWarnings(
          [
            !result.prescription.patientName ? 'The patient name was not found.' : '',
            !result.prescription.doctorName ? 'The prescriber was not found.' : '',
            scanned.length > 1 ? `${scanned.length} medicines were found. Check each one below.` : '',
          ].filter(Boolean)
        );
        setAnalysisMetadata({
          provider: result.provider,
          model: result.model,
          completedAt: result.processedAt,
        });
        setMedications(scanned);
        setFields(fieldsFromScan(result.prescription, scanned));
      } else if (!forceDemo) {
        // Read on this phone with the free text reader; the photo is not uploaded.
        setOcrProgress(null);
        const read = await recognizeImages(pages.length ? pages : [imageUri], { onProgress: setOcrProgress });
        if (read.text.replace(/\s/g, '').length < 8) {
          throw new Error(
            "No readable text was found in this photo. If it is handwritten, copy the text with your phone’s reader (above). If it is printed, try a sharper, well-lit photo of the whole slip."
          );
        }
        const result = parsePrescriptionText(read.text, { source: 'device_ocr', ocrConfidence: read.confidence });
        setOcrRead(read);
        setDemoMode(false);
        setAiGenerated(false);
        setAnalysisWarnings([]);
        setAnalysisMetadata(null);
        setFields(result.fields);
      } else {
        const result = await ocrService.processPrescription(imageUri);
        setOcrRead(null);
        setDemoMode(Boolean(result.isDemo));
        setAiGenerated(false);
        setAnalysisWarnings([]);
        setAnalysisMetadata(null);
        setFields(result.fields);
      }
    } catch (loadError) {
      setError(loadError?.message || 'We could not extract details from this image. You can retry or rescan.');
    } finally {
      setLoading(false);
    }
  }, [imageUri, pages, record, textId, pastedText, forceDemo, copiedText]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // The patient's other records and allergies, for duplicate/interaction/allergy checks.
  const patientNameValue = fields?.patientName?.value || '';
  const currentPatientKey = patientKey(patientNameValue);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const source = isSample ? await storageService.getSampleScans() : await storageService.getHistory();
          const profiles = await storageService.getPatientProfiles();
          const records = currentPatientKey
            ? source.filter(
                (item) => patientKey(item.extracted?.patientName?.value || item.patientName) === currentPatientKey
              )
            : [];
          if (active) {
            setPatientContext({ records, allergies: profiles[currentPatientKey]?.allergies || [] });
          }
        } catch {
          if (active) setPatientContext({ records: [], allergies: [] });
        }
      })();
      return () => {
        active = false;
      };
    }, [currentPatientKey, isSample])
  );

  const safety = useMemo(() => {
    if (!fields) return [];
    const check = (fieldsToCheck) =>
      runSafetyChecks({
        fields: fieldsToCheck,
        patientRecords: patientContext.records,
        allergies: patientContext.allergies,
        currentId: record?.id,
      }).results;
    if (!hasMedicationList) return check(fields);
    // Run the checks for each medicine, and say which medicine each alert is about.
    return medications.flatMap((med, index) =>
      check(medicationAsFields(med, fields)).map((item) => ({
        ...item,
        id: `${index}-${item.id}`,
        title: `${med.drugName || `Medicine ${index + 1}`}: ${item.title}`,
      }))
    );
  }, [fields, medications, hasMedicationList, patientContext, record?.id]);
  const highAlerts = safety.filter((item) => item.level === 'high').length;
  const savedRecord = Boolean(record && !isSample);
  const audit = Array.isArray(record?.audit) ? record.audit : [];

  const exportPdf = async () => {
    if (!fields) return;
    setExporting(true);
    try {
      const snapshot = {
        ...(record || {}),
        extracted: fields,
        status: record?.status || (flagIssue ? 'Flagged' : 'Needs Review'),
        isDemoData: record?.isDemoData ?? demoMode,
        imageUri,
        pages,
        // So the PDF's data security section says correctly whether AI read it.
        analysisMetadata: analysisMetadata || record?.analysisMetadata || null,
        medications,
      };
      await sharePrescriptionPdf(snapshot, { safety });
      if (savedRecord) {
        await storageService.appendAudit(record.id, {
          at: new Date().toISOString(),
          by: sessionService.getUser().name,
          action: 'exported',
          detail: 'PDF summary',
        });
      }
    } catch {
      Alert.alert('Export failed', 'The summary could not be created. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const printPatientSheet = async (lang) => {
    if (!fields) return;
    setSheetOpen(false);
    try {
      const snapshot = { ...(record || {}), extracted: fields, medications };
      await shareHtmlAsPdf(buildInstructionsHtml(snapshot, lang), {
        baseName: `${fields.patientName?.value || 'patient'}-instructions`,
        dialogTitle: t('result.instructions'),
      });
      if (savedRecord) {
        await storageService.appendAudit(record.id, {
          at: new Date().toISOString(),
          by: sessionService.getUser().name,
          action: 'patient-sheet',
          detail: lang === 'fil' ? 'Filipino' : 'English',
        });
      }
    } catch {
      Alert.alert('Print failed', 'The patient sheet could not be created. Please try again.');
    }
  };

  const overallConfidence = useMemo(() => {
    if (!fields) return 0;
    const values = Object.values(fields).map((field) => field.confidence);
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  }, [fields]);

  // With a medicine list, "Extracted details" shows only patient, prescriber and date.
  const detailKeys = useMemo(
    () => (hasMedicationList ? DOCUMENT_FIELD_KEYS : FIELDS.map((field) => field.key)),
    [hasMedicationList]
  );

  const lowConfidenceCount = useMemo(
    () =>
      fields
        ? detailKeys.filter((key) => fields[key] && !fields[key].edited && isLowConfidence(fields[key].confidence)).length
        : 0,
    [fields, detailKeys]
  );

  const medicinesToCheck = useMemo(() => medicationsNeedingAttention(medications), [medications]);
  const medicinesConfirmed = !hasMedicationList || allMedicationsConfirmed(medications);
  const canSignOff = verified && medicinesConfirmed;

  const fieldsToVerifyCount = useMemo(
    () =>
      fields
        ? Object.values(fields).filter(
            (field) => !field.value.trim() || isLowConfidence(field.confidence)
          ).length
        : 0,
    [fields]
  );

  const presentFieldCount = useMemo(
    () => (fields ? Object.values(fields).filter((field) => field.value.trim().length > 0).length : 0),
    [fields]
  );

  const drugRef = useMemo(
    () => (demoMode && fields?.drugName?.value ? findDrugReference(fields.drugName.value) : null),
    [demoMode, fields]
  );

  const needsAttention = useMemo(
    () =>
      !drugRef ||
      Boolean(
        fields &&
          Object.values(fields).some(
            (field) => !field.value.trim() || isLowConfidence(field.confidence)
          )
      ),
    [drugRef, fields]
  );

  /** Edit keys look like "med:2:strength" for medicine 3's strength. */
  const parseMedKey = (key) => {
    const match = /^med:(\d+):(\w+)$/.exec(key || '');
    return match ? { index: Number(match[1]), field: match[2] } : null;
  };

  const saveMedicationEdit = (index, field, value) => {
    const med = medications[index];
    const previous = med?.[field] ?? '';
    if (previous !== value) {
      setEditLog((log) => [
        ...log,
        {
          at: new Date().toISOString(),
          by: sessionService.getUser().name,
          action: 'edited',
          detail: `Medicine ${index + 1} ${medFieldLabel(field)}: "${previous || '—'}" → "${value || '—'}"`,
        },
      ]);
      const next = editMedication(medications, index, field, value);
      setMedications(next);
      if (index === 0) setFields((prev) => syncFirstMedicine(prev, next));
      setVerified(false);
    }
    setEditKey(null);
  };

  const toggleMedicationConfirmed = (index) => {
    setMedications((list) => setMedicationConfirmed(list, index, !list[index].confirmed));
  };

  const saveEdit = (key, value) => {
    const medKey = parseMedKey(key);
    if (medKey) {
      saveMedicationEdit(medKey.index, medKey.field, value);
      return;
    }
    // Keep the first medicine card in step when its fields are edited here.
    if (hasMedicationList) setMedications((list) => syncFieldIntoFirstMedicine(list, key, value));
    const previous = fields?.[key]?.value ?? '';
    if (previous !== value) {
      const label = FIELDS.find((field) => field.key === key)?.label || key;
      setEditLog((log) => [
        ...log,
        {
          at: new Date().toISOString(),
          by: sessionService.getUser().name,
          action: 'edited',
          detail: `${label}: "${previous || '—'}" → "${value || '—'}"`,
        },
      ]);
    }
    setVerified(false);
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], value, edited: true, confidence: 100 },
    }));
    setEditKey(null);
  };

  const handleConfirm = async () => {
    if (isSample) return;
    if (!medicinesConfirmed) {
      Alert.alert(
        'Check every medicine',
        `Tick "I checked this medicine" on each medicine first (${confirmedCount(medications)} of ${medications.length} checked).`
      );
      return;
    }
    if (!verified) {
      Alert.alert(
        'Verification required',
        'Confirm that you compared every field with the original prescription before marking this scan reviewed.'
      );
      return;
    }
    if (!sessionService.can('confirm')) {
      Alert.alert('Not permitted', 'Your role cannot approve prescriptions.');
      return;
    }
    if (sessionService.getUser().hasPin) {
      setPinVisible(true);
      return;
    }
    await saveSignOff({ pinVerified: false });
  };

  const submitPin = async (pin) => {
    if (!sessionService.verifyPin(pin)) return 'That PIN is not right. Try again.';
    setPinVisible(false);
    await saveSignOff({ pinVerified: true });
    return undefined;
  };

  const saveSignOff = async ({ pinVerified }) => {
    setSaving(true);
    try {
      const id = record?.id || `rx_${Date.now()}`;
      const now = new Date().toISOString();
      const user = sessionService.getUser();
      const by = user.name;
      const signOff = {
        at: now,
        by,
        accountId: user.id,
        licenseNo: user.licenseNo || undefined,
        pinVerified,
        alerts: highAlerts,
        action: flagIssue ? 'flagged' : 'reviewed',
        detail: [
          highAlerts ? `${highAlerts} important safety ${highAlerts === 1 ? 'alert' : 'alerts'} acknowledged` : '',
          demoMode ? 'demo data' : '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
      const scanned = {
        at: record?.createdAt || openedAt,
        by,
        action: 'scanned',
        detail: [
          pages.length > 1 ? `${pages.length} pages` : '1 page',
          fromText
            ? imageUri
              ? 'read from text copied from the photo'
              : 'read from pasted text'
            : fromCamera
              ? 'read on this phone'
              : aiGenerated
              ? `read by ${analysisMetadata?.model || 'AI'}`
              : demoMode
                ? 'demo reader'
                : '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
      const auditTrail = [...(record?.audit || (record ? [] : [scanned])), ...editLog, signOff];
      const extractionMetadata = aiGenerated
        ? {
            extractionSource: 'ai_backend',
            extractionWarnings: analysisWarnings,
            analysisMetadata,
          }
        : fromText
          ? { extractionSource: 'pasted_text', sourceText }
          : fromCamera
            ? { extractionSource: 'device_ocr', sourceText, ocrConfidence: ocrQuality }
            : {};
      // Every medicine, as the user confirmed it (empty for one-medicine readings).
      const medicationData = hasMedicationList ? { medications, medicationCount: medications.length } : {};
      const updated = await storageService.updatePrescription(id, {
        status: flagIssue ? 'Flagged' : 'Reviewed',
        extracted: fields,
        ...medicationData,
        ...extractionMetadata,
        confidenceScores: Object.fromEntries(
          Object.entries(fields).map(([key, field]) => [key, field.confidence])
        ),
        confidence: overallConfidence,
        patientName: fields.patientName.value,
        drugName: fields.drugName.value,
        date: fields.date.value || new Date().toISOString(),
        verified: true,
        confirmedBy: by,
        confirmedById: user.id,
        confirmedLicense: user.licenseNo || '',
        pinVerified,
        confirmedAt: now,
        audit: auditTrail,
      });
      const exists = Array.isArray(updated) && updated.some((item) => item.id === id);
      if (!exists) {
        // Keep the photos with the record, outside the camera's temporary cache.
        const storedPages = await persistPhotos(pages, id);
        await storageService.addPrescription({
          id,
          status: flagIssue ? 'Flagged' : 'Reviewed',
          extracted: fields,
          ...medicationData,
          ...extractionMetadata,
          confidence: overallConfidence,
          patientName: fields.patientName.value,
          drugName: fields.drugName.value,
          date: fields.date.value || new Date().toISOString(),
          imageUri: storedPages[0] || imageUri,
          pages: storedPages,
          fileName,
          createdAt: openedAt,
          isDemoData: demoMode,
          verified: true,
          confirmedBy: by,
          confirmedById: user.id,
          confirmedLicense: user.licenseNo || '',
          pinVerified,
          confirmedAt: now,
          audit: auditTrail,
        });
      }
      if (!flagIssue && record?.status !== 'Reviewed') {
        notificationService.recordEvent(NOTIFICATION_TYPES.REVIEWED, {
          id,
          patientName: fields.patientName.value,
        });
      }
      navigation.navigate('Tabs', { screen: 'History' });
    } catch {
      Alert.alert('Save failed', 'The prescription could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const correctFirstAttentionField = () => {
    const firstAttentionField = FIELDS.find(({ key }) => {
      const field = fields?.[key];
      return !field?.value.trim() || isLowConfidence(field.confidence);
    });
    setEditKey(firstAttentionField?.key || FIELDS[0].key);
  };

  // A new photo not read by AI can be re-read with the phone's own reader,
  // which handles handwriting. Suggested strongly when the reading was weak.
  const showHandwritingHelp =
    !record && Boolean(imageUri) && !aiGenerated && !copiedText && !loading && !consentRequired;
  const readingWasWeak =
    Boolean(error) ||
    demoMode ||
    (ocrQuality != null && ocrQuality < 75) ||
    (Boolean(fields) && fieldsToVerifyCount >= 3);

  // The text the fields were filled from: pasted, or found in the photo.
  const sourceCard = (
    <View style={styles.section}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionLabel} accessibilityRole="header">
          {!imageUri ? 'Original text' : fromText ? 'Text copied from photo' : 'Text found in photo'}
        </Text>
        <Text style={styles.tapHint}>
          {!imageUri
            ? 'Pasted · not uploaded'
            : fromText
              ? 'Copied by your phone'
              : ocrQuality != null
              ? `${Math.round(ocrQuality)}% clear · not uploaded`
              : 'Read on this phone'}
        </Text>
      </View>
      <View style={styles.sourceCard}>
        <Text style={styles.sourceText} selectable numberOfLines={showFullText ? undefined : 6}>
          {sourceText}
        </Text>
        {sourceText.split(/\n/).length > 6 ? (
          <Pressable
            onPress={() => setShowFullText((value) => !value)}
            accessibilityRole="button"
            accessibilityLabel={showFullText ? 'Show less of the text' : 'Show all of the text'}
            hitSlop={8}
          >
            <Text style={styles.sourceToggle}>{showFullText ? 'Show less' : 'Show all'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const progressPercent = ocrProgress?.progress != null ? Math.round(ocrProgress.progress * 100) : null;
  const loadingLabel = fromText
    ? 'Reading pasted text'
    : aiReviewService.isEnabled()
      ? 'Extracting prescription fields'
      : readingOnDevice
        ? `${ocrProgress?.label || 'Preparing the photo'}${progressPercent != null ? ` · ${progressPercent}%` : ''}`
        : 'Simulating AI review (demo only)';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Header
          embedded
          title="Results"
          subtitle={
            consentRequired
              ? 'Review upload details'
              : loading
              ? record
                ? 'Loading saved record'
                : fromText
                  ? 'Reading pasted text'
                  : aiReviewService.isEnabled()
                  ? 'Extracting prescription fields'
                  : readingOnDevice
                  ? 'Reading the photo on this phone'
                  : 'Simulating review — demo only'
              : error
                ? readingOnDevice
                  ? 'The photo could not be read'
                  : 'The prescription could not be read'
              : demoMode
                ? 'Simulated review preview'
                : fromText
                  ? imageUri
                    ? 'Read from copied text · check each field'
                    : 'Read from pasted text · check each field'
                  : fromCamera
                    ? 'Read on this phone · check each field'
                    : 'Review extracted prescription fields'
          }
          onBack={() => navigation.goBack()}
        />
        <Disclaimer compact dismissible={false} />

        {sourceText && !imageUri ? sourceCard : null}

        {imageUri ? (
          <View style={styles.section}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel} accessibilityRole="header">
                Original prescription
              </Text>
              <Text style={styles.tapHint}>Tap to zoom</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.imageCard, pressed && styles.imagePressed]}
              onPress={() => setPreviewVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Enlarge original prescription image"
            >
              <StoredImage
                uri={shownImage}
                style={styles.prescriptionImage}
                resizeMode="contain"
                accessible
                accessibilityLabel="Original prescription image"
              />
            </Pressable>
            {pages.length > 1 ? (
              <View style={styles.pageStrip} accessibilityRole="tablist">
                {pages.map((uri, index) => (
                  <Pressable
                    key={uri + index}
                    style={[styles.pageThumb, index === pageIndex && styles.pageThumbActive]}
                    onPress={() => setPageIndex(index)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: index === pageIndex }}
                    accessibilityLabel={`Page ${index + 1} of ${pages.length}`}
                  >
                    <StoredImage uri={uri} style={styles.pageThumbImage} resizeMode="cover" />
                    <Text style={styles.pageThumbLabel}>{index + 1}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
            {fileName ? (
              <Text style={styles.fileName} numberOfLines={1}>
                {pages.length > 1 ? `${pages.length} pages · ` : ''}
                {fileName}
              </Text>
            ) : null}
          </View>
        ) : null}

        {sourceText && imageUri && !loading ? sourceCard : null}

        {showHandwritingHelp ? (
          <HandwritingHelper
            photoUri={shownImage}
            prominent={readingWasWeak}
            onOpenPhoto={() => setPreviewVisible(true)}
            onText={(text) => {
              // Show the loading state until load() re-reads from this text;
              // after a failed reading there are no fields to show yet.
              setLoading(true);
              setError(null);
              setOcrRead(null);
              setCopiedText(text);
            }}
          />
        ) : null}

        {demoMode && !loading && fields ? (
          <Pressable
            style={({ pressed }) => [styles.demoChip, pressed && styles.toolPressed]}
            onPress={needsAttention ? correctFirstAttentionField : undefined}
            accessibilityRole={needsAttention ? 'button' : 'text'}
            accessibilityLabel={`Demo reading. ${needsAttention ? `${fieldsToVerifyCount || 1} to check. Tap to correct the first one.` : 'All fields read.'}`}
          >
            <View style={styles.demoDot} />
            <Text style={styles.demoChipText}>
              Demo reading{needsAttention ? ` · ${fieldsToVerifyCount || 1} to check` : ''}
            </Text>
          </Pressable>
        ) : null}

        {consentRequired && !loading ? (
          <AIUploadConsentCard
            disclosure={aiReviewService.getUploadDisclosure()}
            onConsent={() => load({ uploadConsent: true })}
            onCancel={() => navigation.goBack()}
          />
        ) : loading ? (
          <View>
            <View
              style={styles.analyzingNotice}
              accessible
              accessibilityRole={readingOnDevice ? 'progressbar' : undefined}
              accessibilityLabel={loadingLabel}
            >
              <ActivityIndicator size="small" color={theme.colors.primaryDark} />
              <Text style={styles.analyzingText}>{loadingLabel}…</Text>
            </View>
            {readingOnDevice ? (
              <View style={styles.ocrStatus}>
                <View style={styles.ocrTrack}>
                  <View style={[styles.ocrFill, { width: `${Math.max(4, progressPercent ?? 4)}%` }]} />
                </View>
                <Text style={styles.ocrHint}>
                  {ocrProgress?.label === 'Getting the text reader ready'
                    ? 'The first time, the free text reader is downloaded (a few MB). The photo itself is not uploaded.'
                    : 'Read on this phone. The photo is not uploaded.'}
                </Text>
              </View>
            ) : null}
            <View style={styles.loadingBody}>
              <Skeleton width="100%" height={220} radius={theme.radius.card + 4} />
              <Skeleton width="38%" height={16} />
              <SkeletonTiles count={6} columns={2} height={96} icon={false} />
            </View>
          </View>
        ) : error ? (
          <View style={styles.errorCard}>
            <AlertTriangle size={20} color={theme.colors.error} strokeWidth={theme.icon.strokeWidth} />
            <Text style={styles.errorTitle}>{readingOnDevice ? "Couldn't read this photo" : 'Could not analyze image'}</Text>
            <Text style={styles.errorBody}>{error}</Text>
            <Pressable
              style={[styles.buttonPrimary, styles.errorAction]}
              onPress={() => load()}
              accessibilityRole="button"
              accessibilityLabel="Try reading again"
            >
              <RefreshCw size={18} color={theme.colors.onPrimary} strokeWidth={theme.icon.strokeWidth} />
              <Text style={styles.buttonPrimaryText}>Try again</Text>
            </Pressable>
            <Pressable
              style={[styles.buttonSecondary, styles.secondarySpaced, styles.errorAction]}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Take a new photo"
            >
              <Camera size={18} color={theme.colors.text} strokeWidth={theme.icon.strokeWidth} />
              <Text style={styles.buttonSecondaryText}>Take a new photo</Text>
            </Pressable>
            {readingOnDevice ? (
              <>
                <Pressable
                  style={({ pressed }) => [styles.demoLink, pressed && styles.toolPressed]}
                  onPress={() => setForceDemo(true)}
                  accessibilityRole="button"
                  accessibilityLabel="Show a demo reading instead. It is labelled as demo data."
                  hitSlop={8}
                >
                  <Text style={styles.demoLinkText}>Show a demo reading instead</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ) : (
          <>
            {(() => {
              const value = (key) => displayValue(key, fields[key]?.value?.trim() || '');
              const badge = !record
                ? STATUS_BADGES.new
                : STATUS_BADGES[record.status] || STATUS_BADGES.review;
              const detail = [value('strength'), value('dosageForm')].filter(Boolean).join(' · ');
              const confidenceColor = lowConfidenceCount > 0 ? '#FFD84D' : '#3DDC7E';
              return (
                <View
                  style={styles.summary}
                  accessible
                  accessibilityLabel={[
                    value('drugName') || 'Unknown medicine',
                    detail,
                    value('frequency'),
                    patientNameValue && `for ${patientNameValue}`,
                    badge.label,
                    `${overallConfidence} percent confidence`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                >
                  <View style={styles.summaryTop}>
                    <View style={styles.summaryBadge}>
                      <View style={[styles.summaryDot, { backgroundColor: badge.dot }]} />
                      <Text style={styles.summaryBadgeText}>{badge.label}</Text>
                    </View>
                    <View style={styles.summaryScore}>
                      <Text style={styles.summaryScoreValue}>{overallConfidence}%</Text>
                      <Text style={styles.summaryScoreLabel}>confidence</Text>
                    </View>
                  </View>
                  <View style={styles.summaryCopy}>
                    <Text style={styles.summaryDrug} numberOfLines={2}>
                      {value('drugName') || 'Unknown medicine'}
                    </Text>
                    {medications.length > 1 ? (
                      <Text style={styles.summaryDetail}>
                        {`+ ${medications.length - 1} more ${medications.length === 2 ? 'medicine' : 'medicines'} below`}
                      </Text>
                    ) : null}
                    {detail ? <Text style={styles.summaryDetail}>{detail}</Text> : null}
                    {value('frequency') ? <Text style={styles.summaryDetail}>{value('frequency')}</Text> : null}
                  </View>
                  <View style={styles.summaryTrack}>
                    <View style={[styles.summaryFill, { width: `${overallConfidence}%`, backgroundColor: confidenceColor }]} />
                  </View>
                  <View style={styles.summaryFooter}>
                    <View style={styles.summaryPerson}>
                      <Avatar name={patientNameValue || '?'} size={32} />
                      <View style={styles.summaryPersonCopy}>
                        <Text style={styles.summaryPersonName} numberOfLines={1}>
                          {patientNameValue || 'Unknown patient'}
                        </Text>
                        {value('quantity') ? (
                          <Text style={styles.summaryMeta} numberOfLines={1}>
                            Qty {value('quantity')}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.summaryFacts}>
                      {value('prescriber') ? (
                        <View style={styles.summaryFact}>
                          <Stethoscope size={12} color="rgba(255,255,255,0.7)" strokeWidth={2} />
                          <Text style={styles.summaryMeta} numberOfLines={1}>
                            {value('prescriber')}
                          </Text>
                        </View>
                      ) : null}
                      {value('date') ? (
                        <View style={styles.summaryFact}>
                          <CalendarDays size={12} color="rgba(255,255,255,0.7)" strokeWidth={2} />
                          <Text style={styles.summaryMeta} numberOfLines={1}>
                            {value('date')}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            })()}

            {aiGenerated ? (
              <AIExtractionSummary
                presentFieldCount={presentFieldCount}
                totalFieldCount={FIELDS.length}
                fieldsToVerifyCount={fieldsToVerifyCount}
                warnings={analysisWarnings}
              />
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel} accessibilityRole="header">
                  Extracted details
                </Text>
                <Text style={[styles.tapHint, lowConfidenceCount > 0 && { color: theme.colors.amber }]}>
                  {lowConfidenceCount > 0 ? `${lowConfidenceCount} to verify` : 'Tap a field to edit'}
                </Text>
              </View>

              <View style={styles.fieldGrid}>
                {FIELDS.filter(({ key }) => detailKeys.includes(key)).map(({ key, label }) => {
                  const field = fields[key];
                  const low = isLowConfidence(field.confidence);
                  const missing = !field.value.trim();
                  const attention = (low || missing) && !field.edited;
                  const color = getConfidenceColor(field.confidence, theme.colors);
                  return (
                    <Pressable
                      key={key}
                      style={({ pressed, hovered }) => [
                        styles.fieldTile,
                        WIDE_FIELDS.has(key) && styles.fieldTileWide,
                        attention && styles.fieldTileAttention,
                        hovered && styles.fieldTileHovered,
                        pressed && styles.fieldTilePressed,
                      ]}
                      onPress={() => setEditKey(key)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${label}: ${field.value || 'not detected'}. Confidence ${field.confidence} percent, ${getConfidenceLabel(field.confidence)}${low ? ', verify' : ''}${field.edited ? ', edited' : ''}`}
                    >
                      <View style={styles.fieldTop}>
                        <Text style={styles.fieldLabel} numberOfLines={1}>
                          {label}
                        </Text>
                        <View style={styles.fieldEdit}>
                          <Pencil size={12} color={theme.colors.textSecondary} strokeWidth={2.2} />
                        </View>
                      </View>
                      <Text style={[styles.fieldValue, missing && styles.fieldValueMissing]} numberOfLines={2}>
                        {displayValue(key, field.value) || 'Not detected'}
                      </Text>
                      {field.edited ? (
                        <View style={styles.editedTag}>
                          <Check size={11} color={theme.colors.accents.green.fg} strokeWidth={3} />
                          <Text style={styles.editedText}>Edited by you</Text>
                        </View>
                      ) : missing ? (
                        <Text style={styles.addHint}>Tap to add</Text>
                      ) : (
                        <View style={styles.confRow}>
                          <View style={styles.confTrack}>
                            <View
                              style={[styles.confFill, { width: `${Math.max(4, field.confidence)}%`, backgroundColor: color }]}
                            />
                          </View>
                          <Text style={[styles.confText, attention && { color }]}>{field.confidence}%</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {hasMedicationList ? (
              <View style={styles.section}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.sectionLabel} accessibilityRole="header">
                    Medicines ({medications.length})
                  </Text>
                  <Text
                    style={[
                      styles.tapHint,
                      !medicinesConfirmed && { color: theme.colors.amber },
                      medicinesConfirmed && { color: theme.colors.accents.green.fg },
                    ]}
                  >
                    {`${confirmedCount(medications)} of ${medications.length} checked`}
                    {medicinesToCheck > 0 ? ` · ${medicinesToCheck} need a look` : ''}
                  </Text>
                </View>
                <MedicationList
                  medications={medications}
                  readOnly={isSample}
                  onEdit={(index, key) => setEditKey(`med:${index}:${key}`)}
                  onToggleConfirmed={toggleMedicationConfirmed}
                />
              </View>
            ) : null}

            <View style={styles.section}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel} accessibilityRole="header">
                  Safety checks
                </Text>
                {safety.length ? (
                  <Text style={[styles.tapHint, highAlerts ? { color: theme.colors.red } : null]}>
                    {highAlerts ? `${highAlerts} important` : `${safety.length} to check`}
                  </Text>
                ) : null}
              </View>
              <SafetyAlerts
                results={safety}
                checkedAgainst={`dose limits, interactions, duplicates and allergies · ${getDrugs().length} reference medicines`}
              />
            </View>

            {record?.verified && record?.confirmedBy ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel} accessibilityRole="header">
                  Pharmacist sign-off
                </Text>
                <View style={styles.signOffCard}>
                  <View style={styles.signOffTop}>
                    <Avatar name={record.confirmedBy} size={40} />
                    <View style={styles.signOffCopy}>
                      <Text style={styles.signOffName}>
                        {record.confirmedBy}
                        {record.confirmedLicense ? <Text style={styles.signOffMeta}> · Lic. {record.confirmedLicense}</Text> : null}
                      </Text>
                      <Text style={styles.signOffMeta}>
                        {record.status === 'Flagged' ? 'Flagged for clarification' : 'Signed off as reviewed'}
                        {record.confirmedAt
                          ? ` · ${new Date(record.confirmedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
                          : ''}
                      </Text>
                    </View>
                    <View style={[styles.signOffSeal, record.status === 'Flagged' && styles.signOffSealFlag]}>
                      <Check size={16} color="#FFFFFF" strokeWidth={3} />
                    </View>
                  </View>
                  {audit.length ? (
                    <View style={styles.auditWrap}>
                      <CollapsibleRow icon={HistoryIcon} title="Audit trail" subtitle={`${audit.length} ${audit.length === 1 ? 'entry' : 'entries'} · who did what, and when`}>
                        {audit.map((entry, index) => (
                          <View key={`${entry.at}-${index}`} style={styles.auditRow}>
                            <View style={styles.auditDot} />
                            <View style={styles.auditCopy}>
                              <Text style={styles.auditTitle}>
                                {AUDIT_LABELS[entry.action] || entry.action}
                                <Text style={styles.auditBy}> · {entry.by}</Text>
                              </Text>
                              {entry.detail ? <Text style={styles.auditDetail}>{entry.detail}</Text> : null}
                              <Text style={styles.auditTime}>
                                {new Date(entry.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </CollapsibleRow>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}

            <View style={styles.toolGrid}>
              <Pressable
                style={({ pressed }) => [styles.toolTile, { backgroundColor: theme.colors.accents.green.bg }, pressed && styles.tilePressed]}
                onPress={exportPdf}
                disabled={exporting}
                accessibilityRole="button"
                accessibilityLabel="Create a PDF summary"
              >
                <View style={[styles.toolIcon, { backgroundColor: theme.colors.accents.green.solid }]}>
                  {exporting ? <ActivityIndicator size="small" color="#FFFFFF" /> : <FileDown size={18} color="#FFFFFF" strokeWidth={2.2} />}
                </View>
                <Text style={[styles.toolText, { color: theme.colors.accents.green.fg }]} numberOfLines={1}>
                  {t('result.pdf')}
                </Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [
                  styles.toolTile,
                  { backgroundColor: theme.colors.accents.rose.bg },
                  sheetOpen && styles.toolTileOpen,
                  pressed && styles.tilePressed,
                ]}
                onPress={() => setSheetOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityState={{ expanded: sheetOpen }}
                accessibilityLabel={t('result.instructions')}
              >
                <View style={[styles.toolIcon, { backgroundColor: theme.colors.accents.rose.solid }]}>
                  <FileHeart size={18} color="#FFFFFF" strokeWidth={2.2} />
                </View>
                <Text style={[styles.toolText, { color: theme.colors.accents.rose.fg }]} numberOfLines={1}>
                  {t('result.instructions')}
                </Text>
              </Pressable>
              {savedRecord ? (
                <Pressable
                  style={({ pressed }) => [styles.toolTile, { backgroundColor: theme.colors.accents.violet.bg }, pressed && styles.tilePressed]}
                  onPress={() => navigation.navigate('DispenseCheck', { recordId: record.id })}
                  accessibilityRole="button"
                  accessibilityLabel={t('result.boxCheck')}
                >
                  <View style={[styles.toolIcon, { backgroundColor: theme.colors.accents.violet.solid }]}>
                    <Barcode size={18} color="#FFFFFF" strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.toolText, { color: theme.colors.accents.violet.fg }]} numberOfLines={1}>
                    {t('result.boxCheck')}
                  </Text>
                </Pressable>
              ) : null}
              {currentPatientKey && (savedRecord || isSample) ? (
                <Pressable
                  style={({ pressed }) => [styles.toolTile, { backgroundColor: theme.colors.accents.blue.bg }, pressed && styles.tilePressed]}
                  onPress={() =>
                    navigation.navigate('PatientDetail', { key: currentPatientKey, name: patientNameValue, sample: isSample })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Open patient history for ${patientNameValue}`}
                >
                  <View style={styles.toolTileTop}>
                    <Avatar name={patientNameValue} size={36} />
                    <ArrowUpRight size={16} color={theme.colors.accents.blue.fg} strokeWidth={2.2} />
                  </View>
                  <Text style={[styles.toolText, { color: theme.colors.accents.blue.fg }]} numberOfLines={1}>
                    {t('result.patient')}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            {sheetOpen ? (
              <View style={styles.sheetChoice}>
                <Text style={styles.sheetChoiceLabel}>{t('profile.language')}</Text>
                {[
                  { code: 'en', label: 'English' },
                  { code: 'fil', label: 'Filipino' },
                ].map((option) => (
                  <Pressable
                    key={option.code}
                    style={({ pressed }) => [
                      styles.sheetOption,
                      option.code === language && styles.sheetOptionPreferred,
                      pressed && styles.toolPressed,
                    ]}
                    onPress={() => printPatientSheet(option.code)}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('result.instructions')}: ${option.label}`}
                  >
                    <Text style={styles.sheetOptionText}>{option.label}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {!isSample ? (
              <>
                <Text style={[styles.sectionLabel, styles.verificationLabel]} accessibilityRole="header">
                  {savedRecord ? 'Update sign-off' : 'Sign-off'}
                </Text>
                {demoMode ? (
                  <Text style={styles.demoReferenceNote}>
                    Demo reading: this record will be saved and labelled as demo data.
                  </Text>
                ) : null}
                <View style={styles.verificationCard}>
                  <Pressable
                    style={[styles.checkRow, verified && styles.checkRowVerified]}
                    onPress={() => setVerified((value) => !value)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: verified }}
                    accessibilityLabel="I verified every field against the original prescription"
                  >
                    <View style={[styles.checkbox, verified && styles.checkboxOn]}>
                      {verified ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <View style={styles.checkTextWrap}>
                      <Text style={styles.checkTitle}>
                        I verified all fields against the original prescription
                      </Text>
                      <Text style={styles.checkSubtitle}>
                        Patient, medication, strength, dosage, frequency, and prescriber confirmed.
                      </Text>
                    </View>
                  </Pressable>

                  <View style={styles.checkDivider} />

                  <Pressable
                    style={[styles.checkRow, flagIssue && styles.checkRowFlagged]}
                    onPress={() => setFlagIssue((value) => !value)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: flagIssue }}
                    accessibilityLabel="Flag possible issue for clinical follow-up"
                  >
                    <View style={[styles.checkbox, flagIssue && styles.checkboxFlag]}>
                      {flagIssue ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                    </View>
                    <View style={styles.checkTextWrap}>
                      <Text style={[styles.checkTitle, flagIssue && { color: theme.colors.red }]}>
                        Flag for clinical clarification
                      </Text>
                      <Text style={styles.checkSubtitle}>
                        Mark for follow-up if ambiguous dosage, interaction, or missing data is noted.
                      </Text>
                    </View>
                  </Pressable>
                </View>

                {!medicinesConfirmed ? (
                  <Text style={[styles.tapHint, { color: theme.colors.amber }]}>
                    {`Tick "I checked this medicine" on each medicine above to continue (${confirmedCount(medications)} of ${medications.length} checked).`}
                  </Text>
                ) : null}

                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.buttonSecondary}
                    onPress={() => navigation.goBack()}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Rescan prescription"
                  >
                    <Text style={styles.buttonSecondaryText}>Rescan</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.buttonPrimary, !canSignOff && styles.buttonPrimaryDisabled]}
                    onPress={handleConfirm}
                    disabled={saving || !canSignOff}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: saving || !canSignOff }}
                    accessibilityLabel={flagIssue ? 'Save and flag for clarification' : 'Confirm and mark reviewed'}
                  >
                    {saving ? (
                      <ActivityIndicator color={theme.colors.onPrimary} />
                    ) : null}
                    <Text style={styles.buttonPrimaryText}>
                      {saving ? 'Saving…' : flagIssue ? 'Save as flagged' : 'Mark as reviewed'}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <View style={styles.actionRow}>
                <Pressable
                  style={styles.sampleCloseButton}
                  onPress={() => navigation.goBack()}
                  accessibilityRole="button"
                  accessibilityLabel={isSample ? 'Close example scan' : 'Return to scan'}
                >
                  <Text style={styles.buttonPrimaryText}>
                    {isSample ? 'Close example' : 'Back to scan'}
                  </Text>
                </Pressable>
              </View>
            )}
          </>
        )}
      </ScrollView>

      <PinPrompt
        visible={pinVisible}
        title={t('result.signPin')}
        message={flagIssue ? 'Save as flagged' : 'Mark as reviewed'}
        confirmLabel={flagIssue ? 'Save as flagged' : 'Mark as reviewed'}
        onSubmit={submitPin}
        onCancel={() => setPinVisible(false)}
      />
      {editKey && fields ? (
        <EditFieldModal
          key={editKey}
          visible
          fieldName={
            parseMedKey(editKey)
              ? `Medicine ${parseMedKey(editKey).index + 1} · ${medFieldLabel(parseMedKey(editKey).field)}`
              : FIELDS.find((field) => field.key === editKey).label
          }
          currentValue={
            parseMedKey(editKey)
              ? medications[parseMedKey(editKey).index]?.[parseMedKey(editKey).field] ?? ''
              : fields[editKey].value
          }
          onSave={(value) => saveEdit(editKey, value)}
          onCancel={() => setEditKey(null)}
        />
      ) : null}
      <Modal
        visible={previewVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
        accessibilityViewIsModal
      >
        <View style={styles.previewOverlay}>
          <Pressable
            style={styles.previewBackdrop}
            onPress={() => setPreviewVisible(false)}
            accessibilityLabel="Close prescription preview"
          />
          <SafeAreaView style={styles.previewContent} edges={['top', 'bottom']}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle} accessibilityRole="header">
                Original prescription
              </Text>
              <Pressable
                style={styles.previewClose}
                onPress={() => setPreviewVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close prescription preview"
              >
                <X size={theme.icon.size} color="#FFFFFF" strokeWidth={theme.icon.strokeWidth} />
              </Pressable>
            </View>
            <CopyablePhoto
              uri={shownImage}
              style={styles.previewImage}
              accessible
              accessibilityLabel="Expanded original prescription image"
            />
            {Platform.OS === 'ios' ? (
              <View style={styles.liveTextBar}>
                <Text style={styles.liveTextHint}>
                  To copy the words, touch and hold them (or tap the Live Text button), then Select All and Copy.
                </Text>
                <Pressable
                  style={({ pressed }) => [styles.liveTextDone, pressed && styles.toolPressed]}
                  onPress={() => setPreviewVisible(false)}
                  accessibilityRole="button"
                  accessibilityLabel="Done, go back to paste the text"
                >
                  <Text style={styles.liveTextDoneText}>Done</Text>
                </Pressable>
              </View>
            ) : null}
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout, shadow }) =>
  StyleSheet.create({
    pageStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
    pageThumb: {
      width: 52,
      height: 64,
      borderRadius: radius.sm,
      overflow: 'hidden',
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: colors.surfaceMuted,
    },
    pageThumbActive: { borderColor: colors.primary },
    pageThumbImage: { width: '100%', height: '100%' },
    pageThumbLabel: {
      position: 'absolute',
      right: 3,
      bottom: 3,
      minWidth: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      overflow: 'hidden',
      backgroundColor: 'rgba(11,13,18,0.7)',
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: typography.weight.bold,
      textAlign: 'center',
    },
    signOffCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: 'hidden',
    },
    signOffTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
    signOffCopy: { flex: 1, minWidth: 0, gap: 2 },
    signOffName: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    signOffMeta: { fontSize: typography.size.small, color: colors.textSecondary },
    signOffSeal: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.success,
      alignItems: 'center',
      justifyContent: 'center',
    },
    signOffSealFlag: { backgroundColor: colors.red },
    auditWrap: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    auditRow: { flexDirection: 'row', gap: spacing.sm },
    auditDot: { width: 8, height: 8, borderRadius: 4, marginTop: 7, backgroundColor: colors.primary },
    auditCopy: { flex: 1, minWidth: 0, gap: 1 },
    auditTitle: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
    auditBy: { fontWeight: typography.weight.regular, color: colors.textSecondary },
    auditDetail: { fontSize: typography.size.caption, color: colors.textSecondary },
    auditTime: { fontSize: typography.size.caption, color: colors.muted, ...typography.numeric },
    toolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    toolTile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 100,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.sm,
      justifyContent: 'space-between',
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    toolTileTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    toolTileOpen: { borderColor: colors.accents.rose.solid },
    toolIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    tilePressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
    toolPressed: { backgroundColor: colors.surfaceMuted },
    sheetChoice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      padding: spacing.xs,
      paddingLeft: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.accents.rose.bg,
    },
    sheetChoiceLabel: { flex: 1, fontSize: typography.size.small, color: colors.accents.rose.fg, fontWeight: typography.weight.semibold },
    sheetOption: {
      minHeight: 38,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    sheetOptionPreferred: { borderWidth: 1, borderColor: colors.accents.rose.fg },
    sheetOptionText: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
    demoChip: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.accents.amber.bg,
    },
    demoDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accents.amber.solid },
    demoChipText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.accents.amber.fg },
    toolText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.lg,
    },
    section: { gap: spacing.sm },
    // Same look as components/SectionHeader.
    sectionHeaderRow: {
      minHeight: 32,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    sectionLabel: {
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    verificationLabel: {
      marginBottom: -spacing.xs,
    },
    tapHint: {
      fontSize: typography.size.caption,
      color: colors.muted,
    },
    analyzingNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xxs,
      marginBottom: spacing.xs,
    },
    analyzingText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      color: colors.textSecondary,
    },
    imageCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.xs,
    },
    imagePressed: { opacity: 0.85 },
    prescriptionImage: {
      width: '100%',
      height: 220,
      borderRadius: radius.control - 4,
      backgroundColor: colors.surfaceMuted,
    },
    fileName: {
      fontSize: typography.size.caption,
      color: colors.muted,
      paddingHorizontal: spacing.xxs,
      ...typography.numeric,
    },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.xxs,
    },
    summaryTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    summaryLine: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.textSecondary,
      ...typography.numeric,
    },
    summaryAttention: {
      color: colors.amber,
      fontWeight: typography.weight.semibold,
    },
    note: {
      marginTop: spacing.xxs,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    fieldGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    fieldTile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 96,
      borderRadius: radius.card,
      padding: spacing.md,
      paddingRight: spacing.sm,
      gap: spacing.xs,
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
    },
    fieldTileWide: { flexBasis: '100%' },
    fieldTileAttention: { backgroundColor: colors.accents.yellow.bg },
    fieldTileHovered: { backgroundColor: colors.surfaceMuted },
    fieldTilePressed: { transform: [{ scale: 0.97 }], opacity: 0.9 },
    fieldTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
    fieldLabel: {
      flex: 1,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
    },
    fieldEdit: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    fieldValue: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    fieldValueMissing: {
      color: colors.gray,
      fontWeight: typography.weight.medium,
      fontStyle: 'italic',
    },
    confRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingRight: spacing.xs },
    confTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(127,127,127,0.18)', overflow: 'hidden' },
    confFill: { height: 4, borderRadius: 2 },
    confText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted, ...typography.numeric },
    addHint: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.amber },
    editedTag: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: colors.accents.green.bg,
    },
    editedText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.accents.green.fg },
    loadingBody: { gap: spacing.md, marginTop: spacing.sm },
    sourceCard: { borderRadius: radius.card, padding: spacing.md, gap: spacing.xs, backgroundColor: colors.surface },
    sourceText: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.textSecondary,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : Platform.OS === 'android' ? 'monospace' : 'ui-monospace, Menlo, monospace',
    },
    sourceToggle: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.primary },
    summary: {
      borderRadius: radius.card + 4,
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.tiles.ink.bg,
    },
    summaryTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
    summaryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    summaryDot: { width: 8, height: 8, borderRadius: 4 },
    summaryBadgeText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: '#FFFFFF' },
    summaryScore: { alignItems: 'flex-end' },
    summaryScoreValue: {
      fontSize: 24,
      lineHeight: 28,
      fontWeight: typography.weight.bold,
      color: '#FFFFFF',
      ...typography.numeric,
    },
    summaryScoreLabel: { fontSize: typography.size.caption, color: 'rgba(255,255,255,0.6)' },
    summaryCopy: { gap: 2 },
    summaryDrug: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: '#FFFFFF',
    },
    summaryDetail: { fontSize: typography.size.body, lineHeight: typography.lineHeight.body, color: 'rgba(255,255,255,0.72)' },
    summaryTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden' },
    summaryFill: { height: 6, borderRadius: 3 },
    summaryFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    summaryPerson: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    summaryPersonCopy: { flex: 1, minWidth: 0 },
    summaryPersonName: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: '#FFFFFF' },
    summaryFacts: { alignItems: 'flex-end', gap: 2, flexShrink: 1, maxWidth: '50%' },
    summaryFact: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    summaryMeta: { fontSize: typography.size.caption, color: 'rgba(255,255,255,0.7)', ...typography.numeric },
    demoReferenceNote: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
      paddingHorizontal: spacing.xxs,
    },
    drugAlertSection: {
      gap: spacing.xxs,
      padding: spacing.md,
      borderRadius: radius.card,
    },
    drugAlertAmber: { backgroundColor: colors.amberBg },
    drugAlertRed: { backgroundColor: colors.redBg },
    drugAlertHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xxs,
    },
    drugAlertTitle: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.amber,
    },
    drugAlertItem: {
      fontSize: typography.size.small,
      color: colors.text,
      lineHeight: typography.lineHeight.small,
    },
    verificationCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: 'hidden',
    },
    checkRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      minHeight: 56,
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
    },
    checkRowVerified: { backgroundColor: colors.successBg },
    checkRowFlagged: { backgroundColor: colors.redBg },
    checkDivider: {
      height: layout.hairline,
      backgroundColor: colors.divider,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
      backgroundColor: colors.elevated,
    },
    checkboxOn: {
      backgroundColor: colors.success,
      borderColor: colors.success,
    },
    checkboxFlag: {
      backgroundColor: colors.red,
      borderColor: colors.red,
    },
    checkTextWrap: { flex: 1, gap: 2 },
    checkTitle: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    checkSubtitle: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
    },
    actionRow: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    sampleCloseButton: {
      flex: 1,
      minHeight: 52,
      borderRadius: radius.full,
      backgroundColor: colors.primaryAction,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonPrimary: {
      flex: 2,
      minHeight: 52,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.primaryAction,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: spacing.xs,
    },
    buttonPrimaryDisabled: { opacity: 0.35 },
    buttonPrimaryText: {
      color: colors.onPrimary,
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
    },
    buttonSecondary: {
      flex: 1,
      minHeight: 52,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: spacing.xs,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
    },
    buttonSecondaryText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
    },
    secondarySpaced: { marginTop: spacing.sm },
    errorAction: { flex: 0, alignSelf: 'stretch', gap: spacing.xs },
    demoLink: { marginTop: spacing.md, paddingVertical: spacing.xxs },
    demoLinkText: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    ocrStatus: { gap: spacing.xs, paddingHorizontal: spacing.xxs, marginBottom: spacing.md },
    ocrTrack: { height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.surfaceMuted },
    ocrFill: { height: '100%', borderRadius: 3, backgroundColor: colors.tiles.green.bg },
    ocrHint: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    errorCard: {
      alignItems: 'center',
      padding: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: layout.hairline,
      borderColor: colors.border,
    },
    errorTitle: {
      fontSize: 17,
      fontWeight: typography.weight.bold,
      color: colors.text,
      marginTop: spacing.sm,
    },
    errorBody: {
      fontSize: typography.size.small,
      color: colors.muted,
      textAlign: 'center',
      lineHeight: typography.lineHeight.small,
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
    },
    previewOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.92)',
    },
    previewBackdrop: { ...FILL },
    previewContent: {
      flex: 1,
      paddingHorizontal: spacing.md,
    },
    previewHeader: {
      minHeight: layout.controlHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    previewTitle: {
      color: '#FFFFFF',
      fontSize: typography.size.subtitle,
      fontWeight: typography.weight.semibold,
    },
    previewClose: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewImage: {
      flex: 1,
      width: '100%',
      marginBottom: spacing.md,
    },
    liveTextBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.sm,
      paddingLeft: spacing.md,
      marginBottom: spacing.sm,
      borderRadius: radius.card,
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    liveTextHint: { flex: 1, fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: '#FFFFFF' },
    liveTextDone: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
    },
    liveTextDoneText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
  });

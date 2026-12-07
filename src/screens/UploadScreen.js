import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Camera, CameraView } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import {
  AlertTriangle,
  Camera as CameraIcon,
  ChevronLeft,
  ClipboardPaste,
  Crop,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  LockKeyhole,
  Plus,
  RotateCw,
  WifiOff,
  Zap,
  ZapOff,
} from 'lucide-react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import Disclaimer from '../components/Disclaimer';
import Button from '../components/Button';
import DocumentOutline from '../components/DocumentOutline';
import { aiReviewService } from '../services/aiReviewService';
import { useDocumentTracking } from '../hooks/useDocumentTracking';
import { detectDocumentInImage, estimateSharpness } from '../utils/imageAnalysis';
import { useT } from '../i18n';
import { cornersBounds } from '../utils/documentDetector';
import { FILL } from '../theme/fill';

const CAMERA_BG = '#0B0D12';
const TRACK_COLOR = '#FFD84D';
const FOUND_COLOR = '#3DDC7E';
const MAX_PAGES = 5;
const AUTO_HOLD_MS = 1200; // outline must stay put this long before auto-capture
const AUTO_TOLERANCE = 0.035; // allowed corner drift, as a share of the viewfinder
const AUTO_REARM_MS = 2500; // after adding a page, time to turn to the next one
const rearmTime = () => Date.now() + AUTO_REARM_MS;

const getImageSize = (uri) =>
  new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });

const safeDetect = async (uri) => {
  try {
    return await detectDocumentInImage(uri);
  } catch {
    return null;
  }
};

/** Place normalised image corners inside a frame that shows the image with "contain". */
function mapContain(corners, aspect, frameW, frameH) {
  const frameAspect = frameW / frameH;
  const drawnW = aspect > frameAspect ? frameW : frameH * aspect;
  const drawnH = aspect > frameAspect ? frameW / aspect : frameH;
  const offsetX = (frameW - drawnW) / 2;
  const offsetY = (frameH - drawnH) / 2;
  return corners.map(([x, y]) => [offsetX + x * drawnW, offsetY + y * drawnH]);
}

export default function UploadScreen({ navigation, route }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const initialMode = route?.params?.initialMode;
  const [mode, setMode] = useState(initialMode === 'gallery' ? 'gallery' : 'camera');
  const [permission, setPermission] = useState(Platform.OS === 'web' ? 'prompt' : null);
  const [originalUri, setOriginalUri] = useState(null);
  const [imageUri, setImageUri] = useState(null);
  const [fileName, setFileName] = useState(null);
  const [edits, setEdits] = useState({ rotate: 0, crop: false });
  const [detection, setDetection] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
  const cameraRef = useRef(null);
  const viewfinderRef = useRef(null);
  const sourceRef = useRef(null);
  const [flashOpacity] = useState(() => new Animated.Value(0));
  const [pages, setPages] = useState([]);
  const [autoCapture, setAutoCapture] = useState(true);
  const [steady, setSteady] = useState(0);
  const cornersRef = useRef(null);
  const captureRef = useRef(null);
  const armAfterRef = useRef(0);

  const offline =
    Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.onLine === false;
  const privacyMessage = aiReviewService.isEnabled()
    ? 'No image is sent unless you approve it on the next screen.'
    : 'Read on this phone · the image is not uploaded';
  const granted = permission === 'granted';
  const cameraMounted = mode === 'camera' && granted && isFocused;
  const navSpace = insets.bottom + theme.layout.bottomNavHeight + theme.spacing.xs;

  const tracking = useDocumentTracking({
    enabled: cameraMounted && cameraReady && !cameraError,
    cameraRef,
    containerRef: viewfinderRef,
    viewSize,
  });
  const found = Boolean(tracking.corners);
  const autoArmed = autoCapture && cameraMounted && cameraReady && !cameraError && !busy && found;
  const steadyShown = autoArmed ? steady : 0;

  useEffect(() => {
    cornersRef.current = tracking.corners;
  }, [tracking.corners]);

  // Wake a sleeping online AI server while the user lines up the photo.
  useEffect(() => {
    aiReviewService.wakeServer();
  }, []);

  // Auto-capture: once the outline has held still for a moment, take the photo.
  useEffect(() => {
    if (!autoArmed) return undefined;
    const tolerance = AUTO_TOLERANCE * Math.min(viewSize.width || 1, viewSize.height || 1);
    let anchor = null;
    let since = 0;
    const timer = setInterval(() => {
      const corners = cornersRef.current;
      const now = Date.now();
      if (!corners || now < armAfterRef.current) {
        anchor = null;
        setSteady(0);
        return;
      }
      const drift = anchor
        ? Math.max(...corners.map(([x, y], i) => Math.hypot(x - anchor[i][0], y - anchor[i][1])))
        : Infinity;
      if (drift > tolerance) {
        anchor = corners.map((point) => [...point]);
        since = now;
        setSteady(0);
        return;
      }
      const progress = Math.min(1, (now - since) / AUTO_HOLD_MS);
      setSteady(progress);
      if (progress >= 1) {
        clearInterval(timer);
        setSteady(0);
        captureRef.current?.();
      }
    }, 100);
    return () => clearInterval(timer);
  }, [autoArmed, viewSize.width, viewSize.height]);

  useFocusEffect(
    useCallback(() => {
      setMode(initialMode === 'gallery' ? 'gallery' : 'camera');
      setOriginalUri(null);
      setImageUri(null);
      setFileName(null);
      setDetection(null);
      setEdits({ rotate: 0, crop: false });
      setPages([]);
      flashOpacity.stopAnimation();
      flashOpacity.setValue(0);
      return () => {
        // The camera view unmounts when the screen loses focus; it reports ready again on return.
        setTorchOn(false);
        setCameraReady(false);
        setCameraError('');
      };
    }, [initialMode, flashOpacity])
  );

  useEffect(() => {
    if (mode !== 'camera' || Platform.OS === 'web') return undefined;
    let active = true;
    const requestPermission = async () => {
      setPermission('requesting');
      try {
        const existing = await Camera.getCameraPermissionsAsync();
        if (!active) return;
        if (existing.status === 'granted') {
          setPermission('granted');
          return;
        }
        const requested = await Camera.requestCameraPermissionsAsync();
        if (active) setPermission(requested.status === 'granted' ? 'granted' : 'denied');
      } catch {
        if (active) setPermission('denied');
      }
    };
    requestPermission();
    return () => {
      active = false;
    };
  }, [mode]);

  const requestCameraPermission = async () => {
    setPermission('requesting');
    try {
      const result = await Camera.requestCameraPermissionsAsync();
      setPermission(result.status === 'granted' ? 'granted' : 'denied');
    } catch {
      setPermission('denied');
    }
  };

  const setSource = (uri, name) => {
    setOriginalUri(uri);
    setImageUri(uri);
    setFileName(name || uri.split('/').pop() || 'prescription.jpg');
    setEdits({ rotate: 0, crop: false });
    setDetection(null);
    setTorchOn(false);
    setCameraReady(false);
    setMode('preview');
    sourceRef.current = uri;
    safeDetect(uri).then((result) => {
      // Ignore late results if the user already picked another image or edited it.
      if (sourceRef.current === uri) setDetection(result);
    });
  };

  const flashScreen = () => {
    flashOpacity.setValue(0.85);
    Animated.timing(flashOpacity, {
      toValue: 0,
      duration: 260,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const handleCapture = async () => {
    if (!cameraRef.current || busy || !cameraReady) return;
    setBusy(true);
    flashScreen();
    try {
      await tracking.pause();
      const picture = await cameraRef.current.takePictureAsync({ quality: 0.85 });
      setSource(picture.uri, 'prescription-photo.jpg');
    } catch {
      Alert.alert('Capture failed', 'We could not capture the image. Try again or upload from your gallery.');
    } finally {
      tracking.resume();
      setBusy(false);
    }
  };

  useEffect(() => {
    captureRef.current = handleCapture;
  });

  const pickImage = async () => {
    setBusy(true);
    try {
      await tracking.pause();
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: false,
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setSource(asset.uri, asset.fileName || 'prescription.jpg');
      }
    } catch {
      Alert.alert('Upload failed', 'We could not open the gallery. Check your photo permission and try again.');
    } finally {
      tracking.resume();
      setBusy(false);
    }
  };

  const applyEdits = async (nextEdits) => {
    if (!originalUri) return;
    sourceRef.current = null;
    setBusy(true);
    try {
      let base = originalUri;
      let baseDetection = detection;
      if (nextEdits.rotate !== edits.rotate) {
        if (nextEdits.rotate) {
          const rotated = await ImageManipulator.manipulateAsync(
            originalUri,
            [{ rotate: nextEdits.rotate }],
            { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
          );
          base = rotated.uri;
        }
        baseDetection = await safeDetect(base);
      } else if (nextEdits.rotate) {
        const rotated = await ImageManipulator.manipulateAsync(
          originalUri,
          [{ rotate: nextEdits.rotate }],
          { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG }
        );
        base = rotated.uri;
      }

      let finalUri = base;
      if (nextEdits.crop) {
        const { width, height } = await getImageSize(base);
        const box = baseDetection
          ? cornersBounds(baseDetection.corners, 0.015)
          : { x: 0.06, y: 0.06, width: 0.88, height: 0.88 };
        const cropped = await ImageManipulator.manipulateAsync(
          base,
          [
            {
              crop: {
                originX: Math.round(box.x * width),
                originY: Math.round(box.y * height),
                width: Math.max(1, Math.round(box.width * width)),
                height: Math.max(1, Math.round(box.height * height)),
              },
            },
          ],
          { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG }
        );
        finalUri = cropped.uri;
      }
      setDetection(baseDetection);
      setEdits(nextEdits);
      setImageUri(finalUri);
    } catch {
      Alert.alert('Edit failed', 'The image could not be changed. Please choose a different photo.');
    } finally {
      setBusy(false);
    }
  };

  const addPage = () => {
    if (!imageUri) return;
    setPages((list) => [...list, imageUri].slice(0, MAX_PAGES));
    armAfterRef.current = rearmTime();
    retake();
  };

  const continueToResult = () => {
    const all = [...pages, imageUri].filter(Boolean);
    navigation.navigate('Result', { imageUri: all[0], pages: all, fileName });
  };

  const retake = () => {
    // The capture flash stops mid-fade when the camera view unmounts; clear it.
    flashOpacity.stopAnimation();
    flashOpacity.setValue(0);
    sourceRef.current = null;
    setOriginalUri(null);
    setImageUri(null);
    setFileName(null);
    setDetection(null);
    setEdits({ rotate: 0, crop: false });
    setMode('camera');
  };

  if (mode === 'camera') {
    const statusText = !granted
      ? 'Camera is off'
      : cameraError
        ? 'Camera unavailable'
        : !cameraReady
          ? 'Starting camera…'
          : found
            ? autoCapture
              ? steadyShown > 0
                ? 'Hold steady · capturing…'
                : 'Prescription found · hold steady'
              : 'Prescription found · tap to capture'
            : 'Show the whole prescription, with its writing in view';
    return (
      <View style={styles.cameraScreen}>
        {isFocused ? <StatusBar style="light" /> : null}
        <SafeAreaView style={styles.cameraSafe} edges={['top', 'left', 'right']}>
          <View style={styles.cameraTopBar}>
            <Pressable
              style={({ pressed }) => [styles.topButton, pressed && styles.pressed]}
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <ChevronLeft size={22} color="#FFFFFF" strokeWidth={2} />
            </Pressable>
            <View style={styles.cameraTitleWrap}>
              <Text style={styles.cameraTitle} accessibilityRole="header">
                Scan prescription
              </Text>
              {pages.length ? (
                <Text style={styles.cameraSubtitle}>
                  Page {pages.length + 1} · {pages.length} saved
                </Text>
              ) : null}
            </View>
            <Pressable
              style={({ pressed }) => [styles.autoToggle, autoCapture && styles.autoToggleOn, pressed && styles.pressed]}
              onPress={() => setAutoCapture((value) => !value)}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoCapture }}
              accessibilityLabel="Auto-capture when the prescription is steady"
            >
              {autoCapture ? (
                <Zap size={15} color={CAMERA_BG} strokeWidth={2.4} />
              ) : (
                <ZapOff size={15} color="#FFFFFF" strokeWidth={2.2} />
              )}
              <Text style={[styles.autoToggleText, autoCapture && styles.autoToggleTextOn]}>Auto</Text>
            </Pressable>
          </View>

          <View style={styles.viewfinderWrap}>
            <View
              ref={viewfinderRef}
              style={styles.viewfinder}
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                setViewSize({ width, height });
              }}
            >
              {granted ? (
                <>
                  {cameraMounted ? (
                    <CameraView
                      ref={cameraRef}
                      style={StyleSheet.absoluteFill}
                      facing="back"
                      flash="off"
                      enableTorch={torchOn}
                      animateShutter={false}
                      onCameraReady={() => setCameraReady(true)}
                      onMountError={(event) =>
                        setCameraError(event?.message || 'The camera could not start.')
                      }
                    />
                  ) : null}
                  {found ? (
                    <DocumentOutline
                      corners={tracking.corners}
                      width={viewSize.width}
                      height={viewSize.height}
                      color={TRACK_COLOR}
                    />
                  ) : (
                    <FrameCorners />
                  )}
                  {!cameraReady && !cameraError ? (
                    <View style={styles.centerOverlay} pointerEvents="none">
                      <ActivityIndicator color="#FFFFFF" />
                    </View>
                  ) : null}
                  {cameraError ? (
                    <View style={styles.centerOverlay}>
                      <Text style={styles.viewfinderTitle}>Camera unavailable</Text>
                      <Text style={styles.viewfinderBody}>
                        {cameraError} You can still upload a picture.
                      </Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <CameraAccessView permission={permission} onRetry={requestCameraPermission} />
              )}

              <View style={styles.statusPill} pointerEvents="none">
                <View
                  style={[
                    styles.statusDot,
                    { backgroundColor: found ? FOUND_COLOR : 'rgba(255,255,255,0.55)' },
                  ]}
                />
                <Text style={styles.statusText} numberOfLines={1}>
                  {statusText}
                </Text>
              </View>

              <Animated.View
                pointerEvents="none"
                style={[styles.flash, { opacity: flashOpacity }]}
              />
            </View>
          </View>

          <View style={[styles.controls, { paddingBottom: navSpace + theme.spacing.sm }]}>
            <Pressable
              style={({ pressed }) => [styles.pastePill, pressed && styles.pressed]}
              onPress={() => navigation.navigate('PasteText')}
              accessibilityRole="button"
              accessibilityLabel="Paste prescription text instead"
              accessibilityHint="Read a prescription from typed or copied text"
            >
              <ClipboardPaste size={15} color="#FFFFFF" strokeWidth={2.2} />
              <Text style={styles.pastePillText}>Paste text instead</Text>
            </Pressable>
            <View style={styles.controlRow}>
              <ControlButton icon={ImagePlus} label="Upload" onPress={pickImage} disabled={busy} />
              <Pressable
                style={({ pressed }) => [
                  styles.captureButton,
                  (!granted || !cameraReady) && styles.captureDisabled,
                  pressed && styles.capturePressed,
                ]}
                onPress={handleCapture}
                disabled={busy || !granted || !cameraReady}
                accessibilityRole="button"
                accessibilityLabel="Capture prescription"
                accessibilityState={{ disabled: busy || !granted || !cameraReady }}
              >
                {busy ? (
                  <ActivityIndicator color={CAMERA_BG} />
                ) : (
                  <View style={[styles.captureInner, found && styles.captureInnerFound]} />
                )}
                {steadyShown > 0 ? (
                  <Svg width={86} height={86} style={styles.captureRing} pointerEvents="none">
                    <Circle
                      cx={43}
                      cy={43}
                      r={40}
                      stroke={FOUND_COLOR}
                      strokeWidth={4}
                      fill="none"
                      strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 40}`}
                      strokeDashoffset={2 * Math.PI * 40 * (1 - steadyShown)}
                      transform="rotate(-90 43 43)"
                    />
                  </Svg>
                ) : null}
              </Pressable>
              {Platform.OS === 'web' ? (
                <View style={styles.controlSpacer} />
              ) : (
                <ControlButton
                  icon={torchOn ? Flashlight : FlashlightOff}
                  label={torchOn ? 'Light on' : 'Light'}
                  active={torchOn}
                  onPress={() => setTorchOn((value) => !value)}
                  disabled={!granted}
                />
              )}
            </View>
            <View style={styles.cameraPrivacy}>
              <LockKeyhole size={12} color="rgba(255,255,255,0.6)" strokeWidth={2} />
              <Text style={styles.cameraPrivacyText}>{privacyMessage}</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Header title="Scan prescription" onBack={() => navigation.goBack()} embedded />
        {offline ? (
          <View style={styles.offlineBanner}>
            <WifiOff size={16} color={theme.colors.textSecondary} strokeWidth={theme.icon.strokeWidth} />
            <Text style={styles.offlineText}>
              Offline: scanning stays on this device. No image is uploaded.
            </Text>
          </View>
        ) : null}
        {mode === 'preview' && imageUri ? (
          <PreviewView
            uri={imageUri}
            fileName={fileName}
            busy={busy}
            detection={edits.crop ? null : detection}
            edited={edits.rotate !== 0 || edits.crop}
            cropOn={edits.crop}
            canCropToPage={Boolean(detection)}
            onRotate={() => applyEdits({ ...edits, rotate: (edits.rotate + 90) % 360 })}
            onCrop={() => applyEdits({ ...edits, crop: !edits.crop })}
            onRetake={retake}
            onContinue={continueToResult}
            pageNumber={pages.length + 1}
            previousPages={pages}
            onAddPage={pages.length + 1 < MAX_PAGES ? addPage : null}
          />
        ) : (
          <GalleryView
            busy={busy}
            onPick={pickImage}
            onCamera={() => setMode('camera')}
            onPaste={() => navigation.navigate('PasteText')}
          />
        )}

        <View style={styles.privacyNote}>
          <LockKeyhole size={14} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
          <Text style={styles.privacyNoteText}>{privacyMessage}</Text>
        </View>

        <Disclaimer compact />
      </ScrollView>
    </SafeAreaView>
  );
}

function ControlButton({ icon: Icon, label, onPress, disabled, active = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      style={({ pressed }) => [styles.controlButton, disabled && styles.controlDisabled, pressed && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
    >
      <View style={[styles.controlIcon, active && styles.controlIconActive]}>
        <Icon size={22} color={active ? CAMERA_BG : '#FFFFFF'} strokeWidth={1.9} />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

function FrameCorners() {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.frameGuide} pointerEvents="none">
      <View style={[styles.corner, styles.cornerTL]} />
      <View style={[styles.corner, styles.cornerTR]} />
      <View style={[styles.corner, styles.cornerBL]} />
      <View style={[styles.corner, styles.cornerBR]} />
    </View>
  );
}

function CameraAccessView({ permission, onRetry }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isPending = permission === 'requesting';
  return (
    <View style={styles.centerOverlay}>
      {isPending ? (
        <ActivityIndicator size="large" color="#FFFFFF" />
      ) : (
        <CameraIcon size={34} color="#FFFFFF" strokeWidth={1.5} />
      )}
      <Text style={styles.viewfinderTitle}>
        {isPending ? 'Waiting for camera access' : 'Turn on the camera'}
      </Text>
      <Text style={styles.viewfinderBody}>
        {isPending
          ? 'Allow camera access when your device asks.'
          : 'See a live preview and let the app outline the prescription for you.'}
      </Text>
      {!isPending ? (
        <Pressable
          style={({ pressed }) => [styles.lightButton, pressed && styles.pressed]}
          onPress={onRetry}
          accessibilityRole="button"
          accessibilityLabel="Enable camera"
        >
          <Text style={styles.lightButtonText}>Enable camera</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function GalleryView({ busy, onPick, onCamera, onPaste }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.modeContent}>
      <Pressable
        style={({ pressed, hovered }) => [
          styles.dropzone,
          hovered && styles.dropzoneHovered,
          pressed && styles.pressed,
        ]}
        onPress={onPick}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel="Choose a picture"
        accessibilityHint="Opens your photo library"
      >
        {busy ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <ImagePlus size={32} color={theme.colors.primary} strokeWidth={1.5} />
        )}
        <Text style={styles.dropzoneTitle}>Choose a picture</Text>
        <Text style={styles.dropzoneBody}>
          Pick a clear photo of the full prescription. The page is outlined automatically.
        </Text>
      </Pressable>
      <Button
        label="Use camera instead"
        icon={CameraIcon}
        variant="secondary"
        onPress={onCamera}
        disabled={busy}
        style={styles.fullButton}
      />
      <Button
        label="Paste text instead"
        icon={ClipboardPaste}
        variant="secondary"
        onPress={onPaste}
        disabled={busy}
        style={styles.fullButton}
        accessibilityLabel="Paste prescription text instead"
      />
    </View>
  );
}

function PreviewView({
  uri,
  fileName,
  busy,
  detection,
  edited,
  cropOn,
  canCropToPage,
  onRotate,
  onCrop,
  onRetake,
  onContinue,
  pageNumber = 1,
  previousPages = [],
  onAddPage,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const [sharpness, setSharpness] = useState({ uri: null, blurry: false });
  const blurry = sharpness.uri === uri && sharpness.blurry;

  // A quick focus check: blurry photos are the main cause of misread fields.
  useEffect(() => {
    let active = true;
    estimateSharpness(uri)
      .then((result) => {
        if (active) setSharpness({ uri, blurry: Boolean(result?.blurry) });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [uri]);

  const outline =
    detection && frame.width
      ? mapContain(detection.corners, detection.aspect, frame.width, frame.height)
      : null;

  return (
    <View style={styles.modeContent}>
      <View style={styles.previewHeading}>
        <Text style={styles.previewTitle} accessibilityRole="header">
          {pageNumber > 1 ? `Check page ${pageNumber}` : 'Check the image'}
        </Text>
        <Text style={styles.previewSubtitle}>
          {detection
            ? 'We outlined the prescription. Crop to it, or continue as is.'
            : 'Make sure the whole prescription is sharp and readable.'}
        </Text>
      </View>

      {blurry ? (
        <View style={styles.blurBanner} accessibilityRole="alert">
          <AlertTriangle size={18} color={theme.colors.accents.amber.fg} strokeWidth={2} />
          <Text style={styles.blurText}>{t('scan.blurry')}</Text>
          <Pressable onPress={onRetake} style={styles.blurAction} accessibilityRole="button" accessibilityLabel={t('scan.retake')}>
            <Text style={styles.blurActionText}>{t('scan.retake')}</Text>
          </Pressable>
        </View>
      ) : null}

      <View
        style={styles.previewFrame}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setFrame({ width, height });
        }}
      >
        <Image
          style={styles.previewImage}
          source={{ uri }}
          resizeMode="contain"
          accessible
          accessibilityLabel="Prescription preview"
        />
        {outline ? (
          <DocumentOutline corners={outline} width={frame.width} height={frame.height} color={TRACK_COLOR} />
        ) : null}
        {busy ? (
          <View style={styles.previewBusy}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : null}
      </View>

      <View style={styles.previewMeta}>
        <Text style={styles.fileName} numberOfLines={1}>
          {fileName || 'Prescription image'}
        </Text>
        {edited ? <Text style={styles.editedLabel}>Edited copy</Text> : null}
      </View>

      {previousPages.length ? (
        <View style={styles.pageStrip}>
          {previousPages.map((pageUri, index) => (
            <View key={pageUri + index} style={styles.pageThumb} accessible accessibilityLabel={`Page ${index + 1}, saved`}>
              <Image source={{ uri: pageUri }} style={styles.pageThumbImage} resizeMode="cover" />
              <Text style={styles.pageThumbLabel}>{index + 1}</Text>
            </View>
          ))}
          <View style={[styles.pageThumb, styles.pageThumbCurrent]}>
            <Image source={{ uri }} style={styles.pageThumbImage} resizeMode="cover" />
            <Text style={styles.pageThumbLabel}>{pageNumber}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.toolRow}>
        <Pressable
          style={({ pressed }) => [styles.toolChip, pressed && styles.pressed]}
          onPress={onRotate}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Rotate image 90 degrees"
        >
          <RotateCw size={16} color={theme.colors.text} strokeWidth={1.9} />
          <Text style={styles.toolChipText}>Rotate</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.toolChip, cropOn && styles.toolChipOn, pressed && styles.pressed]}
          onPress={onCrop}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={canCropToPage ? 'Toggle crop to the prescription' : 'Toggle crop edges'}
          accessibilityState={{ selected: cropOn }}
        >
          <Crop size={16} color={cropOn ? theme.colors.surface : theme.colors.text} strokeWidth={1.9} />
          <Text style={[styles.toolChipText, cropOn && styles.toolChipTextOn]}>
            {canCropToPage ? 'Crop to page' : 'Crop edges'}
          </Text>
        </Pressable>
        {onAddPage ? (
          <Pressable
            style={({ pressed }) => [styles.toolChip, pressed && styles.pressed]}
            onPress={onAddPage}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Add another page to this prescription"
          >
            <Plus size={16} color={theme.colors.text} strokeWidth={1.9} />
            <Text style={styles.toolChipText}>Add page</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          style={({ pressed }) => [styles.buttonSecondary, pressed && styles.pressed]}
          onPress={onRetake}
          accessibilityRole="button"
          accessibilityLabel="Retake photo"
        >
          <Text style={styles.buttonSecondaryText}>Retake</Text>
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.buttonPrimary, busy && styles.buttonDisabled, pressed && styles.pressed]}
          onPress={onContinue}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Continue to extraction"
        >
          <Text style={styles.buttonPrimaryText}>
            {pageNumber > 1 ? `Continue · ${pageNumber} pages` : 'Continue'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const CORNER = 34;
const CORNER_WIDTH = 4;

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    blurBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.xs,
      paddingLeft: spacing.sm,
      paddingRight: spacing.xxs,
      borderRadius: radius.control,
      backgroundColor: colors.accents.amber.bg,
    },
    blurText: { flex: 1, fontSize: typography.size.small, color: colors.accents.amber.fg, fontWeight: typography.weight.medium },
    blurAction: { minHeight: 36, paddingHorizontal: spacing.sm, justifyContent: 'center', borderRadius: radius.sm },
    blurActionText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.accents.amber.fg },
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      padding: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.md,
    },
    offlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.card,
      backgroundColor: colors.amberBg,
    },
    offlineText: {
      flex: 1,
      fontSize: typography.size.caption,
      color: colors.text,
    },
    modeContent: { gap: spacing.md },
    fullButton: { width: '100%', minHeight: 48 },
    pressed: { opacity: 0.8 },

    // Full-screen camera
    cameraScreen: { flex: 1, backgroundColor: CAMERA_BG },
    cameraSafe: { flex: 1 },
    cameraTopBar: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
    },
    topButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    topButtonSpacer: { width: 44, height: 44 },
    cameraTitleWrap: { alignItems: 'center', flexShrink: 1 },
    cameraSubtitle: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.7)', fontVariant: ['tabular-nums'] },
    autoToggle: {
      minWidth: 44,
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 18,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    autoToggleOn: { backgroundColor: '#FFFFFF' },
    autoToggleText: { fontSize: 13, fontWeight: typography.weight.semibold, color: '#FFFFFF' },
    autoToggleTextOn: { color: CAMERA_BG },
    cameraTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.semibold,
      color: '#FFFFFF',
    },
    viewfinderWrap: {
      flex: 1,
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      paddingHorizontal: spacing.sm,
    },
    viewfinder: {
      flex: 1,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: '#000000',
    },
    frameGuide: {
      ...FILL,
      marginTop: 64,
      marginBottom: spacing.xl,
      marginHorizontal: spacing.xl,
    },
    corner: {
      position: 'absolute',
      width: CORNER,
      height: CORNER,
      borderColor: 'rgba(255,255,255,0.92)',
    },
    cornerTL: { top: 0, left: 0, borderTopWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH, borderTopLeftRadius: 14 },
    cornerTR: { top: 0, right: 0, borderTopWidth: CORNER_WIDTH, borderRightWidth: CORNER_WIDTH, borderTopRightRadius: 14 },
    cornerBL: { bottom: 0, left: 0, borderBottomWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH, borderBottomLeftRadius: 14 },
    cornerBR: { bottom: 0, right: 0, borderBottomWidth: CORNER_WIDTH, borderRightWidth: CORNER_WIDTH, borderBottomRightRadius: 14 },
    centerOverlay: {
      ...FILL,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.xl,
    },
    viewfinderTitle: {
      marginTop: spacing.xs,
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      color: '#FFFFFF',
      textAlign: 'center',
    },
    viewfinderBody: {
      maxWidth: 280,
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: 'rgba(255,255,255,0.75)',
      textAlign: 'center',
    },
    lightButton: {
      marginTop: spacing.sm,
      minHeight: 46,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      backgroundColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    lightButtonText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      color: CAMERA_BG,
    },
    statusPill: {
      position: 'absolute',
      top: spacing.sm,
      alignSelf: 'center',
      maxWidth: '90%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 7,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusText: {
      flexShrink: 1,
      color: '#FFFFFF',
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
    },
    flash: { ...FILL, backgroundColor: '#FFFFFF' },
    controls: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      paddingTop: spacing.md,
      paddingHorizontal: spacing.lg,
      gap: spacing.sm,
    },
    pastePill: {
      alignSelf: 'center',
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.14)',
    },
    pastePillText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: '#FFFFFF' },
    controlRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    controlButton: { width: 72, alignItems: 'center', gap: 6 },
    controlDisabled: { opacity: 0.45 },
    controlIcon: {
      width: 50,
      height: 50,
      borderRadius: 25,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    controlIconActive: { backgroundColor: '#FFFFFF' },
    controlLabel: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.medium,
      color: 'rgba(255,255,255,0.85)',
    },
    controlSpacer: { width: 72 },
    captureButton: {
      width: 78,
      height: 78,
      borderRadius: 39,
      borderWidth: 4,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
    },
    captureDisabled: { opacity: 0.5 },
    capturePressed: { transform: [{ scale: 0.94 }] },
    captureInner: {
      width: 62,
      height: 62,
      borderRadius: 31,
      backgroundColor: '#FFFFFF',
    },
    captureInnerFound: { backgroundColor: '#E6FBF2' },
    captureRing: { position: 'absolute', left: -8, top: -8 },
    pageStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    pageThumb: {
      width: 48,
      height: 60,
      borderRadius: radius.sm,
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
      borderWidth: 2,
      borderColor: 'transparent',
    },
    pageThumbCurrent: { borderColor: colors.primary },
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
    cameraPrivacy: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    cameraPrivacyText: {
      fontSize: typography.size.caption,
      color: 'rgba(255,255,255,0.6)',
    },

    // Gallery
    dropzone: {
      minHeight: 240,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      padding: spacing.lg,
      borderRadius: radius.sheet,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    dropzoneHovered: { backgroundColor: colors.surfaceMuted },
    dropzoneTitle: {
      marginTop: spacing.xs,
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    dropzoneBody: {
      maxWidth: 300,
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
      textAlign: 'center',
    },

    // Preview
    previewHeading: { gap: spacing.xxs },
    previewTitle: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    previewSubtitle: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
    },
    previewFrame: {
      width: '100%',
      height: 380,
      borderRadius: radius.sheet,
      overflow: 'hidden',
      backgroundColor: CAMERA_BG,
    },
    previewImage: { width: '100%', height: '100%' },
    previewBusy: {
      ...FILL,
      backgroundColor: 'rgba(0,0,0,0.4)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    previewMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: -spacing.xs,
    },
    fileName: {
      flexShrink: 1,
      fontSize: typography.size.caption,
      color: colors.muted,
      ...typography.numeric,
    },
    editedLabel: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.primary,
    },
    toolRow: { flexDirection: 'row', gap: spacing.xs },
    toolChip: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      borderRadius: radius.full,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    toolChipOn: { backgroundColor: colors.text, borderColor: colors.text },
    toolChipText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    toolChipTextOn: { color: colors.background },
    buttonRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
    buttonPrimary: {
      flex: 2,
      minHeight: 50,
      borderRadius: radius.control,
      backgroundColor: colors.primaryAction,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonDisabled: { opacity: 0.5 },
    buttonPrimaryText: {
      color: colors.onPrimary,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
    },
    buttonSecondary: {
      flex: 1,
      minHeight: 50,
      borderRadius: radius.control,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
    },
    buttonSecondaryText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
    },

    privacyNote: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    privacyNoteText: {
      flexShrink: 1,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
  });

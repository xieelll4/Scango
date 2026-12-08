import React, { useEffect, useMemo } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { FONT_ASSETS } from './src/theme/fonts';
import { Platform, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { AppThemeProvider, useAppTheme, useThemeVariables } from './src/theme/colors';
import FloatingNav from './src/components/FloatingNav';
import ErrorBoundary from './src/components/ErrorBoundary';
import LockGate from './src/components/LockGate';
import LoadingScreen from './src/components/LoadingScreen';
import OpeningScreen from './src/components/OpeningScreen';
import { sessionService } from './src/services/sessionService';
import { loadFormulary } from './src/data/drugRegistry';
import { I18nProvider } from './src/i18n';
import { useReducedMotion } from './src/hooks/useReducedMotion';

import HomeScreen from './src/screens/HomeScreen';
import UploadScreen from './src/screens/UploadScreen';
import ResultScreen from './src/screens/ResultScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import DrugDatabaseScreen from './src/screens/DrugDatabaseScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import NotFoundScreen from './src/screens/NotFoundScreen';
import PatientsScreen from './src/screens/PatientsScreen';
import PatientDetailScreen from './src/screens/PatientDetailScreen';
import InsightsScreen from './src/screens/InsightsScreen';
import ServicesScreen from './src/screens/ServicesScreen';
import FlowScreen from './src/screens/FlowScreen';
import SecurityScreen from './src/screens/SecurityScreen';
import HelpCenterScreen from './src/screens/HelpCenterScreen';
import HelpArticleScreen from './src/screens/HelpArticleScreen';
import FeedbackScreen from './src/screens/FeedbackScreen';
import PasteTextScreen from './src/screens/PasteTextScreen';
import OcrHost from './src/components/OcrHost';
import DispenseCheckScreen from './src/screens/DispenseCheckScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

SplashScreen.setOptions({ fade: true, duration: 400 });
SplashScreen.preventAutoHideAsync();

const linking = {
  prefixes: [],
  config: {
    screens: {
      Tabs: {
        path: '/',
        screens: {
          Home: '',
          Flow: 'flow',
          Scan: 'scan',
          History: 'history',
          Services: 'services',
        },
      },
      Result: { path: 'result' },
      PasteText: 'paste',
      Notifications: 'notifications',
      Drugs: 'drugs',
      Patients: 'patients',
      Security: 'security',
      HelpCenter: 'help',
      HelpArticle: 'help/article',
      Feedback: 'feedback',
      Insights: 'insights',
      Profile: 'profile',
      DispenseCheck: 'box-check',
      PatientDetail: 'patient',
      NotFound: '*',
    },
  },
};

function TabNavigator() {
  const theme = useAppTheme();

  return (
    <Tab.Navigator
      backBehavior="history"
      tabBar={(props) => <FloatingNav {...props} />}
      screenOptions={{
        headerShown: false,
        // A short cross-fade between tabs.
        animation: 'fade',
        sceneContainerStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Flow" component={FlowScreen} />
      <Tab.Screen name="Scan" component={UploadScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="Services" component={ServicesScreen} />
    </Tab.Navigator>
  );
}

function AppContent() {
  const theme = useAppTheme();
  const [sessionReady, setSessionReady] = React.useState(false);
  const [sessionError, setSessionError] = React.useState(null);
  const [openingComplete, setOpeningComplete] = React.useState(false);
  const reducedMotion = useReducedMotion();
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const fontsResolved = fontsLoaded || Boolean(fontError);
  useThemeVariables();

  const startupResolved =
    fontsResolved &&
    (theme.ready || theme.loadError !== null) &&
    (sessionReady || sessionError !== null);

  const completeOpening = React.useCallback(() => setOpeningComplete(true), []);

  const initializeSession = React.useCallback(async () => {
    setSessionReady(false);
    setSessionError(null);
    try {
      await Promise.all([sessionService.loadUser(), loadFormulary()]);
      setSessionReady(true);
    } catch (error) {
      setSessionError(error);
      setSessionReady(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([sessionService.loadUser(), loadFormulary()])
      .then(() => {
        if (active) setSessionReady(true);
      })
      .catch((error) => {
        if (!active) return;
        setSessionError(error);
        setSessionReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (startupResolved) SplashScreen.hide();
  }, [startupResolved]);

  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: theme.isDark,
      colors: {
        ...DefaultTheme.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
        notification: theme.colors.notification,
      },
    }),
    [theme]
  );

  if (theme.loadError) {
    return (
      <LoadingScreen
        error="Your appearance settings could not be loaded."
        onRetry={() => void theme.reload()}
      />
    );
  }
  if (sessionError) {
    return (
      <LoadingScreen
        error="Your local profile could not be loaded."
        onRetry={() => void initializeSession()}
      />
    );
  }
  if (!fontsResolved) return null;
  if (!theme.ready || !sessionReady) {
    return <LoadingScreen />;
  }
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style={theme.isDark ? 'light' : 'dark'} />
        <ErrorBoundary>
          <LockGate promptReady={openingComplete}>
          <NavigationContainer
            theme={navigationTheme}
            linking={linking}
          >
            <Stack.Navigator
              screenOptions={{
                headerShown: false,
                // Screens slide in from the right on both platforms; swipe back on iOS.
                animation: Platform.OS === 'android' ? 'ios_from_right' : 'default',
                gestureEnabled: true,
                contentStyle: { backgroundColor: theme.colors.background },
              }}
            >
              <Stack.Screen name="Tabs" component={TabNavigator} />
              <Stack.Screen name="Result" component={ResultScreen} />
              <Stack.Screen name="PasteText" component={PasteTextScreen} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} />
              <Stack.Screen name="Drugs" component={DrugDatabaseScreen} />
              <Stack.Screen name="Patients" component={PatientsScreen} />
              <Stack.Screen name="Security" component={SecurityScreen} />
              <Stack.Screen name="HelpCenter" component={HelpCenterScreen} />
              <Stack.Screen name="HelpArticle" component={HelpArticleScreen} />
              <Stack.Screen name="Feedback" component={FeedbackScreen} />
              <Stack.Screen name="Insights" component={InsightsScreen} />
              <Stack.Screen name="Profile" component={ProfileScreen} />
              <Stack.Screen name="DispenseCheck" component={DispenseCheckScreen} />
              <Stack.Screen name="PatientDetail" component={PatientDetailScreen} />
              <Stack.Screen name="NotFound" component={NotFoundScreen} />
            </Stack.Navigator>
          </NavigationContainer>
          </LockGate>
        </ErrorBoundary>
      </SafeAreaProvider>
      {/* Hidden; reads prescription photos on the phone once a scan asks for it. */}
      <OcrHost />
      {/* The opening animation plays over the app while it loads, then fades away. */}
      {!openingComplete ? <OpeningScreen reducedMotion={reducedMotion} onComplete={completeOpening} /> : null}
    </GestureHandlerRootView>
  );
}

export default function App() {
  return (
    <AppThemeProvider>
      <I18nProvider>
        <AppContent />
      </I18nProvider>
    </AppThemeProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

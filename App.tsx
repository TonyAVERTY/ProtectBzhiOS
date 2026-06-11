import React, { useEffect } from 'react';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AppLockProvider, useAppLock } from './context/AppLockContext';
import { AccessibilityProvider } from './context/AccessibilityContext';
import { ToastProvider } from './context/ToastContext';
import { FONT_ASSETS } from './services/fonts';
import LoginScreen from './screens/LoginScreen';
import LoadingScreen from './screens/LoadingScreen';
import OverviewScreen from './screens/OverviewScreen';
import SitesScreen from './screens/SitesScreen';
import ReportsScreen from './screens/ReportsScreen';
import TeamScreen from './screens/TeamScreen';
import AccountScreen from './screens/AccountScreen';
import LockScreen from './screens/LockScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import TabBar from './components/TabBar';
import OfflineBanner from './components/OfflineBanner';
import ShakeReport from './components/ShakeReport';
import { addNotificationListeners, registerForPushNotifications } from './services/notifications';
import { useOnboarding } from './hooks/useOnboarding';
import * as Sentry from '@sentry/react-native';
import { SENTRY_DSN } from './config';

// Crash reporting (guardé : inactif si DSN vide ou module natif absent).
try {
  if (SENTRY_DSN) {
    Sentry.init({ dsn: SENTRY_DSN, tracesSampleRate: 0.2 });
  }
} catch {}

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Référence de navigation globale (pour naviguer depuis le tap sur une notif).
export const navigationRef = createNavigationContainerRef();

function MainTabs() {
  const { user } = useAuth();
  // L'offre Business (enterprise) débloque les onglets Rapports et Équipe.
  const isEnterprise = (user?.plan || 'free') === 'enterprise';

  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tab.Screen name="Overview" component={OverviewScreen} />
      <Tab.Screen name="Sites" component={SitesScreen} />
      {isEnterprise && <Tab.Screen name="Reports" component={ReportsScreen} />}
      {isEnterprise && <Tab.Screen name="Team" component={TeamScreen} />}
      <Tab.Screen name="Account" component={AccountScreen} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const { onboarded, complete } = useOnboarding();

  // Demande de permission notifications SYSTÉMATIQUE à l'ouverture de l'app
  // (avant même la connexion). iOS n'affiche la popup qu'une fois : si déjà
  // accordée/refusée, l'appel est silencieux. Le token push est (ré)enregistré
  // côté serveur après connexion par AuthContext.
  useEffect(() => {
    registerForPushNotifications({ promptIfNeeded: true });
  }, []);

  useEffect(() => {
    const cleanup = addNotificationListeners((data) => {
      // Tap sur une notif liée à un site → ouvrir l'onglet Sites ET le détail du site.
      if (data?.site_id && navigationRef.isReady()) {
        (navigationRef.navigate as any)('Main', {
          screen: 'Sites',
          params: { openSiteId: Number(data.site_id) },
        });
      }
    });
    return cleanup;
  }, []);

  // Attendre que la session ET la préférence d'onboarding soient chargées.
  if (isLoading || (user && onboarded === null)) {
    return <LoadingScreen />;
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        // Pas d'animation par défaut - les écrans gèrent leurs propres animations
        animation: 'none',
      }}
    >
      {user ? (
        onboarded ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={complete} />}
          </Stack.Screen>
        )
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}

/** Enrobe la navigation et superpose le voile de verrouillage si nécessaire. */
function AppShell() {
  const { scheme, colors } = useTheme();
  const { user } = useAuth();
  const { enabled, locked, ready } = useAppLock();

  const navTheme = {
    ...(scheme === 'light' ? DefaultTheme : DarkTheme),
    colors: {
      ...(scheme === 'light' ? DefaultTheme : DarkTheme).colors,
      background: colors.bg,
      card: colors.card,
      text: colors.text,
      primary: colors.primary,
      border: colors.border,
    },
  };

  // Le verrou n'est affiché que si l'utilisateur est authentifié et le verrou est activé
  const showLock = ready && enabled && locked && user !== null;

  return (
    <NavigationContainer theme={navTheme} ref={navigationRef}>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <RootNavigator />
      <OfflineBanner />
      <ShakeReport />
      {showLock && <LockScreen />}
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts(FONT_ASSETS);

  if (!fontsLoaded) {
    return <LoadingScreen />;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AccessibilityProvider>
          <ToastProvider>
            <AuthProvider>
              <AppLockProvider>
                <AppShell />
              </AppLockProvider>
            </AuthProvider>
          </ToastProvider>
        </AccessibilityProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from './AuthContext';

// Chargement PARESSEUX et protégé : expo-local-authentication fait un
// requireNativeModule dès l'import, ce qui crashe l'app au démarrage si le
// module natif est absent (dev client périmé, Expo Go). On dégrade proprement.
type LAModule = typeof import('expo-local-authentication');
let _la: LAModule | null | undefined;
function getLA(): LAModule | null {
  if (_la !== undefined) return _la;
  try {
    _la = require('expo-local-authentication') as LAModule;
  } catch {
    _la = null;
  }
  return _la;
}

type AppLockContextValue = {
  /** Le verrouillage est-il activé par l'utilisateur ? */
  enabled: boolean;
  /** L'app est-elle actuellement verrouillée (à déverrouiller) ? */
  locked: boolean;
  /** Préférence chargée depuis le stockage ? */
  ready: boolean;
  /** Active/désactive le verrouillage (exige une authentification). Renvoie true si effectué. */
  setEnabled: (enable: boolean) => Promise<boolean>;
  /** Demande Face ID / code pour déverrouiller. Renvoie true si réussi. */
  unlock: () => Promise<boolean>;
};

const ENABLED_KEY = 'sbz.lock.enabled';

const AppLockContext = createContext<AppLockContextValue>({
  enabled: false,
  locked: false,
  ready: false,
  setEnabled: async () => false,
  unlock: async () => false,
});

export function AppLockProvider({ children }: { children: React.ReactNode }) {
  const { user, getAuthMethod } = useAuth();
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const enabledRef = useRef(false);
  // Vrai pendant qu'une invite Face ID / code est affichée (pour ne pas
  // verrouiller à cause du passage en arrière-plan que l'invite provoque).
  const authInProgress = useRef(false);

  // Charger la préférence et verrouiller UNIQUEMENT à la restauration de
  // session (démarrage à froid). Jamais après une connexion manuelle :
  // l'utilisateur vient de prouver son identité avec son mot de passe —
  // exiger Face ID dans la foulée donnait l'impression d'une app
  // « verrouillée sans compte connecté ».
  useEffect(() => {
    (async () => {
      try {
        const v = await SecureStore.getItemAsync(ENABLED_KEY);
        const on = v === '1';
        enabledRef.current = on;
        setEnabledState(on);
        setLocked(on && user !== null && getAuthMethod() === 'restore');
      } catch {
        // par défaut désactivé
      } finally {
        setReady(true);
      }
    })();
    // user?.id (et non l'objet user) : évite de re-verrouiller quand refresh()
    // recrée un objet identique après la connexion.
  }, [user?.id, getAuthMethod]);

  // Reverrouiller dès que l'app passe en arrière-plan (seulement si utilisateur connecté).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Ignorer le passage en arrière-plan causé par notre propre invite Face ID.
      if (authInProgress.current) return;
      // Ne verrouiller que si utilisateur authentifié et verrou activé
      if ((state === 'background' || state === 'inactive') && enabledRef.current && user !== null) {
        setLocked(true);
      }
    });
    return () => sub.remove();
  }, [user]);

  const unlock = useCallback(async () => {
    const LocalAuthentication = getLA();
    if (!LocalAuthentication) {
      // Module biométrique indisponible (dev client périmé) → on ne bloque pas
      // l'utilisateur derrière un voile impossible à lever.
      setLocked(false);
      return true;
    }
    authInProgress.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirmez votre identité pour accéder à vos sites surveillés',
        // Repli sur le code de l'appareil si Face ID échoue ou est indisponible.
        fallbackLabel: 'Utiliser le code',
        disableDeviceFallback: false,
        cancelLabel: 'Annuler',
      });
      if (res.success) {
        setLocked(false);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      // Réarmer après un court délai (laisse passer l'event AppState 'active').
      setTimeout(() => {
        authInProgress.current = false;
      }, 500);
    }
  }, []);

  const setEnabled = useCallback(async (enable: boolean) => {
    const LocalAuthentication = getLA();
    if (!LocalAuthentication) return false; // pas de biométrie → impossible d'activer
    authInProgress.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: enable
          ? 'Confirmez pour protéger vos données par Face ID à chaque ouverture'
          : 'Confirmez pour ne plus exiger Face ID à l\'ouverture de l\'app',
        fallbackLabel: 'Utiliser le code',
        disableDeviceFallback: false,
        cancelLabel: 'Annuler',
      });
      if (!res.success) return false;

      await SecureStore.setItemAsync(ENABLED_KEY, enable ? '1' : '0');
      enabledRef.current = enable;
      setEnabledState(enable);
      if (!enable) setLocked(false);
      return true;
    } catch {
      return false;
    } finally {
      setTimeout(() => {
        authInProgress.current = false;
      }, 500);
    }
  }, []);

  return (
    <AppLockContext.Provider value={{ enabled, locked, ready, setEnabled, unlock }}>
      {children}
    </AppLockContext.Provider>
  );
}

export function useAppLock(): AppLockContextValue {
  return useContext(AppLockContext);
}

/** Indique si l'appareil dispose de Face ID / Touch ID / code configuré. */
export async function getBiometricSupport(): Promise<{
  hasHardware: boolean;
  isEnrolled: boolean;
  faceId: boolean;
}> {
  const LocalAuthentication = getLA();
  if (!LocalAuthentication) return { hasHardware: false, isEnrolled: false, faceId: false };
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const faceId = types.includes(
      LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION
    );
    return { hasHardware, isEnrolled, faceId };
  } catch {
    return { hasHardware: false, isEnrolled: false, faceId: false };
  }
}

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
import * as LocalAuthentication from 'expo-local-authentication';
import { useAuth } from './AuthContext';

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
  const { user } = useAuth();
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [ready, setReady] = useState(false);
  const enabledRef = useRef(false);
  // Vrai pendant qu'une invite Face ID / code est affichée (pour ne pas
  // verrouiller à cause du passage en arrière-plan que l'invite provoque).
  const authInProgress = useRef(false);

  // Charger la préférence et verrouiller au démarrage si activé ET utilisateur authentifié.
  useEffect(() => {
    (async () => {
      try {
        const v = await SecureStore.getItemAsync(ENABLED_KEY);
        const on = v === '1';
        enabledRef.current = on;
        setEnabledState(on);
        // Ne verrouiller que si l'utilisateur est authentifié
        setLocked(on && user !== null);
      } catch {
        // par défaut désactivé
      } finally {
        setReady(true);
      }
    })();
  }, [user]);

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
    authInProgress.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Déverrouiller SecureBzh',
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
    authInProgress.current = true;
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: enable
          ? 'Confirmer pour activer le verrouillage'
          : 'Confirmer pour désactiver le verrouillage',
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

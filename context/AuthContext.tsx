import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import * as api from '../services/api';
import type { User } from '../services/api';
import { registerForPushNotifications } from '../services/notifications';
import { useToast } from './ToastContext';

/** Origine de l'authentification courante :
 *  - 'restore' : session restaurée au démarrage (l'utilisateur n'a rien prouvé) → verrouillage légitime.
 *  - 'signin'  : connexion manuelle (mot de passe / Apple / Google à l'instant) → pas de verrouillage.
 */
type AuthMethod = 'restore' | 'signin' | null;

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  signIn: (user: User) => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Comment l'utilisateur courant a été authentifié (lu par AppLock). */
  getAuthMethod: () => AuthMethod;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  signIn: () => {},
  signOut: async () => {},
  refresh: async () => {},
  getAuthMethod: () => null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const authMethod = useRef<AuthMethod>(null);
  const { showToast } = useToast();
  // Évite d'afficher plusieurs fois le message de session expirée si
  // plusieurs requêtes échouent en même temps avec un 401.
  const expiryHandled = useRef(false);

  // Si une requête authentifiée échoue avec 401 (session invalide/expirée),
  // l'API a déjà nettoyé la session locale : on déconnecte l'utilisateur côté
  // app et on l'informe clairement, plutôt que de le laisser sur un écran qui
  // accumule des erreurs silencieuses.
  useEffect(() => {
    api.setUnauthorizedHandler(() => {
      if (expiryHandled.current) return;
      expiryHandled.current = true;
      setUser(null);
      showToast('Votre session a expiré. Veuillez vous reconnecter.', 'info');
    });
    return () => api.setUnauthorizedHandler(null);
  }, [showToast]);

  const refresh = useCallback(async () => {
    try {
      if (!(await api.hasSession())) {
        setUser(null);
        return;
      }
      const { user } = await api.me();
      setUser(user);
    } catch {
      // Session invalide ou expirée → on repasse à l'écran de connexion.
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      // Démarrage : restauration de session (pas une connexion manuelle).
      authMethod.current = 'restore';
      await refresh();
      setIsLoading(false);
    })();
  }, [refresh]);

  // Enregistrer le token push dès qu'un utilisateur est authentifié (login OU
  // session restaurée). Centralisé ici pour garantir une session valide au
  // moment de l'appel — évite la course du fire-and-forget post-login.
  // `promptIfNeeded: true` → la permission est demandée SYSTÉMATIQUEMENT si elle
  // ne l'a pas encore été (iOS n'affiche la popup qu'une seule fois : les refus
  // précédents ne re-déclenchent rien, c'est un no-op silencieux).
  useEffect(() => {
    if (user) {
      registerForPushNotifications({ promptIfNeeded: true });
    }
  }, [user?.id]);

  const signIn = useCallback(
    (u: User) => {
      // Connexion MANUELLE : l'utilisateur vient de prouver son identité →
      // AppLock ne doit PAS verrouiller dans la foulée.
      authMethod.current = 'signin';
      // Nouvelle session valide : une future expiration doit pouvoir
      // re-déclencher le message « session expirée ».
      expiryHandled.current = false;
      // Bascule immédiate si l'objet user du login est complet (réactivité).
      if (u) setUser(u);
      // Puis réconciliation avec la session serveur via /me — comportement
      // identique à un relancement d'app (fiable). Corrige le cas où l'app
      // ne redirigeait pas vers le dashboard alors que la session était valide.
      refresh();
    },
    [refresh]
  );

  const signOut = useCallback(async () => {
    authMethod.current = null;
    expiryHandled.current = false;
    await api.logout();
    setUser(null);
  }, []);

  const getAuthMethod = useCallback(() => authMethod.current, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, signIn, signOut, refresh, getAuthMethod }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

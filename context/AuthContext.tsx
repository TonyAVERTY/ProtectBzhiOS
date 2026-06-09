import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import * as api from '../services/api';
import type { User } from '../services/api';
import { registerForPushNotifications } from '../services/notifications';

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  signIn: (user: User) => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  signIn: () => {},
  signOut: async () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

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
      await refresh();
      setIsLoading(false);
    })();
  }, [refresh]);

  // Enregistrer le token push dès qu'un utilisateur est authentifié (login OU
  // session restaurée). Centralisé ici pour garantir une session valide au
  // moment de l'appel — évite la course du fire-and-forget post-login.
  useEffect(() => {
    if (user) {
      registerForPushNotifications();
    }
  }, [user?.id]);

  const signIn = useCallback((u: User) => {
    setUser(u);
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, signIn, signOut, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { FontScheme } from '../services/fonts';

type AccessibilityContextValue = {
  dyslexiaMode: boolean;
  fontScheme: FontScheme;
  setDyslexiaMode: (value: boolean) => void;
};

const STORE_KEY = 'sbz.dyslexia';

const AccessibilityContext = createContext<AccessibilityContextValue>({
  dyslexiaMode: false,
  fontScheme: 'default',
  setDyslexiaMode: () => {},
});

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [dyslexiaMode, setDyslexiaModeState] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(STORE_KEY);
        if (saved === '1') setDyslexiaModeState(true);
      } catch {}
    })();
  }, []);

  const setDyslexiaMode = (value: boolean) => {
    setDyslexiaModeState(value);
    SecureStore.setItemAsync(STORE_KEY, value ? '1' : '0').catch(() => {});
  };

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      dyslexiaMode,
      fontScheme: dyslexiaMode ? 'dyslexic' : 'default',
      setDyslexiaMode,
    }),
    [dyslexiaMode]
  );

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
}

export function useAccessibility(): AccessibilityContextValue {
  return useContext(AccessibilityContext);
}

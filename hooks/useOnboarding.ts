import { useCallback, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

const KEY = 'sbz.onboarded';

/**
 * Suit si l'utilisateur a déjà vu l'onboarding (priming des permissions).
 * `onboarded === null` tant que la préférence n'est pas chargée.
 */
export function useOnboarding() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null);

  useEffect(() => {
    SecureStore.getItemAsync(KEY)
      .then((v) => setOnboarded(v === '1'))
      .catch(() => setOnboarded(true)); // en cas d'erreur, ne pas bloquer l'app
  }, []);

  const complete = useCallback(() => {
    setOnboarded(true);
    SecureStore.setItemAsync(KEY, '1').catch(() => {});
  }, []);

  return { onboarded, complete };
}

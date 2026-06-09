import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Rafraîchit automatiquement un écran :
 *  - recharge immédiatement quand l'onglet devient actif (focus) ;
 *  - puis recharge à intervalle régulier tant qu'il reste affiché ;
 *  - arrête le minuteur dès qu'on quitte l'onglet (économie de batterie).
 *
 * `load` doit être stable (useCallback) côté écran.
 */
export function useAutoRefresh(load: () => void, intervalMs = 30000) {
  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(load, intervalMs);
      return () => clearInterval(id);
    }, [load, intervalMs])
  );
}

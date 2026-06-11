import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import Text from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { useTheme } from '../context/ThemeContext';

/**
 * Bandeau « Pas de connexion » affiché en haut quand l'appareil est hors ligne.
 * Guardé : si NetInfo natif n'est pas dans le build, ne fait rien.
 */
export default function OfflineBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let unsub = () => {};
    try {
      unsub = NetInfo.addEventListener((state) => {
        setOffline(state.isConnected === false);
      });
    } catch {
      // module natif absent : on ignore
    }
    return () => {
      try {
        unsub();
      } catch {}
    };
  }, []);

  if (!offline) return null;

  return (
    <View style={[styles.banner, { paddingTop: insets.top + 6, backgroundColor: colors.offline }]}>
      <Text style={styles.text}>Pas de connexion internet</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingBottom: 8,
    alignItems: 'center',
    zIndex: 3000,
  },
  text: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});

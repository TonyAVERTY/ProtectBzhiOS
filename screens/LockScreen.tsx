import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AnimatedCubeScreen from '../components/AnimatedCubeScreen';
import { useAppLock } from '../context/AppLockContext';
import { useTheme } from '../context/ThemeContext';

/**
 * Voile de sécurité plein écran affiché tant que l'app est verrouillée.
 * Déclenche automatiquement Face ID / code à l'affichage.
 */
export default function LockScreen() {
  const { unlock } = useAppLock();
  const { colors } = useTheme();

  useEffect(() => {
    // Demander l'authentification dès que l'écran apparaît.
    unlock();
  }, [unlock]);

  return (
    <AnimatedCubeScreen style={{ flex: 1 }}>
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Text style={styles.logo}>
        <Text style={{ color: colors.text }}>Secure</Text>
        <Text style={{ color: colors.primary }}>Bzh</Text>
      </Text>
      <View style={[styles.lockCircle, { borderColor: colors.border }]}>
        <Text style={styles.lockIcon}>🔒</Text>
      </View>
      <Text style={[styles.title, { color: colors.text }]}>Application verrouillée</Text>
      <Text style={[styles.subtitle, { color: colors.textFaint }]}>
        Déverrouillez avec Face ID ou le code de votre iPhone.
      </Text>
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: colors.primary }]}
        onPress={() => unlock()}
        activeOpacity={0.85}
      >
        <Text style={styles.btnText}>Déverrouiller avec Face ID</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.btnSecondary} onPress={() => unlock()} activeOpacity={0.7}>
        <Text style={[styles.btnSecondaryText, { color: colors.primary }]}>Utiliser le code</Text>
      </TouchableOpacity>
    </View>
    </AnimatedCubeScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    zIndex: 1000,
  },
  logo: { fontSize: 30, fontWeight: '800', marginBottom: 40 },
  lockCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  lockIcon: { fontSize: 40 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: 14, textAlign: 'center', marginBottom: 32, lineHeight: 20 },
  btn: { paddingVertical: 14, paddingHorizontal: 40, borderRadius: 12 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  btnSecondary: { paddingVertical: 14, paddingHorizontal: 24, marginTop: 6 },
  btnSecondaryText: { fontWeight: '600', fontSize: 15 },
});

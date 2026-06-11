import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import Text from '../components/Text';
import { Ionicons } from '@expo/vector-icons';
import { useAppLock } from '../context/AppLockContext';
import { useTheme } from '../context/ThemeContext';

/**
 * Voile de sécurité PLEIN ÉCRAN affiché tant que l'app est verrouillée.
 *
 * ⚠️ Doit passer AU-DESSUS de tout (navigation + TabBar). Il est donc rendu en
 * position absolue couvrant tout l'écran, avec un zIndex/elevation très élevé.
 * Pas d'animation « cube » ici : ça décalerait le positionnement et empêcherait
 * le voile de recouvrir l'écran. On garde juste un fondu d'apparition discret.
 *
 * Déclenche automatiquement Face ID / code dès l'affichage.
 */
export default function LockScreen() {
  const { unlock } = useAppLock();
  const { colors } = useTheme();
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Fondu d'apparition rapide pour masquer instantanément le contenu sensible.
    Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    // Demander l'authentification dès que l'écran apparaît.
    unlock();
  }, [unlock, fade]);

  return (
    <Animated.View style={[styles.container, { backgroundColor: colors.bg, opacity: fade }]}>
      <Text style={styles.logo}>
        <Text style={{ color: colors.text }}>Secure</Text>
        <Text style={{ color: colors.primary }}>Bzh</Text>
      </Text>
      <View style={[styles.lockCircle, { borderColor: colors.border }]}>
        <Ionicons name="lock-closed" size={38} color={colors.primary} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>Application verrouillée</Text>
      <Text style={[styles.subtitle, { color: colors.textFaint }]}>
        Confirmez votre identité avec Face ID ou le code de votre iPhone.
      </Text>
      {/* Un SEUL bouton : iOS choisit lui-même Face ID puis propose le code en repli. */}
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: colors.primary }]}
        onPress={() => unlock()}
        activeOpacity={0.85}
        accessibilityRole="button"
        accessibilityLabel="Déverrouiller l'application"
      >
        <Text style={styles.btnText}>Déverrouiller</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    // Overlay plein écran qui passe au-dessus de TOUT (navigation + TabBar).
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    zIndex: 9999,
    elevation: 9999, // Android : passe aussi au-dessus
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
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  subtitle: { fontSize: 14, textAlign: 'center', marginBottom: 32, lineHeight: 20 },
  btn: { paddingVertical: 14, paddingHorizontal: 40, borderRadius: 12 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
});

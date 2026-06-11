import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import Text from '../components/Text';
import PageTransition from '../components/PageTransition';
import { useTheme } from '../context/ThemeContext';

/**
 * Écran de chargement de marque (logo + spinner), thémé clair/sombre.
 * Remplace l'écran noir pendant les phases de chargement.
 */
export default function LoadingScreen() {
  const { colors } = useTheme();
  return (
    <PageTransition style={{ flex: 1 }}>
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <Text style={styles.logo}>
        <Text style={{ color: colors.text }}>Secure</Text>
        <Text style={{ color: colors.primary }}>Bzh</Text>
      </Text>
      <ActivityIndicator size="large" color={colors.primary} style={styles.spinner} />
    </View>
    </PageTransition>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  logo: { fontSize: 30, fontWeight: '800' },
  spinner: { marginTop: 24 },
});

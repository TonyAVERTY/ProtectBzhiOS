import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Text from './Text';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

/**
 * État d'erreur réutilisable (au lieu d'une page vide silencieuse) :
 * message clair + bouton « Réessayer ».
 */
export default function ErrorState({
  onRetry,
  message,
}: {
  onRetry: () => void;
  message?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <Ionicons name="cloud-offline-outline" size={52} color={colors.textFaint} />
      <Text style={[styles.title, { color: colors.text }]}>Chargement impossible</Text>
      <Text style={[styles.text, { color: colors.textFaint }]}>
        {message || 'Vérifiez votre connexion internet, puis réessayez.'}
      </Text>
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: colors.primary }]}
        onPress={onRetry}
        activeOpacity={0.85}
      >
        <Text style={styles.btnText}>Réessayer</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  title: { fontSize: 18, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  text: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  btn: { paddingVertical: 13, paddingHorizontal: 36, borderRadius: 12 },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});

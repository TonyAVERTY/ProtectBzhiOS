import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useT } from '../context/LanguageContext';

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
  const t = useT();
  return (
    <View style={styles.container}>
      <Ionicons name="cloud-offline-outline" size={52} color={colors.textFaint} />
      <Text style={[styles.title, { color: colors.text }]}>{t('common.loadingError')}</Text>
      <Text style={[styles.text, { color: colors.textFaint }]}>
        {message || t('common.checkConnection')}
      </Text>
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: colors.primary }]}
        onPress={onRetry}
        activeOpacity={0.85}
      >
        <Text style={styles.btnText}>{t('common.retry')}</Text>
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

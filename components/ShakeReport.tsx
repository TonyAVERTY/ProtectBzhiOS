import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import Text from './Text';
import TextInput from './TextInput';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet from './BottomSheet';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { hapticSelection } from '../services/haptics';
import * as api from '../services/api';
import { ThemeColors } from '../config';

/**
 * « Secouer pour signaler » : l'utilisateur secoue son iPhone n'importe où dans
 * l'app → une modale s'ouvre pour décrire le problème → le signalement est
 * envoyé au serveur (/report-problem.php), qui le transmet par email
 * depuis alerte@securebzh.fr vers l'adresse support. Rien ne s'ouvre côté
 * utilisateur : l'envoi est automatique.
 *
 * ⚠️ La détection repose sur expo-sensors (module NATIF) : chargé paresseusement
 * et guardé par try/catch → si le build installé ne le contient pas encore,
 * la fonctionnalité est simplement inactive, sans crash (même approche que le widget).
 */

const SUPPORT_EMAIL = 'contact@tony-averty.dev'; // affiché en secours si l'envoi échoue
// Détection par DOUBLE PIC : il faut 2 pics d'accélération (> seuil) en moins
// de 800 ms pour déclencher. Plus naturel qu'un seuil unique élevé : un vrai
// « secouement » fait plusieurs allers-retours, alors qu'un choc isolé
// (téléphone posé brusquement, marche rapide) n'en fait qu'un.
const PEAK_THRESHOLD = 1.9; // en g (pesanteur incluse ≈ 1 au repos)
const PEAK_WINDOW_MS = 800; // fenêtre pour réunir les 2 pics
// Anti-rebond : pas de re-déclenchement pendant 4 s.
const COOLDOWN_MS = 4000;

export default function ShakeReport() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { showToast } = useToast();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const visibleRef = useRef(false);
  visibleRef.current = visible;
  const lastTrigger = useRef(0);

  // Horodatages des pics récents (pour la détection à double pic).
  const peaks = useRef<number[]>([]);

  useEffect(() => {
    let sub: { remove: () => void } | null = null;
    try {
      const { Accelerometer } = require('expo-sensors');
      Accelerometer.setUpdateInterval(100);
      sub = Accelerometer.addListener((d: { x: number; y: number; z: number }) => {
        const magnitude = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
        if (magnitude <= PEAK_THRESHOLD) return;

        const now = Date.now();
        // Conserver uniquement les pics dans la fenêtre.
        peaks.current = peaks.current.filter((t) => now - t < PEAK_WINDOW_MS);
        peaks.current.push(now);

        if (
          peaks.current.length >= 2 &&
          !visibleRef.current &&
          now - lastTrigger.current > COOLDOWN_MS
        ) {
          lastTrigger.current = now;
          peaks.current = [];
          hapticSelection();
          setVisible(true);
        }
      });
    } catch {
      // expo-sensors absent du build actuel → fonctionnalité inactive, pas de crash.
    }
    return () => sub?.remove();
  }, []);

  const close = () => {
    if (sending) return;
    setVisible(false);
    setMessage('');
  };

  const send = async () => {
    if (!message.trim()) {
      showToast('Décrivez le problème avant d\'envoyer.', 'info');
      return;
    }
    setSending(true);
    try {
      await api.reportProblem(message.trim(), {
        appVersion: Constants.expoConfig?.version ?? '?',
        platform: `${Platform.OS} ${Platform.Version}`,
        userEmail: user?.email,
      });
      setVisible(false);
      setMessage('');
      showToast('Signalement envoyé. Merci ! 🙏', 'success');
    } catch (e: any) {
      Alert.alert(
        'Envoi impossible',
        e?.message ||
          `Le signalement n'a pas pu être envoyé. Réessayez, ou écrivez-nous à ${SUPPORT_EMAIL}.`
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={close}>
        <View style={styles.card}>
          <View style={styles.titleRow}>
            <Ionicons name="megaphone-outline" size={20} color={colors.primary} />
            <Text style={styles.title}>Signaler un problème</Text>
          </View>
          <Text style={styles.desc}>
            Vous avez secoué votre appareil. Décrivez le problème rencontré : il sera transmis
            automatiquement à notre équipe.
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Décrivez ce qui ne fonctionne pas…"
            placeholderTextColor={colors.textMuted}
            value={message}
            onChangeText={setMessage}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            // Pas d'autoFocus : le clavier surgissait en même temps que la feuille
            // et le KeyboardAvoidingView propulsait la carte d'un bloc vers le haut
            // (effet « rectangle qui monte »). L'utilisateur touche le champ pour écrire.
            editable={!sending}
          />

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.btn, styles.btnCancel]}
              onPress={close}
              disabled={sending}
            >
              <Text style={styles.btnCancelText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.btn, styles.btnSend, sending && { opacity: 0.6 }]}
              onPress={send}
              disabled={sending}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.btnSendText}>Envoyer</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
    </BottomSheet>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.bg,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      padding: 24,
      paddingBottom: 36,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    title: { fontSize: 20, fontWeight: '800', color: colors.text },
    desc: { fontSize: 13, color: colors.textSoft, lineHeight: 19, marginBottom: 16 },
    input: {
      backgroundColor: colors.card,
      borderWidth: 1.5,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 14,
      color: colors.text,
      fontSize: 15,
      minHeight: 100,
      marginBottom: 16,
    },
    actions: { flexDirection: 'row', gap: 10 },
    btn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
    btnCancel: { backgroundColor: colors.card },
    btnCancelText: { color: colors.textSoft, fontWeight: '600', fontSize: 15 },
    btnSend: { backgroundColor: colors.primary },
    btnSendText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  });

import React, { useState, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Linking } from 'react-native';
import Text from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import PageTransition from '../components/PageTransition';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

import { ThemeColors } from '../config';
import { useAppLock } from '../context/AppLockContext';
import { registerForPushNotifications, getNotificationStatus } from '../services/notifications';
import FadeInView from '../components/FadeInView';

type IconName = keyof typeof Ionicons.glyphMap;

export default function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { setEnabled } = useAppLock();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);

  const goNext = () => setStep((s) => s + 1);

  const handleEnableNotifs = async () => {
    setBusy(true);
    try {
      await registerForPushNotifications({ promptIfNeeded: true });
      // Si déjà refusées (iOS ne réaffiche pas la popup), guider vers les Réglages.
      const status = await getNotificationStatus();
      if (status === 'denied') {
        Alert.alert(
          'Notifications désactivées',
          "Sans notifications, SecureBzh ne pourra pas vous prévenir en temps réel si l'un de vos sites tombe en panne — vous ne le découvrirez que par email ou en ouvrant l'app. Vous pouvez les activer à tout moment dans Réglages iOS → SecureBzh → Notifications.",
          [
            { text: 'Plus tard', style: 'cancel' },
            { text: 'Ouvrir les Réglages', onPress: () => Linking.openSettings() },
          ]
        );
      }
    } finally {
      setBusy(false);
      goNext();
    }
  };

  const handleEnableLock = async () => {
    setBusy(true);
    let ok = false;
    try {
      ok = await setEnabled(true);
    } finally {
      setBusy(false);
    }
    if (!ok) {
      Alert.alert(
        'Verrouillage',
        "Tu pourras l'activer quand tu veux dans Compte → Sécurité."
      );
    }
    onDone();
  };

  // Contenu de chaque étape
  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <StepView
            styles={styles}
            colors={colors}
            icon="shield-checkmark"
            title={'Bienvenue sur SecureBzh'}
            body={'On surveille vos sites web 24h/24 — disponibilité, certificat SSL, nom de domaine — et on vous prévient au moindre incident. Voyons ensemble comment tout configurer en 30 secondes.'}
            primaryLabel={'Commencer'}
            onPrimary={goNext}
          />
        );
      case 1:
        return (
          <StepView
            styles={styles}
            colors={colors}
            icon="notifications"
            title={"Être alerté en temps réel"}
            body={"C'est le cœur de SecureBzh : recevez une notification dès qu'un site tombe en panne, qu'il est rétabli, ou qu'un certificat SSL / domaine arrive à expiration. Sans cette autorisation, vous ne serez prévenu que par email — souvent trop tard pour réagir vite."}
            note={"iOS va vous demander l'autorisation juste après. SecureBzh n'envoie que des alertes liées à VOS sites : jamais de publicité ni de messages promotionnels."}
            primaryLabel={'Activer les notifications'}
            onPrimary={handleEnableNotifs}
            secondaryLabel={'Plus tard'}
            onSecondary={goNext}
            busy={busy}
          />
        );
      case 2:
      default:
        return (
          <StepView
            styles={styles}
            colors={colors}
            icon="lock-closed"
            title={"Protéger vos données"}
            body={"Verrouillez l'application avec Face ID ou le code de votre iPhone : si quelqu'un emprunte votre téléphone, il ne pourra pas consulter vos sites surveillés, vos rapports ni votre équipe. La reconnaissance reste gérée par iOS — SecureBzh n'accède jamais à votre visage ni à votre code."}
            note={"Face ID vous sera demandé une fois pour confirmer l'activation. Modifiable à tout moment dans Compte → Sécurité."}
            primaryLabel={'Activer le verrouillage'}
            onPrimary={handleEnableLock}
            secondaryLabel={'Plus tard'}
            onSecondary={onDone}
            busy={busy}
          />
        );
    }
  };

  return (
    <PageTransition style={{ flex: 1 }}>
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        {/* Indicateur d'étapes */}
        <View style={styles.dots}>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={[styles.dot, i === step && styles.dotActive, i < step && styles.dotDone]}
            />
          ))}
        </View>
        <TouchableOpacity onPress={onDone} hitSlop={10}>
          <Text style={styles.skip}>{'Passer'}</Text>
        </TouchableOpacity>
      </View>

      <FadeInView key={step} style={styles.body} offset={20}>
        {renderStep()}
      </FadeInView>
    </SafeAreaView>
    </PageTransition>
  );
}

function StepView({
  styles,
  colors,
  icon,
  title,
  body,
  note,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  busy,
}: {
  styles: ReturnType<typeof makeStyles>;
  colors: ThemeColors;
  icon: IconName;
  title: string;
  body: string;
  note?: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  busy?: boolean;
}) {
  return (
    <PageTransition style={{ flex: 1 }}>
    <View style={styles.stepInner}>
      <View style={styles.iconWrap}>
        <Ionicons name={icon} size={54} color={colors.primary} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.bodyText}>{body}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}

      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
          onPress={onPrimary}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>{primaryLabel}</Text>
          )}
        </TouchableOpacity>
        {secondaryLabel && onSecondary ? (
          <TouchableOpacity style={styles.secondaryBtn} onPress={onSecondary} disabled={busy}>
            <Text style={styles.secondaryBtnText}>{secondaryLabel}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
    </PageTransition>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 8,
    },
    dots: { flexDirection: 'row', gap: 8 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
    dotActive: { backgroundColor: colors.primary, width: 22 },
    dotDone: { backgroundColor: colors.primary },
    skip: { color: colors.textFaint, fontSize: 15, fontWeight: '600' },
    body: { flex: 1 },
    stepInner: { flex: 1, paddingHorizontal: 28, justifyContent: 'center' },
    iconWrap: {
      width: 104,
      height: 104,
      borderRadius: 52,
      backgroundColor: colors.primary + '1A',
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      marginBottom: 32,
    },
    title: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'center', marginBottom: 16 },
    bodyText: { fontSize: 16, color: colors.textSoft, textAlign: 'center', lineHeight: 24 },
    note: { fontSize: 13, color: colors.textFaint, textAlign: 'center', marginTop: 16, fontStyle: 'italic' },
    actions: { marginTop: 40 },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 16,
      borderRadius: 14,
      alignItems: 'center',
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
    secondaryBtn: { paddingVertical: 16, alignItems: 'center', marginTop: 4 },
    secondaryBtnText: { color: colors.textFaint, fontSize: 15, fontWeight: '600' },
  });

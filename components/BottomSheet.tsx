import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
} from 'react-native';

/**
 * Feuille modale bas d'écran avec animation PROPRE :
 *   - le voile sombre apparaît en FONDU (opacité 0 → 1)
 *   - seule la CARTE glisse depuis le bas
 *
 * Remplace le pattern `<Modal animationType="slide">` + overlay sombre, qui
 * faisait glisser le voile AVEC la carte → on voyait un « rectangle noir »
 * monter à l'écran (moche). Ici le fond s'assombrit doucement, sans bord visible.
 *
 * Bonus UX : toucher le fond sombre ferme la feuille.
 */
export default function BottomSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  /** Fermeture demandée (tap sur le fond, bouton retour Android). */
  onClose: () => void;
  children: React.ReactNode;
}) {
  // On garde la modale montée pendant l'animation de sortie.
  const [mounted, setMounted] = useState(visible);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(progress, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(progress, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, progress]);

  if (!mounted) return null;

  // La carte glisse depuis le bas pendant que le voile fond.
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [620, 0],
  });

  // Le voile atteint son opacité finale à mi-animation : le fond est déjà
  // assombri quand la carte arrive → entrée « ancrée », pas de masse qui
  // semble monter sur un fond encore clair.
  const backdropOpacity = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1, 1],
  });

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* Voile : FONDU seul, aucun déplacement → pas de bord visible.
          absoluteFill = couvre TOUT l'écran, TabBar et zone home incluses. */}
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetWrap}
        pointerEvents="box-none"
      >
        {/* Carte ANCRÉE au bord inférieur, pleine largeur : aucune bande
            possible entre la carte et le bas de l'écran (TabBar couverte). */}
        <Animated.View style={[styles.card, { transform: [{ translateY }] }]}>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    // Ardoise sombre plutôt que noir pur : plus doux, cohérent avec le thème.
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
  },
  // absoluteFill (hauteur définie) + flex-end : la carte est plaquée en bas
  // de l'ÉCRAN, pas d'un conteneur flexible qui pourrait laisser un vide.
  sheetWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'flex-end',
  },
  // ⚠️ Pas de maxHeight ici : ce wrapper n'a pas de hauteur définie, donc les
  // % seraient ignorés par les enfants. La borne de hauteur est portée par les
  // cartes elles-mêmes, en valeur NUMÉRIQUE (voir SHEET_MAX_HEIGHT des écrans).
  card: { width: '100%' },
});

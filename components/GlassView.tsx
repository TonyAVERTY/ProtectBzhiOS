import React from 'react';
import { View, UIManager, StyleProp, ViewStyle } from 'react-native';

/**
 * Fond « verre dépoli » (liquid glass iOS 26).
 *
 * On vérifie au chargement si le gestionnaire de vue natif d'expo-blur est
 * disponible dans le build courant. Si oui → vrai flou ; sinon → fond
 * translucide (cas d'un build antérieur à l'ajout d'expo-blur). Évite le
 * placeholder rouge « Unimplemented component: ExpoBlurView ».
 *
 * Le vrai flou s'active automatiquement dès le prochain build natif.
 */
const BLUR_AVAILABLE =
  typeof (UIManager as any)?.getViewManagerConfig === 'function' &&
  (UIManager as any).getViewManagerConfig('ExpoBlurView') != null;

// Import paresseux : on ne charge expo-blur que si la vue native existe, pour
// éviter le warning « ExpoBlurView isn't exported » sur les builds antérieurs.
const BlurView: any = BLUR_AVAILABLE ? require('expo-blur').BlurView : null;

export default function GlassView({
  scheme,
  style,
  intensity = 40,
}: {
  scheme: 'light' | 'dark';
  style?: StyleProp<ViewStyle>;
  intensity?: number;
}) {
  const solidColor = scheme === 'light' ? 'rgba(255,255,255,0.94)' : 'rgba(30,41,59,0.94)';

  if (!BLUR_AVAILABLE) {
    return <View style={[style, { backgroundColor: solidColor }]} />;
  }

  return (
    <BlurView intensity={intensity} tint={scheme === 'light' ? 'light' : 'dark'} style={style} />
  );
}

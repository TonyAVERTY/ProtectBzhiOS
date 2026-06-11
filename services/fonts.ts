import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

/** Polices à charger au démarrage (police par défaut + police « mode dyslexique »). */
export const FONT_ASSETS = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  'OpenDyslexic-Regular': require('../assets/fonts/OpenDyslexic-Regular.ttf'),
  'OpenDyslexic-Bold': require('../assets/fonts/OpenDyslexic-Bold.ttf'),
};

export type FontScheme = 'default' | 'dyslexic';

/**
 * Choisit la famille de police à appliquer pour un poids donné.
 *
 * Les polices Google Fonts (et OpenDyslexic) sont fournies en fichiers séparés
 * par graisse : `fontWeight` seul ne suffit pas à obtenir le bon rendu, il faut
 * sélectionner la famille correspondante.
 */
export function fontFamilyForWeight(scheme: FontScheme, weight?: string | number): string {
  const w = normalizeWeight(weight);

  if (scheme === 'dyslexic') {
    // OpenDyslexic n'est fourni qu'en deux graisses : regular et bold.
    return w >= 600 ? 'OpenDyslexic-Bold' : 'OpenDyslexic-Regular';
  }

  if (w >= 800) return 'PlusJakartaSans_800ExtraBold';
  if (w >= 700) return 'PlusJakartaSans_700Bold';
  if (w >= 600) return 'PlusJakartaSans_600SemiBold';
  if (w >= 500) return 'PlusJakartaSans_500Medium';
  return 'PlusJakartaSans_400Regular';
}

function normalizeWeight(weight?: string | number): number {
  if (weight === undefined || weight === null) return 400;
  if (weight === 'bold') return 700;
  if (weight === 'normal') return 400;
  const n = typeof weight === 'number' ? weight : parseInt(weight, 10);
  return Number.isNaN(n) ? 400 : n;
}

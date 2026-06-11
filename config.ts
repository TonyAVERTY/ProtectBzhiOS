/**
 * Configuration centrale de l'application SecureBzh Mobile.
 */

// URL de base de l'API. En production, l'app pointe vers le site déployé.
export const API_BASE = 'https://securebzh.fr/api';

// Hôte utilisé comme en-tête Origin pour satisfaire validate_api_origin() côté serveur.
export const API_ORIGIN = 'https://securebzh.fr';

// Pages légales (requises pour la conformité App Store).
export const PRIVACY_URL = 'https://securebzh.fr/confidentialite';
export const TERMS_URL = 'https://securebzh.fr/conditions-generales';

// Réinitialisation du mot de passe (ouverte dans le navigateur).
export const FORGOT_PASSWORD_URL = 'https://securebzh.fr/forgot-password';

// Sentry (crash reporting). Laisser vide désactive Sentry.
// Récupère le DSN sur sentry.io → Settings → Projects → Client Keys (DSN).
export const SENTRY_DSN = '';

// ── Thèmes ───────────────────────────────────────────────────────────────────
// Mêmes clés pour les deux palettes : les écrans construisent leurs styles à
// partir de l'objet `colors` fourni par ThemeContext.

export type ThemeColors = {
  bg: string;
  card: string;
  border: string;
  borderSoft: string;
  primary: string;
  text: string;
  textMuted: string;
  textFaint: string;
  textSoft: string;
  online: string;
  offline: string;
  unknown: string;
  danger: string;
};

export const darkColors: ThemeColors = {
  bg: '#0F172A',
  card: '#1E293B',
  border: '#334155',
  borderSoft: '#1E293B',
  primary: '#2563EB',
  text: '#FFFFFF',
  textMuted: '#94A3B8',
  textFaint: '#64748B',
  textSoft: '#CBD5E1',
  online: '#10B981',
  offline: '#EF4444',
  unknown: '#94A3B8',
  danger: '#EF4444',
};

export const lightColors: ThemeColors = {
  bg: '#F1F5F9',
  card: '#FFFFFF',
  border: '#E2E8F0',
  borderSoft: '#F1F5F9',
  primary: '#2563EB',
  text: '#0F172A',
  textMuted: '#64748B',
  textFaint: '#94A3B8',
  textSoft: '#334155',
  online: '#059669',
  offline: '#DC2626',
  unknown: '#94A3B8',
  danger: '#DC2626',
};

// Compatibilité : palette par défaut (sombre) pour tout code non encore migré.
export const COLORS = darkColors;

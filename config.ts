/**
 * Configuration centrale de l'application SecureBzh Mobile.
 */

// URL de base de l'API. En production, l'app pointe vers le site déployé.
// Pour un test local, remplacez par l'adresse de votre serveur PHP
// (ex. http://192.168.1.20:8000/api — utilisez l'IP de votre machine, pas localhost,
// car « localhost » sur le téléphone désigne le téléphone lui-même).
export const API_BASE = 'https://securebzh.fr/api';

// Hôte utilisé comme en-tête Origin pour satisfaire validate_api_origin() côté serveur.
export const API_ORIGIN = 'https://securebzh.fr';

// Couleurs de la charte (alignées sur le site web).
export const COLORS = {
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

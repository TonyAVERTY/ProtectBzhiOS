import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { registerPushToken } from './api';

/**
 * Gestion des notifications mobiles.
 *
 * - Notifications DISTANTES (push) : nécessitent un appareil physique, un
 *   projectId EAS configuré (app.json → extra.eas.projectId) et, pour iOS, un
 *   build de l'app (Xcode/EAS). Depuis Expo SDK 53, Expo Go ne reçoit plus les
 *   push distantes.
 * - Notifications LOCALES : fonctionnent partout (y compris Expo Go) et servent
 *   à tester l'affichage sans serveur.
 */

// Affichage des notifications même lorsque l'app est au premier plan.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/** Récupère le projectId EAS depuis la config (vide tant que `eas init` non lancé). */
function getProjectId(): string | undefined {
  const fromExtra =
    Constants.expoConfig?.extra?.eas?.projectId ||
    (Constants as any)?.easConfig?.projectId;
  return fromExtra && String(fromExtra).length > 0 ? String(fromExtra) : undefined;
}

/**
 * Demande la permission, récupère le token Expo et l'enregistre côté serveur.
 * Retourne le token, ou null si indisponible (simulateur, permission refusée,
 * projectId manquant…). Ne lève jamais : l'app continue de fonctionner sans push.
 */
export async function registerForPushNotifications(
  opts?: { promptIfNeeded?: boolean }
): Promise<string | null> {
  // Par défaut, on NE demande PAS la permission (pour ne pas afficher la popup
  // système sans contexte). On enregistre seulement le token si la permission
  // est déjà accordée. L'onboarding appelle avec promptIfNeeded:true.
  const promptIfNeeded = opts?.promptIfNeeded ?? false;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Alertes SecureBzh',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#2563EB',
      });
    }

    if (!Device.isDevice) {
      console.log('[push] Les notifications distantes requièrent un appareil physique.');
      return null;
    }

    const { status: existing } = await Notifications.getPermissionsAsync();
    let status = existing;
    if (existing !== 'granted') {
      if (!promptIfNeeded) {
        // Permission pas encore accordée et on ne doit pas demander maintenant.
        return null;
      }
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
    }
    if (status !== 'granted') {
      console.log('[push] Permission refusée.');
      return null;
    }

    const projectId = getProjectId();
    if (!projectId) {
      console.log('[push] projectId EAS manquant — token distant ignoré (lancez `eas init`).');
      return null;
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenResponse.data;
    console.log('[push] Expo push token :', token);

    try {
      await registerPushToken(token, Platform.OS === 'android' ? 'android' : 'ios');
    } catch (e) {
      console.warn('[push] Échec enregistrement du token côté serveur :', e);
    }

    return token;
  } catch (e) {
    console.warn('[push] Erreur initialisation notifications :', e);
    return null;
  }
}

/** Retourne le statut courant de la permission notifications. */
export async function getNotificationStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === 'granted') return 'granted';
    if (status === 'denied') return 'denied';
    return 'undetermined';
  } catch {
    return 'undetermined';
  }
}

/** Branche les écouteurs de notifications. Retourne une fonction de nettoyage. */
export function addNotificationListeners(
  onResponse?: (data: any) => void
): () => void {
  const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data;
    onResponse?.(data);
  });

  return () => {
    responseSub.remove();
  };
}

/** Notification locale immédiate — utile pour tester l'affichage dans Expo Go. */
export async function sendLocalTestNotification(): Promise<void> {
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') {
    await Notifications.requestPermissionsAsync();
  }
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'SecureBzh.',
      body: '🔔 Ceci est une notification de test. Tout fonctionne sur cet appareil.',
      data: { type: 'test' },
    },
    trigger: null, // immédiat
  });
}

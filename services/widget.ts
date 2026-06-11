import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Site } from './api';

/**
 * Pont app ↔ widget iOS (WidgetKit).
 *
 * - Les IDs des sites épinglés sont stockés localement (SecureStore).
 * - Les données des sites épinglés sont écrites dans l'App Group partagé
 *   `group.fr.securebzh.mobile`, que l'extension widget lit côté natif.
 *
 * ⚠️ `ExtensionStorage` (de @bacons/apple-targets) est un MODULE NATIF : il
 * n'existe que dans un build natif. Tout est donc protégé par try/catch +
 * chargement paresseux → aucun crash dans le dev client actuel (no-op).
 */

const APP_GROUP = 'group.fr.securebzh.mobile';
const STORAGE_KEY = 'monitor_sites'; // doit correspondre à index.swift
const PINS_KEY = 'sbz.widget.pins';
export const MAX_PINS = 3;

function getExtensionStorage(): any | null {
  if (Platform.OS !== 'ios') return null;
  try {
    const { ExtensionStorage } = require('@bacons/apple-targets');
    return new ExtensionStorage(APP_GROUP);
  } catch {
    return null; // module natif absent (dev client) → no-op
  }
}

export async function getPinnedIds(): Promise<number[]> {
  try {
    const raw = await SecureStore.getItemAsync(PINS_KEY);
    return raw ? (JSON.parse(raw) as number[]) : [];
  } catch {
    return [];
  }
}

async function setPinnedIds(ids: number[]): Promise<void> {
  try {
    await SecureStore.setItemAsync(PINS_KEY, JSON.stringify(ids.slice(0, MAX_PINS)));
  } catch {
    // ignore
  }
}

/**
 * Épingle / désépingle un site (limite MAX_PINS).
 * Retourne la nouvelle liste d'IDs et si l'opération a été bloquée par la limite.
 */
export async function togglePin(
  id: number
): Promise<{ ids: number[]; limited: boolean }> {
  const ids = await getPinnedIds();
  if (ids.includes(id)) {
    const next = ids.filter((x) => x !== id);
    await setPinnedIds(next);
    return { ids: next, limited: false };
  }
  if (ids.length >= MAX_PINS) {
    return { ids, limited: true }; // limite atteinte → on ne change rien
  }
  const next = [...ids, id];
  await setPinnedIds(next);
  return { ids: next, limited: false };
}

/**
 * Retire un site des épinglés (ex. quand il est supprimé de la surveillance).
 * Retourne la nouvelle liste d'IDs.
 */
export async function unpin(id: number): Promise<number[]> {
  const ids = (await getPinnedIds()).filter((x) => x !== id);
  await setPinnedIds(ids);
  return ids;
}

/**
 * Écrit les sites épinglés (dans l'ordre d'épinglage) dans l'App Group puis
 * force le rafraîchissement du widget. No-op silencieux hors build natif.
 */
export async function syncWidget(allSites: Site[]): Promise<void> {
  const storage = getExtensionStorage();
  if (!storage) return;
  try {
    const ids = await getPinnedIds();
    const byId = new Map(allSites.map((s) => [s.id, s]));
    const payload = ids
      .map((id) => byId.get(id))
      .filter((s): s is Site => !!s)
      .map((s) => ({
        name: s.name || s.url,
        url: s.url,
        status: s.status,
        uptime: s.uptime_pct,
        responseMs: s.avg_response_ms,
      }));
    storage.set(STORAGE_KEY, JSON.stringify(payload));
    const { ExtensionStorage } = require('@bacons/apple-targets');
    ExtensionStorage.reloadWidget();
  } catch {
    // silencieux
  }
}

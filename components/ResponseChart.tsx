import React from 'react';
import { View } from 'react-native';
import type { SiteCheck } from '../services/api';
import { ThemeColors } from '../config';

/**
 * Mini-graphique en barres du temps de réponse (vert = en ligne, hauteur
 * proportionnelle au temps ; rouge plein = incident hors ligne).
 * 100 % en Views — aucune dépendance native.
 */
export default function ResponseChart({
  history,
  colors,
  height = 96,
}: {
  history: SiteCheck[];
  colors: ThemeColors;
  height?: number;
}) {
  const maxMs = Math.max(1, ...history.map((h) => h.response_time_ms ?? 0));

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 2 }}>
      {history.map((h, i) => {
        const offline = h.status === 'offline';
        const ms = h.response_time_ms ?? 0;
        const ratio = offline ? 1 : Math.max(0.05, ms / maxMs);
        const color =
          h.status === 'online' ? colors.online : offline ? colors.offline : colors.unknown;
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height: `${ratio * 100}%`,
              minHeight: 3,
              backgroundColor: color,
              borderTopLeftRadius: 2,
              borderTopRightRadius: 2,
              opacity: offline ? 0.9 : 0.85,
            }}
          />
        );
      })}
    </View>
  );
}

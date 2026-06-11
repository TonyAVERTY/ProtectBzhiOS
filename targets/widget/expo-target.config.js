/**
 * Configuration de la cible « widget » iOS (WidgetKit).
 * Lue par @bacons/apple-targets lors du `prebuild` / build natif.
 *
 * L'App Group `group.fr.securebzh.mobile` est partagé avec l'app principale :
 * l'app y écrit la liste des sites épinglés, le widget la lit.
 */
module.exports = {
  type: 'widget',
  name: 'SecureBzhWidget',
  // Couleurs accessibles dans le SwiftUI via Color("AccentColor"), etc. (optionnel).
  colors: {
    $accent: '#2563EB',
    online: '#10B981',
    offline: '#EF4444',
    unknown: '#94A3B8',
  },
  entitlements: {
    'com.apple.security.application-groups': ['group.fr.securebzh.mobile'],
  },
};

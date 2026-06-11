import React, { useEffect, useRef } from 'react';
import {
  Animated,
  ViewStyle,
  StyleProp,
  Easing,
  View,
  StyleSheet,
  PanResponder,
} from 'react-native';
import { hapticSelection } from '../services/haptics';

/**
 * Transition de page SOBRE entre les onglets de la navbar du bas.
 *
 * Style : léger slide horizontal directionnel + opacité douce. Pas de 3D,
 * pas de cube, pas de slide vertical, rien de théâtral.
 *
 * Comportement :
 *   - onglet à DROITE (on avance)  → la page entre depuis la droite (+offset → 0)
 *   - onglet à GAUCHE (on revient) → la page entre depuis la gauche (-offset → 0)
 *   - opacité 0.85 → 1 pour adoucir l'arrivée (jamais un fade basique seul).
 *
 * Navigation par SWIPE : un glissement horizontal sur le contenu change
 * d'onglet (gauche → onglet suivant, droite → onglet précédent), avec la
 * même animation que le tap sur la TabBar (on passe par navigation.navigate).
 * Seuls les gestes franchement horizontaux sont capturés → le scroll vertical,
 * les taps et le drag & drop des sites ne sont pas affectés.
 *
 * Anti-bug layout : conteneur extérieur `flex:1` figé → la TabBar reste fixe.
 * La vue intérieure (absoluteFill) porte seule la transition.
 *
 * Clics rapides : valeurs réinitialisées à chaque focus, animation précédente
 * stoppée proprement, repos toujours à l'état neutre (translateX 0 / opacity 1).
 */

const DURATION = 300; // ms — rapide mais visible
const SLIDE = 28; // px — léger slide horizontal (entre 20 et 35)
const START_OPACITY = 0.85; // opacité de départ (arrivée douce)
const SWIPE_DISTANCE = 60; // px — distance minimale pour valider le swipe

// Index du dernier onglet affiché — PARTAGÉ entre tous les écrans pour
// déduire le sens de navigation (l'index propre d'un écran est constant).
let sharedLastIndex = 0;

const SCREEN_ORDER: Record<string, number> = {
  Overview: 0,
  Sites: 1,
  Reports: 2,
  Team: 3,
  Account: 4,
};

/** Version onglets : slide directionnel selon le sens de navigation. */
function NavSlide({ children }: { children: React.ReactNode }) {
  const { useFocusEffect, useRoute, useNavigation } = require('@react-navigation/native');

  const route = useRoute();
  const navigation = useNavigation();
  const currentIndex = SCREEN_ORDER[route.name as keyof typeof SCREEN_ORDER] ?? 0;

  // translateX signé (repos 0) + opacity (repos 1).
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  // Ref stable pour lire la navigation à jour dans le PanResponder (créé une fois).
  const navRef = useRef(navigation);
  navRef.current = navigation;

  // Swipe horizontal → onglet voisin. On lit l'état réel du Tab Navigator
  // (state.routes) : les onglets absents (Rapports/Équipe en plan non-Business)
  // sont ainsi naturellement ignorés.
  const pan = useRef(
    PanResponder.create({
      // Ne jamais voler le tap initial.
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      // ⚠️ Phase CAPTURE indispensable : sur iOS, les ScrollView/FlatList
      // consomment le geste avant la phase bubble → sans capture, le swipe ne
      // se déclenche jamais sur du contenu scrollable (= presque tout l'écran).
      // Le critère reste strictement horizontal (2,5× plus que le vertical)
      // → le scroll vertical et le drag & drop (vertical) ne sont pas affectés.
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Math.abs(g.dx) > 26 && Math.abs(g.dx) > Math.abs(g.dy) * 2.5,
      // Filet en phase bubble (zones sans enfant scrollable).
      onMoveShouldSetPanResponder: (_e, g) =>
        Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      // Une fois le swipe engagé, on ne se le fait pas voler.
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (Math.abs(g.dx) < SWIPE_DISTANCE || Math.abs(g.dx) < Math.abs(g.dy)) return;
        const state = navRef.current.getState?.();
        if (!state || state.type !== 'tab') return;
        // Doigt vers la gauche (dx < 0) → onglet suivant ; vers la droite → précédent.
        const target = state.index + (g.dx < 0 ? 1 : -1);
        if (target < 0 || target >= state.routes.length) return;
        hapticSelection();
        navRef.current.navigate(state.routes[target].name);
      },
    })
  ).current;

  useFocusEffect(
    React.useCallback(() => {
      // +1 = vers la droite → entre depuis la droite ; -1 = retour → depuis la gauche.
      const sign = currentIndex >= sharedLastIndex ? 1 : -1;
      sharedLastIndex = currentIndex;

      translateX.setValue(sign * SLIDE);
      opacity.setValue(START_OPACITY);

      const anim = Animated.parallel([
        Animated.timing(translateX, {
          toValue: 0,
          duration: DURATION,
          easing: Easing.out(Easing.cubic), // ease-out doux
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);
      anim.start();

      // Sortie / clic rapide : on stoppe et on repose à l'état neutre.
      return () => {
        anim.stop();
        translateX.setValue(0);
        opacity.setValue(1);
      };
    }, [currentIndex, translateX, opacity])
  );

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}
      {...pan.panHandlers}
    >
      {children}
    </Animated.View>
  );
}

/** Version de repli (Loading / Onboarding / Lock) : même douceur, sans direction. */
function SimpleSlide({ children }: { children: React.ReactNode }) {
  const translateX = useRef(new Animated.Value(SLIDE)).current;
  const opacity = useRef(new Animated.Value(START_OPACITY)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: 0,
        duration: DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: DURATION,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [translateX, opacity]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * Wrapper public. Détecte le contexte de navigation SANS exception
 * (useContext renvoie undefined hors navigateur).
 * Conteneur extérieur `flex:1` FIGÉ → la TabBar ne bouge jamais.
 */
export default function PageTransition({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { NavigationRouteContext } = require('@react-navigation/native');
  const route = React.useContext(NavigationRouteContext);
  const inNavigator = !!route;

  return (
    <View style={style}>
      {inNavigator ? <NavSlide>{children}</NavSlide> : <SimpleSlide>{children}</SimpleSlide>}
    </View>
  );
}

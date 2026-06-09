import React, { useEffect, useRef } from 'react';
import { Animated, ViewStyle, StyleProp, Dimensions } from 'react-native';

const { width } = Dimensions.get('window');

/**
 * Animation 3D Cube Rotation pour les transitions entre onglets.
 *
 * Comportement:
 * - Rotation horizontale 3D (comme un cube qui tourne)
 * - Combinaison de translateX + scaleX + rotateZ pour effet 3D premium
 * - Durée: 550ms pour un équilibre fluide/responsive
 * - Fonctionne dans ET en dehors du contexte de navigation
 */

const ANIMATION_DURATION = 550; // ms - Premium et fluide
const PERSPECTIVE_SCALE = 0.75; // L'écran se rapetisse pour perspective
const INITIAL_TRANSLATE = width * 0.4; // Distance initiale

/**
 * Wrapper interne avec les hooks de navigation (sûr d'utiliser useFocusEffect ici)
 */
function AnimatedCubeScreenWithNavigation({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { useFocusEffect, useRoute } = require('@react-navigation/native');

  // Mapping des écrans à des indices pour la direction intelligente
  const SCREEN_ORDER: Record<string, number> = {
    OverviewMain: 0,
    Overview: 0,
    SitesMain: 1,
    Sites: 1,
    ReportsMain: 2,
    Reports: 2,
    TeamMain: 3,
    Team: 3,
    AccountMain: 4,
    Account: 4,
  };

  const route = useRoute();
  const currentIndex = SCREEN_ORDER[route.name as keyof typeof SCREEN_ORDER] ?? 0;

  // Track l'index précédent pour déterminer la direction
  const prevIndexRef = useRef<number>(currentIndex);

  // Animations
  const opacity = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const scaleX = useRef(new Animated.Value(PERSPECTIVE_SCALE)).current;
  const rotateZ = useRef(new Animated.Value(0)).current;

  useFocusEffect(
    React.useCallback(() => {
      // Détermine la direction de rotation
      const isMovingRight = currentIndex > prevIndexRef.current;
      prevIndexRef.current = currentIndex;

      // ════════════════════════════════════════════════════════════════
      // RESET: Position initiale (avant animation)
      // ════════════════════════════════════════════════════════════════
      opacity.setValue(0);

      // Si on va à droite (index augmente), l'écran vient de la gauche
      // Si on va à gauche (index diminue), l'écran vient de la droite
      const initialTranslateX = isMovingRight ? -INITIAL_TRANSLATE : INITIAL_TRANSLATE;
      translateX.setValue(initialTranslateX);
      scaleX.setValue(PERSPECTIVE_SCALE);
      const initialRotate = isMovingRight ? -20 : 20;
      rotateZ.setValue(initialRotate);

      // ════════════════════════════════════════════════════════════════
      // ANIMATION: Le cube tourne horizontalement
      // ════════════════════════════════════════════════════════════════
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: ANIMATION_DURATION,
          useNativeDriver: true,
        }),
        Animated.spring(translateX, {
          toValue: 0,
          speed: 8,
          bounciness: 0,
          useNativeDriver: true,
        }),
        Animated.timing(scaleX, {
          toValue: 1,
          duration: ANIMATION_DURATION,
          useNativeDriver: false,
        }),
        Animated.timing(rotateZ, {
          toValue: 0,
          duration: ANIMATION_DURATION,
          useNativeDriver: false,
        }),
      ]).start();

      return () => {};
    }, [currentIndex, opacity, translateX, scaleX, rotateZ])
  );

  const rotateZInterpolate = rotateZ.interpolate({
    inputRange: [-20, 0],
    outputRange: ['-20deg', '0deg'],
  });

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateX }, { scaleX }, { rotateZ: rotateZInterpolate }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Version simple pour écrans hors navigation (LoadingScreen, etc.)
 */
function AnimatedCubeScreenSimple({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: ANIMATION_DURATION,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: ANIMATION_DURATION,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, translateY]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Composant principal: utilise la version appropriée selon le contexte
 */
export default function AnimatedCubeScreen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const [isInNavigationContext, setIsInNavigationContext] = React.useState(false);

  React.useEffect(() => {
    try {
      // Vérifier si nous sommes dans un contexte de navigation
      const { useRoute } = require('@react-navigation/native');
      useRoute();
      setIsInNavigationContext(true);
    } catch {
      // En dehors du contexte, utiliser la version simple
      setIsInNavigationContext(false);
    }
  }, []);

  if (isInNavigationContext) {
    try {
      return <AnimatedCubeScreenWithNavigation style={style}>{children}</AnimatedCubeScreenWithNavigation>;
    } catch {
      // Fallback à la version simple si quelque chose échoue
      return <AnimatedCubeScreenSimple style={style}>{children}</AnimatedCubeScreenSimple>;
    }
  }

  return <AnimatedCubeScreenSimple style={style}>{children}</AnimatedCubeScreenSimple>;
}

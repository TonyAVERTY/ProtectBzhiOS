import React, { useEffect, useRef } from 'react';
import { Animated, ViewStyle, StyleProp } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Enveloppe un écran avec une animation d'entrée fluide (fade + slide).
 * S'active chaque fois qu'on navigue vers cet écran.
 */
export default function AnimatedScreen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(40)).current;

  useFocusEffect(
    React.useCallback(() => {
      // Déclenche l'animation à chaque fois que l'écran devient actif
      opacity.setValue(0);
      translateY.setValue(40);

      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }),
      ]).start();

      return () => {
        // Cleanup optional
      };
    }, [opacity, translateY])
  );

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

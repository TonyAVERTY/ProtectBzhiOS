import React, { useEffect, useRef } from 'react';
import { View, Animated, TextStyle } from 'react-native';
import Text from './Text';

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Un chiffre qui « roule » verticalement jusqu'à sa valeur (effet odomètre).
 */
function RollingDigit({
  digit,
  height,
  fontSize,
  color,
  fontWeight,
}: {
  digit: number;
  height: number;
  fontSize: number;
  color: string;
  fontWeight: TextStyle['fontWeight'];
}) {
  // Démarre à 0 puis roule jusqu'à la valeur (effet spin-up à l'apparition).
  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(translateY, {
      toValue: -digit * height,
      useNativeDriver: true,
      friction: 11,
      tension: 70,
    }).start();
  }, [digit, height, translateY]);

  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Animated.View style={{ transform: [{ translateY }] }}>
        {DIGITS.map((n) => (
          <Text
            key={n}
            style={{
              height,
              lineHeight: height,
              fontSize,
              color,
              fontWeight,
              textAlign: 'center',
              fontVariant: ['tabular-nums'],
            }}
          >
            {n}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/**
 * Affiche un nombre dont chaque chiffre défile à l'animation (compteur en direct).
 */
export default function RollingNumber({
  value,
  fontSize = 22,
  color = '#FFFFFF',
  fontWeight = '800',
}: {
  value: number;
  fontSize?: number;
  color?: string;
  fontWeight?: TextStyle['fontWeight'];
}) {
  const height = Math.round(fontSize * 1.25);
  const chars = String(Math.max(0, Math.floor(value))).split('');

  return (
    <View style={{ flexDirection: 'row' }}>
      {chars.map((ch, i) => (
        <RollingDigit
          key={i}
          digit={Number(ch)}
          height={height}
          fontSize={fontSize}
          color={color}
          fontWeight={fontWeight}
        />
      ))}
    </View>
  );
}

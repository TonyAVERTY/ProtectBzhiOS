import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

/**
 * Reflet lumineux qui balaye la carte parente en boucle (effet « brillant »
 * premium). La carte parente doit avoir `overflow: 'hidden'`.
 */
export default function Shimmer({ tint = 'rgba(255,255,255,0.35)' }: { tint?: string }) {
  const [width, setWidth] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (width === 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 1300, useNativeDriver: true }),
        Animated.delay(2400),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [width, progress]);

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-width * 0.7, width * 1.3],
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View
        style={[
          styles.streak,
          { backgroundColor: tint, transform: [{ translateX }, { skewX: '-20deg' }] },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  streak: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 56,
  },
});

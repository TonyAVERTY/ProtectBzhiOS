import React from 'react';
import { Text as RNText, TextProps, StyleSheet } from 'react-native';
import { useAccessibility } from '../context/AccessibilityContext';
import { fontFamilyForWeight } from '../services/fonts';

export default function Text({ style, ...props }: TextProps) {
  const { fontScheme } = useAccessibility();
  const flat = StyleSheet.flatten(style) as { fontWeight?: string | number } | undefined;
  const fontFamily = fontFamilyForWeight(fontScheme, flat?.fontWeight);

  return <RNText {...props} style={[{ fontFamily }, style]} />;
}

import React, { forwardRef } from 'react';
import { TextInput as RNTextInput, TextInputProps, StyleSheet } from 'react-native';
import { useAccessibility } from '../context/AccessibilityContext';
import { fontFamilyForWeight } from '../services/fonts';

const TextInput = forwardRef<RNTextInput, TextInputProps>(({ style, ...props }, ref) => {
  const { fontScheme } = useAccessibility();
  const flat = StyleSheet.flatten(style) as { fontWeight?: string | number } | undefined;
  const fontFamily = fontFamilyForWeight(fontScheme, flat?.fontWeight);

  return <RNTextInput ref={ref} {...props} style={[{ fontFamily }, style]} />;
});

export default TextInput;

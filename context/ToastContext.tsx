import React, { createContext, useContext, useCallback, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Text from '../components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './ThemeContext';
import { hapticSuccess, hapticError } from '../services/haptics';

type ToastType = 'success' | 'error' | 'info';
type ToastContextValue = { showToast: (message: string, type?: ToastType) => void };

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const anim = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      if (type === 'success') hapticSuccess();
      else if (type === 'error') hapticError();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setToast({ message, type });
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 9, tension: 80 }).start();
      hideTimer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 250, useNativeDriver: true }).start(() =>
          setToast(null)
        );
      }, 2800);
    },
    [anim]
  );

  const accent =
    toast?.type === 'success' ? colors.online : toast?.type === 'error' ? colors.offline : colors.primary;
  const icon =
    toast?.type === 'success'
      ? 'checkmark-circle'
      : toast?.type === 'error'
      ? 'alert-circle'
      : 'information-circle';

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.wrap,
            {
              top: insets.top + 8,
              backgroundColor: colors.card,
              borderColor: accent,
              opacity: anim,
              transform: [
                { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) },
              ],
            },
          ]}
        >
          <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={accent} />
          <Text style={[styles.text, { color: colors.text }]} numberOfLines={2}>
            {toast.message}
          </Text>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 2000,
  },
  text: { flex: 1, fontSize: 14, fontWeight: '600' },
});

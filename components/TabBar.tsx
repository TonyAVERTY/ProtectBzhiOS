import React, { useEffect, useRef, useState } from 'react';
import { View, Animated, StyleSheet, PanResponder } from 'react-native';
import Text from './Text';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useTheme } from '../context/ThemeContext';
import GlassView from './GlassView';
import { hapticSelection } from '../services/haptics';

type IconName = keyof typeof Ionicons.glyphMap;

const TABS: Record<string, { on: IconName; off: IconName; label: string }> = {
  Overview: { on: 'grid', off: 'grid-outline', label: 'Aperçu' },
  Sites: { on: 'globe', off: 'globe-outline', label: 'Sites' },
  Reports: { on: 'stats-chart', off: 'stats-chart-outline', label: 'Rapports' },
  Team: { on: 'people', off: 'people-outline', label: 'Équipe' },
  Account: { on: 'person-circle', off: 'person-circle-outline', label: 'Compte' },
};

const SPRING = { useNativeDriver: true, stiffness: 200, damping: 22, mass: 1 } as const;

export default function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const tabWidth = barWidth > 0 ? barWidth / state.routes.length : 0;
  const translateX = useRef(new Animated.Value(0)).current;

  // Refs pour lire les valeurs à jour dans le PanResponder (évite les closures figées).
  const tabWidthRef = useRef(tabWidth);
  tabWidthRef.current = tabWidth;
  const stateRef = useRef(state);
  stateRef.current = state;
  const navRef = useRef(navigation);
  navRef.current = navigation;
  const barLeftRef = useRef(0);
  const dragging = useRef(false);
  const barRef = useRef<View>(null);

  // Glisse la pastille vers l'onglet actif (sauf pendant un drag).
  useEffect(() => {
    if (dragging.current) return;
    Animated.spring(translateX, { toValue: state.index * tabWidth, ...SPRING }).start();
  }, [state.index, tabWidth, translateX]);

  // Convertit une position absolue (pageX) en { position pastille, index }.
  const fromPageX = (pageX: number) => {
    const tw = tabWidthRef.current;
    const n = stateRef.current.routes.length;
    if (tw <= 0) return { left: 0, index: 0 };
    const localX = pageX - barLeftRef.current;
    const left = Math.max(0, Math.min(localX - tw / 2, (n - 1) * tw));
    return { left, index: Math.round(left / tw) };
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        dragging.current = true;
        const { left, index } = fromPageX(evt.nativeEvent.pageX);
        translateX.stopAnimation();
        translateX.setValue(left);
        setDragIndex(index);
      },
      onPanResponderMove: (_evt, gs) => {
        const { left, index } = fromPageX(gs.moveX);
        translateX.setValue(left);
        setDragIndex(index);
      },
      onPanResponderRelease: (evt, gs) => {
        const { index } = fromPageX(gs.moveX || evt.nativeEvent.pageX);
        dragging.current = false;
        setDragIndex(null);
        const route = stateRef.current.routes[index];
        if (route && index !== stateRef.current.index) {
          hapticSelection();
          navRef.current.navigate(route.name);
        } else {
          Animated.spring(translateX, {
            toValue: index * tabWidthRef.current,
            ...SPRING,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        dragging.current = false;
        setDragIndex(null);
      },
    })
  ).current;

  const activeIndex = dragIndex ?? state.index;

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom ? insets.bottom : 14 }]}>
      <View
        style={[
          styles.barShadow,
          {
            shadowColor: scheme === 'light' ? '#0F172A' : '#000',
            backgroundColor: scheme === 'light' ? 'rgba(255,255,255,0.94)' : 'rgba(30,41,59,0.94)',
          },
        ]}
      >
        <View
          ref={barRef}
          {...pan.panHandlers}
          onLayout={(e) => {
            setBarWidth(e.nativeEvent.layout.width);
            barRef.current?.measureInWindow((x) => {
              barLeftRef.current = x;
            });
          }}
          style={[styles.bar, { borderColor: colors.border }]}
        >
          {/* Fond verre dépoli */}
          <GlassView scheme={scheme} style={StyleSheet.absoluteFill} />

          {/* Pastille active (suit le doigt pendant le drag) */}
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[styles.pillTrack, { width: tabWidth, transform: [{ translateX }] }]}
            >
              <View style={[styles.pill, { backgroundColor: colors.primary + '22' }]} />
            </Animated.View>
          )}

          {state.routes.map((route, index) => {
            const focused = activeIndex === index;
            const cfg =
              TABS[route.name] ??
              ({ on: 'ellipse' as IconName, off: 'ellipse-outline' as IconName, label: route.name });
            return (
              <View
                key={route.key}
                style={styles.tab}
                pointerEvents="none"
                // VoiceOver : annonce « Onglet Aperçu, sélectionné » ; le double-tap
                // simule un toucher à cet endroit → géré par le PanResponder de la barre.
                accessible
                accessibilityRole="tab"
                accessibilityLabel={cfg.label}
                accessibilityState={{ selected: focused }}
              >
                <TabItem
                  focused={focused}
                  icon={focused ? cfg.on : cfg.off}
                  label={cfg.label}
                  color={focused ? colors.primary : colors.textFaint}
                />
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TabItem({
  focused,
  icon,
  label,
  color,
}: {
  focused: boolean;
  icon: IconName;
  label: string;
  color: string;
}) {
  const scale = useRef(new Animated.Value(focused ? 1 : 0.9)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: focused ? 1 : 0.92,
      useNativeDriver: true,
      friction: 6,
      tension: 140,
    }).start();
  }, [focused, scale]);

  return (
    <Animated.View style={[styles.item, { transform: [{ scale }] }]}>
      <Ionicons name={icon} size={23} color={color} />
      <Text style={[styles.label, { color }]} numberOfLines={1}>
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: 'transparent' },
  barShadow: {
    borderRadius: 30,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 10,
  },
  bar: {
    flexDirection: 'row',
    height: 62,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    overflow: 'hidden',
  },
  pillTrack: { position: 'absolute', top: 8, bottom: 8, left: 0, paddingHorizontal: 12 },
  pill: { flex: 1, borderRadius: 19 },
  tab: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  item: { alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10, fontWeight: '600', marginTop: 3 },
});

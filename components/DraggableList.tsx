import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Animated,
  PanResponder,
  View,
  Pressable,
  StyleSheet,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { hapticSelection } from '../services/haptics';

// Active LayoutAnimation sur Android (no-op sur iOS).
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const DEFAULT_H = 120; // hauteur estimée avant mesure réelle
const GAP = 12; // espace vertical entre les cartes

/**
 * Liste réordonnable par glisser-déposer, construite avec PanResponder + Animated
 * (aucun module natif → fonctionne dans le dev client actuel, sans rebuild).
 *
 * Fonctionnement :
 *   - Appui long sur une carte (`onLongPress`) → la carte se « soulève » et suit le doigt.
 *   - Les autres cartes se réorganisent en douceur (LayoutAnimation) pour faire de la place.
 *   - Au relâcher, l'ordre est validé et `onReorder` est appelé.
 *
 * Les cartes sont positionnées en absolu ; seule la carte active porte une valeur
 * Animated pour son `top` (suivi du doigt), les autres ont un `top` numérique animé
 * par LayoutAnimation à chaque changement d'ordre.
 */
export default function DraggableList<T>({
  data,
  keyExtractor,
  renderItem,
  onItemPress,
  onReorder,
  onDragStateChange,
}: {
  data: T[];
  keyExtractor: (item: T) => string;
  /** Rendu visuel d'une carte (sans gestion du tap : géré par le composant). */
  renderItem: (item: T, isActive: boolean) => React.ReactNode;
  onItemPress?: (item: T) => void;
  onReorder: (next: T[]) => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const [order, setOrder] = useState<T[]>(data);
  const orderRef = useRef(order);
  orderRef.current = order;
  const draggingRef = useRef(false);

  // Re-synchroniser depuis le parent (ex. refresh) tant qu'on ne drague pas.
  useEffect(() => {
    if (!draggingRef.current) {
      setOrder(data);
      orderRef.current = data;
    }
  }, [data]);

  const heights = useRef<Record<string, number>>({});
  const [, setTick] = useState(0); // force le recalcul des positions après mesure

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const topAnim = useRef(new Animated.Value(0)).current; // top absolu de la carte active
  const baseTop = useRef(0); // top du slot au moment de la prise

  const getHeight = (k: string) => (heights.current[k] ?? DEFAULT_H) + GAP;

  const computeTops = useCallback(() => {
    const map: Record<string, number> = {};
    let y = 0;
    for (const it of orderRef.current) {
      const k = keyExtractor(it);
      map[k] = y;
      y += getHeight(k);
    }
    return { map, total: y };
  }, [keyExtractor]);

  const { map: tops, total } = computeTops();

  const indexOfKey = (key: string) =>
    orderRef.current.findIndex((it) => keyExtractor(it) === key);

  const activate = (key: string) => {
    activeKeyRef.current = key;
    draggingRef.current = true;
    baseTop.current = computeTops().map[key] ?? 0;
    topAnim.setValue(baseTop.current);
    setActiveKey(key);
    hapticSelection();
    onDragStateChange?.(true);
  };

  const handleMove = (dy: number) => {
    const key = activeKeyRef.current;
    if (!key) return;
    const curTop = baseTop.current + dy;
    topAnim.setValue(curTop);

    // Index cible : on compte les cartes dont le milieu est au-dessus du centre actif.
    const center = curTop + getHeight(key) / 2;
    let acc = 0;
    let target = 0;
    for (let i = 0; i < orderRef.current.length; i++) {
      const h = getHeight(keyExtractor(orderRef.current[i]));
      if (center > acc + h / 2) target = i;
      acc += h;
    }

    const from = indexOfKey(key);
    if (from >= 0 && target !== from) {
      const next = [...orderRef.current];
      const [moved] = next.splice(from, 1);
      next.splice(target, 0, moved);
      orderRef.current = next;
      LayoutAnimation.configureNext(
        LayoutAnimation.create(160, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity)
      );
      setOrder(next);
    }
  };

  const endDrag = () => {
    const key = activeKeyRef.current;
    if (!key) return;
    const finalTop = computeTops().map[key] ?? baseTop.current;
    Animated.spring(topAnim, {
      toValue: finalTop,
      useNativeDriver: false,
      speed: 20,
      bounciness: 0,
    }).start(() => {
      activeKeyRef.current = null;
      draggingRef.current = false;
      setActiveKey(null);
      onDragStateChange?.(false);
      onReorder(orderRef.current);
    });
  };

  return (
    <View style={{ height: total }}>
      {order.map((item) => {
        const key = keyExtractor(item);
        const isActive = key === activeKey;
        return (
          <DraggableRow
            key={key}
            isActive={isActive}
            topValue={isActive ? topAnim : tops[key] ?? 0}
            onMeasure={(h) => {
              if (heights.current[key] !== h) {
                heights.current[key] = h;
                setTick((t) => t + 1);
              }
            }}
            onActivate={() => activate(key)}
            onPress={() => onItemPress?.(item)}
            onMove={handleMove}
            onEnd={endDrag}
          >
            {renderItem(item, isActive)}
          </DraggableRow>
        );
      })}
    </View>
  );
}

/** Une ligne : positionnée en absolu, gère tap (onPress) / appui long (drag). */
function DraggableRow({
  isActive,
  topValue,
  onMeasure,
  onActivate,
  onPress,
  onMove,
  onEnd,
  children,
}: {
  isActive: boolean;
  topValue: Animated.Value | number;
  onMeasure: (h: number) => void;
  onActivate: () => void;
  onPress: () => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
  children: React.ReactNode;
}) {
  // Ref lue par le PanResponder pour ne capturer le geste QUE lorsque la ligne est active.
  const activeRef = useRef(isActive);
  activeRef.current = isActive;

  const pan = useRef(
    PanResponder.create({
      // Ne pas voler le touch initial → laisse passer tap (onPress) et scroll.
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,
      // Une fois l'appui long déclenché (isActive), on capture les mouvements.
      onMoveShouldSetPanResponderCapture: () => activeRef.current,
      onMoveShouldSetPanResponder: () => activeRef.current,
      onPanResponderMove: (_e, g) => onMove(g.dy),
      onPanResponderRelease: () => onEnd(),
      onPanResponderTerminate: () => onEnd(),
    })
  ).current;

  return (
    <Animated.View
      onLayout={(e) => onMeasure(e.nativeEvent.layout.height)}
      style={[
        styles.row,
        { top: topValue },
        isActive && styles.rowActive,
      ]}
      {...pan.panHandlers}
    >
      <Pressable onPress={onPress} onLongPress={onActivate} delayLongPress={220}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  rowActive: {
    zIndex: 20,
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    transform: [{ scale: 1.03 }],
  },
});

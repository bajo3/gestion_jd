import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { color, motion } from "@/theme";

const native = Platform.OS !== "web";

/** true si el sistema pide menos movimiento: las animaciones se saltean. */
export function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce);
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

/** Entra subiendo apenas y apareciendo. delay sirve para escalonar listas. */
export function FadeIn({
  children,
  delay = 0,
  from = 14,
  style,
}: {
  children: ReactNode;
  delay?: number;
  from?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduce = useReducedMotion();
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) {
      value.setValue(1);
      return;
    }
    const anim = Animated.timing(value, { toValue: 1, duration: motion.slow, delay, easing: Easing.out(Easing.cubic), useNativeDriver: native });
    anim.start();
    return () => anim.stop();
  }, [value, delay, reduce]);
  return (
    <Animated.View style={[style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Rayita roja del logo, debajo de los titulos grandes. */
export function BrandMark({ width = 28, style }: { width?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width, height: 3, borderRadius: 2, backgroundColor: color.brand }, style]} />;
}

/** "Late" una vez cuando cambia key (corazon de favoritos). */
export function Pop({ trigger, children }: { trigger: unknown; children: ReactNode }) {
  const reduce = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (reduce) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: 1.28, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: native }),
      Animated.spring(scale, { toValue: 1, friction: 4, tension: 160, useNativeDriver: native }),
    ]).start();
  }, [trigger, reduce, scale]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** Pantalla de carga con el logo de la agencia. */
export function BrandSplash() {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(value, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [value]);
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.bg }}>
      <Animated.View style={{ opacity: value, transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
        <Image source={require("../../assets/logo-dark.png")} style={{ width: 220, height: 64 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
      </Animated.View>
    </View>
  );
}

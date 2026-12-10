import { useEffect, useId, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import type { ServiceStatus } from "@/lib/reminders";
import { color, font, type } from "@/theme";
import { useReducedMotion } from "./motion";
import { miles } from "@/lib/format";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const TONES: Record<ServiceStatus["level"], [string, string]> = {
  ok: ["#3FAF7B", "#9BE7C0"],
  pronto: ["#D99A2B", "#F5D58E"],
  vencido: ["#D94848", "#F7A3A3"],
};

/** Lo que va en el centro: los km o el tiempo que faltan, lo que este mas cerca. */
function centerText(status: ServiceStatus): { value: string; unit: string } {
  if (status.level === "vencido") return { value: "¡Ya!", unit: "toca service" };
  if (status.by === "km" && status.kmLeft !== null) {
    return { value: miles(status.kmLeft), unit: "km" };
  }
  if (status.days > 60) {
    const months = Math.round(status.days / 30.44);
    return { value: String(months), unit: months === 1 ? "mes" : "meses" };
  }
  return { value: String(Math.max(status.days, 0)), unit: status.days === 1 ? "día" : "días" };
}

/** Anillo del proximo service: se llena con lo que queda del intervalo y se anima al entrar. */
export function ServiceRing({ status, size = 128 }: { status: ServiceStatus; size?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduce = useReducedMotion();
  const stroke = 11;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const remaining = status.level === "vencido" ? 1 : Math.max(0.04, 1 - status.progress);
  const value = useRef(new Animated.Value(reduce ? remaining : 0)).current;

  useEffect(() => {
    if (reduce) {
      value.setValue(remaining);
      return;
    }
    const anim = Animated.timing(value, { toValue: remaining, duration: 1100, delay: 220, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    anim.start();
    return () => anim.stop();
  }, [remaining, reduce, value]);

  const [from, to] = TONES[status.level];
  const center = centerText(status);
  const big = center.value.length > 5 ? size * 0.2 : size * 0.25;

  return (
    <View style={{ width: size, height: size }} accessibilityRole="progressbar" accessibilityLabel={`${status.title}: ${status.detail}`}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        <Defs>
          <LinearGradient id={`ring${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.line} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#ring${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={value.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] })}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text style={{ fontFamily: font.displayHeavy, fontSize: big, lineHeight: big * 1.08, color: color.text }} maxFontSizeMultiplier={1.1}>
          {center.value}
        </Text>
        <Text style={[type.caption, { color: color.textMuted }]} maxFontSizeMultiplier={1.2}>{center.unit}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
});

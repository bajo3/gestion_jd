import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space, type } from "@/theme";

type Tone = "default" | "danger";
type Message = { id: number; text: string; tone: Tone };

let next = 0;
const listeners = new Set<(m: Message) => void>();

/** Aviso corto abajo de la pantalla (se va solo). */
export function toast(text: string, tone: Tone = "default") {
  const message = { id: ++next, text, tone };
  listeners.forEach((fn) => fn(message));
  AccessibilityInfo.announceForAccessibility?.(text);
}

export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState<Message | null>(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const fn = (m: Message) => setMessage(m);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: 180, useNativeDriver: true }).start(() => setMessage(null));
    }, 2600);
    return () => clearTimeout(timer);
  }, [message, anim]);

  if (!message) return null;
  const danger = message.tone === "danger";
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: insets.bottom + 72 }]}>
      <Animated.View
        style={[
          styles.toast,
          { opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
        ]}
      >
        <Ionicons name={danger ? "alert-circle" : "checkmark-circle"} size={18} color={danger ? color.danger : color.success} />
        <Text style={[type.label, { color: color.text, flexShrink: 1 }]}>{message.text}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: space.xl, right: space.xl, alignItems: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    backgroundColor: color.elevated,
    borderColor: color.line,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    maxWidth: 420,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});

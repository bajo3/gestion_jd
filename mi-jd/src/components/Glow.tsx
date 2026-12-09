import { useId } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";

/** Resplandor suave (degradado radial) para fondos de tarjetas destacadas. */
export function Glow({ size = 320, colorHex = "#EC1853", opacity = 0.32, style }: { size?: number; colorHex?: string; opacity?: number; style?: StyleProp<ViewStyle> }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width={size} height={size} style={[styles.base, style]} pointerEvents="none">
      <Defs>
        <RadialGradient id={`glow${id}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={colorHex} stopOpacity={opacity} />
          <Stop offset="0.55" stopColor={colorHex} stopOpacity={opacity * 0.35} />
          <Stop offset="1" stopColor={colorHex} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width={size} height={size} fill={`url(#glow${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({ base: { position: "absolute" } });

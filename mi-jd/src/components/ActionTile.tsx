import { StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space } from "@/theme";
import { PressScale } from "./motion";
import { T, type IconName } from "./ui";

/** Acceso cuadrado: icono arriba y texto abajo. Van de a tres o cuatro por fila. */
export function ActionTile({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <PressScale label={title} onPress={onPress} scaleTo={0.95} style={styles.tile}>
        <Ionicons name={icon} size={22} color={color.accent} />
        <T variant="caption" numberOfLines={2} style={{ minHeight: 36 }}>{title}</T>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.md, paddingBottom: space.sm, gap: space.md },
});

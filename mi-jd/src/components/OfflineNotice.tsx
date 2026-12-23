import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { savedAt } from "@/lib/format";
import { color, radius, space } from "@/theme";
import { T } from "./ui";

/** Sin señal: avisa de cuándo es lo que se ve y deja reintentar. Con conexión no ocupa lugar. */
export function OfflineNotice() {
  const { offlineSince, loading, refresh } = useSession();
  if (!offlineSince) return null;
  return (
    <Pressable
      onPress={() => void refresh()}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={`Sin conexión. Datos ${savedAt(offlineSince)}. Tocá para reintentar.`}
      style={({ pressed }) => [styles.box, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name="cloud-offline-outline" size={20} color={color.textMuted} />
      <View style={{ flex: 1 }}>
        <T variant="label">Sin conexión</T>
        <T variant="caption" tone="muted">{`Estás viendo los datos ${savedAt(offlineSince)}.`}</T>
      </View>
      {loading ? <ActivityIndicator size="small" color={color.textMuted} /> : <T variant="label" tone="accent">Reintentar</T>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: color.elevated },
});

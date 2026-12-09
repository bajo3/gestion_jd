import { Platform, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { color, radius, space } from "@/theme";
import { IconButton, Sheet, SheetOption, T, type IconName } from "./ui";
import { Photo } from "./Photo";

/** Casillero de foto: vacio invita a sacarla (con la guia de que foto va), lleno la muestra. */
export function PhotoSlot({
  uri,
  label,
  icon = "camera-outline",
  onAdd,
  onRemove,
  size,
}: {
  uri?: string | null;
  label: string;
  icon?: IconName;
  onAdd: () => void;
  onRemove: () => void;
  size: number;
}) {
  if (uri) {
    return (
      <View style={{ width: size, gap: 6 }}>
        <View style={{ width: size, height: size * 0.78, borderRadius: radius.md, overflow: "hidden" }}>
          <Photo uri={uri} style={StyleSheet.absoluteFill} />
          <View style={{ position: "absolute", top: 4, right: 4 }}>
            <IconButton icon="close" label={`Sacar foto ${label}`} variant="glass" size={30} onPress={onRemove} />
          </View>
        </View>
        <T variant="caption" tone="muted" numberOfLines={1}>{label}</T>
      </View>
    );
  }
  return (
    <View style={{ width: size, gap: 6 }}>
      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        accessibilityLabel={`Agregar foto: ${label}`}
        style={({ pressed }) => [styles.empty, { width: size, height: size * 0.78 }, pressed && { backgroundColor: color.elevated }]}
      >
        <Ionicons name={icon} size={22} color={color.textMuted} />
        <Ionicons name="add-circle" size={16} color={color.text} style={styles.plus} />
      </Pressable>
      <T variant="caption" tone="faint" numberOfLines={1}>{label}</T>
    </View>
  );
}

/** Elegir de donde sale la foto. En la web solo hay galeria. */
export function PhotoSourceSheet({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (source: "camera" | "library") => void;
}) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Agregar foto">
      {Platform.OS !== "web" ? <SheetOption icon="camera-outline" label="Sacar foto" onPress={() => onPick("camera")} /> : null}
      <SheetOption icon="images-outline" label="Elegir de la galería" onPress={() => onPick("library")} />
      <View style={{ height: space.sm }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  empty: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: color.line,
    backgroundColor: color.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  plus: { position: "absolute", right: 8, bottom: 8 },
});

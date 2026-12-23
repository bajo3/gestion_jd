import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { pickPhoto } from "@/lib/photos";
import { useSession } from "@/lib/session";
import type { Vehicle } from "@/lib/types";
import { color, radius, space } from "@/theme";
import { IconButton, Sheet, SheetOption, T } from "./ui";
import { Photo } from "./Photo";
import { toast } from "./Toast";

/** Poner, cambiar o sacar la foto del auto. sheet va al final de la pantalla. */
export function useCarPhoto(vehicle: Vehicle | null) {
  const { patchMe, refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(source: "camera" | "library" | null) {
    if (!vehicle) return;
    setOpen(false);
    setBusy(true);
    try {
      const foto = source ? await pickPhoto(source) : null;
      if (source && !foto) return;
      await api.setCarPhoto(vehicle.id, foto);
      // Se ve la que eligió mientras llega el link nuevo del servidor.
      patchMe((m) => ({ ...m, vehicles: m.vehicles.map((v) => (v.id === vehicle.id ? { ...v, photo_url: foto, photo_key: null } : v)) }));
      haptic.success();
      toast(foto ? "Quedó la foto de tu auto." : "Sacamos la foto.");
      void refresh();
    } catch (err) {
      haptic.error();
      toast(err instanceof Error ? err.message : "No se pudo guardar la foto.", "danger");
    } finally {
      setBusy(false);
    }
  }

  const sheet = (
    <Sheet visible={open} onClose={() => setOpen(false)} title="Foto de tu auto">
      <SheetOption icon="camera-outline" label="Sacar foto" onPress={() => void save("camera")} />
      <SheetOption icon="images-outline" label="Elegir de la galería" onPress={() => void save("library")} />
      {vehicle?.photo_url ? <SheetOption icon="trash-outline" label="Sacar la que está" onPress={() => void save(null)} /> : null}
      <View style={{ height: space.sm }} />
    </Sheet>
  );

  return { choose: () => setOpen(true), busy, sheet };
}

/** Foto grande de Mi auto; sin foto, invita a ponerla. */
export function CarPhoto({ vehicle, onChange, onView, busy }: { vehicle: Vehicle; onChange: () => void; onView: () => void; busy: boolean }) {
  if (!vehicle.photo_url) {
    return (
      <Pressable onPress={onChange} disabled={busy} accessibilityRole="button" accessibilityLabel="Poner una foto de tu auto" style={({ pressed }) => [styles.empty, pressed && { backgroundColor: color.elevated }]}>
        {busy ? <ActivityIndicator color={color.textMuted} /> : <Ionicons name="camera-outline" size={24} color={color.accent} />}
        <View style={{ flex: 1 }}>
          <T variant="bodyStrong">{busy ? "Subiendo la foto…" : "Ponele una foto a tu auto"}</T>
          <T variant="caption" tone="muted">La vas a ver acá y en Inicio.</T>
        </View>
      </Pressable>
    );
  }
  return (
    <View style={styles.photo}>
      <Pressable onPress={onView} accessibilityRole="imagebutton" accessibilityLabel="Ver la foto de tu auto" style={StyleSheet.absoluteFill}>
        <Photo uri={vehicle.photo_url} cacheKey={vehicle.photo_key} style={StyleSheet.absoluteFill} priority="high" />
      </Pressable>
      <View style={styles.edit}>
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={color.text} />
          </View>
        ) : (
          <IconButton icon="camera-outline" label="Cambiar la foto" variant="glass" size={40} onPress={onChange} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.lg,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  photo: { width: "100%", aspectRatio: 16 / 9, borderRadius: radius.lg, overflow: "hidden", backgroundColor: color.elevated },
  edit: { position: "absolute", right: space.sm, bottom: space.sm },
  busy: { width: 40, height: 40, borderRadius: 20, backgroundColor: color.scrim, alignItems: "center", justifyContent: "center" },
});

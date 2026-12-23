import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { catalogTitle, photosOf, useCatalog } from "@/lib/catalog";
import { useCompare } from "@/lib/lists";
import { color, radius, space } from "@/theme";
import { FadeIn } from "./motion";
import { Photo } from "./Photo";
import { Button, IconButton, Row, T } from "./ui";

/** Barra flotante con las unidades elegidas para comparar. */
export function CompareBar({ bottom = space.md }: { bottom?: number }) {
  const { items } = useCatalog();
  const { ids, clear } = useCompare();
  const units = ids.map((id) => items.find((i) => i.id === id)).filter((i) => i !== undefined);
  if (!units.length) return null;
  return (
    <FadeIn style={[styles.bar, { bottom }]}>
      <Row gap={0}>
        {units.map((u, i) => (
          <View key={u.id} style={[styles.thumb, i > 0 && { marginLeft: -14 }]}>
            <Photo uri={photosOf(u)[0]} style={StyleSheet.absoluteFill} />
          </View>
        ))}
      </Row>
      <View style={{ flex: 1 }}>
        {units.length === 1 ? (
          <>
            <T variant="label" numberOfLines={1}>{catalogTitle(units[0])}</T>
            <T variant="caption" tone="muted" numberOfLines={1}>Sumá otra unidad</T>
          </>
        ) : null}
      </View>
      {units.length > 1 ? <Button size="md" title={`Comparar ${units.length}`} onPress={() => router.push("/comparar")} /> : null}
      <IconButton icon="close" label="Vaciar comparación" variant="plain" size={36} onPress={clear} />
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: space.md,
    right: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.sm,
    paddingLeft: space.md,
    borderRadius: radius.lg,
    backgroundColor: color.elevated,
    borderWidth: 1,
    borderColor: color.line,
  },
  thumb: { width: 44, height: 44, borderRadius: radius.sm, overflow: "hidden", borderWidth: 2, borderColor: color.elevated },
});

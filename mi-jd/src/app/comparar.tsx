import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { catalogTitle, photosOf, prices, referencePrice, useCatalog } from "@/lib/catalog";
import { mixedCurrencies } from "@/lib/filters";
import { useCompare } from "@/lib/lists";
import { colorText, engineText, fuelText, gearboxText, isZeroKm, kmText, kmValue, paperwork, tractionText, versionLabel, yearValue } from "@/lib/units";
import type { CatalogItem } from "@/lib/types";
import { Photo } from "@/components/Photo";
import { Button, EmptyState, IconButton, Screen, Surface, T } from "@/components/ui";
import { color, radius, space } from "@/theme";

type RowSpec = { label: string; value: (i: CatalogItem) => string; score?: (i: CatalogItem) => number | null };

/** score: gana el número más bajo, y solo se marca si hay un único ganador. */
const ROWS: RowSpec[] = [
  { label: "Año", value: (i) => String(yearValue(i) ?? (isZeroKm(i) ? "0 km" : "")), score: (i) => { const y = yearValue(i); return y ? -y : null; } },
  { label: "Kilómetros", value: kmText, score: (i) => (isZeroKm(i) ? 0 : kmValue(i)) },
  { label: "Versión", value: versionLabel },
  { label: "Motor", value: (i) => engineText(i.displacement) },
  { label: "Combustible", value: (i) => fuelText(i.fuel) },
  { label: "Caja", value: (i) => gearboxText(i.gearbox) },
  { label: "Tracción", value: tractionText },
  { label: "Color", value: (i) => colorText(i.color) },
  { label: "Entrega y papeles", value: paperwork },
];

function winner(units: CatalogItem[], score: RowSpec["score"]) {
  if (!score || units.length < 2) return -1;
  const values = units.map(score);
  const known = values.filter((v) => v !== null);
  if (known.length < 2) return -1;
  const best = Math.min(...known);
  return known.filter((v) => v === best).length === 1 ? values.indexOf(best) : -1;
}

export default function Comparar() {
  const { items, loading } = useCatalog();
  const { ids, max, toggle } = useCompare();
  const units = ids.map((id) => items.find((i) => i.id === id)).filter((i) => i !== undefined);

  if (!units.length) {
    return (
      <Screen edges={[]} contentStyle={{ flexGrow: 1, justifyContent: "center" }}>
        {loading ? null : (
          <EmptyState icon="git-compare-outline" title="No elegiste unidades para comparar" text="Tocá Comparar en las que te interesen: podés poner hasta tres lado a lado." action="Ir al catálogo" onAction={() => router.navigate("/(tabs)/catalogo")} />
        )}
      </Screen>
    );
  }

  const cheapest = mixedCurrencies(units) ? -1 : winner(units, referencePrice);
  const rows = ROWS.map((r) => ({ ...r, values: units.map(r.value), best: winner(units, r.score) })).filter((r) => r.values.some(Boolean));

  return (
    <Screen edges={["bottom"]}>
      <View style={styles.cols}>
        {units.map((u, index) => {
          const price = prices(u);
          return (
            <View key={u.id} style={styles.col}>
              <Pressable onPress={() => router.push({ pathname: "/unidad/[id]", params: { id: u.id } })} accessibilityRole="button" accessibilityLabel={`Ver ${catalogTitle(u)}`} style={{ gap: space.sm }}>
                <Photo uri={photosOf(u)[0]} style={styles.photo} />
                <T variant="label" numberOfLines={2} style={{ minHeight: 40 }}>{catalogTitle(u)}</T>
                <View>
                  <T variant="bodyStrong" tone={index === cheapest ? "success" : "default"} style={units.length === 3 && { fontSize: 14 }}>{price.main}</T>
                  {price.mainLabel ? <T variant="caption" tone="faint">{index === cheapest ? "El más barato" : price.mainLabel}</T> : null}
                </View>
              </Pressable>
              <View style={styles.remove}>
                <IconButton icon="close" label={`Sacar ${catalogTitle(u)}`} variant="glass" size={30} onPress={() => toggle(u.id)} />
              </View>
            </View>
          );
        })}
        {units.length < 2 ? (
          <Pressable onPress={() => router.navigate("/(tabs)/catalogo")} accessibilityRole="button" accessibilityLabel="Sumar otra unidad" style={[styles.col, styles.add]}>
            <Ionicons name="add" size={26} color={color.textMuted} />
            <T variant="caption" tone="muted" center>Sumá otra unidad</T>
          </Pressable>
        ) : null}
      </View>

      <Surface style={{ padding: 0, gap: 0 }}>
        {rows.map((r, i) => (
          <View key={r.label} style={[styles.row, i > 0 && styles.divider]}>
            <T variant="caption" tone="faint">{r.label}</T>
            <View style={styles.cols}>
              {r.values.map((v, j) => (
                <View key={units[j].id} style={[styles.col, styles.cell]}>
                  <T variant="label" tone={!v ? "faint" : j === r.best ? "success" : "default"}>{v || "Sin dato"}</T>
                  {j === r.best ? <Ionicons name="checkmark-circle" size={14} color={color.success} style={{ marginTop: 3 }} /> : null}
                </View>
              ))}
            </View>
          </View>
        ))}
      </Surface>

      {units.length >= 2 && units.length < max ? <Button variant="secondary" icon="add" title="Sumar otra unidad" onPress={() => router.navigate("/(tabs)/catalogo")} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cols: { flexDirection: "row", gap: space.md },
  col: { flex: 1, minWidth: 0 },
  photo: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.md },
  remove: { position: "absolute", top: 6, right: 6 },
  add: { borderWidth: 1, borderStyle: "dashed", borderColor: color.line, borderRadius: radius.md, alignItems: "center", justifyContent: "center", gap: space.xs, minHeight: 150 },
  row: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 4 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.line },
  cell: { flexDirection: "row", gap: 4 },
});

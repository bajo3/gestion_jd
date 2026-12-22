import { StyleSheet, View } from "react-native";
import { money, RECORD_ICONS, RECORD_LABELS } from "@/lib/format";
import { yearExpenses } from "@/lib/usage";
import type { Vehicle } from "@/lib/types";
import { color, radius, space } from "@/theme";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Row, Section, Surface, T } from "./ui";

/** Cuánto gastó en el auto en el último año, por tipo. No aparece si no cargó ningún costo. */
export function Expenses({ vehicle }: { vehicle: Vehicle }) {
  const data = yearExpenses(vehicle);
  if (!data) return null;
  const top = data.byType[0].total;
  return (
    <Section title="Gastos del último año">
      <Surface style={{ padding: space.xl, gap: space.lg }}>
        <View>
          <T variant="price">{money(data.total)}</T>
          <T variant="caption" tone="muted">
            {`${data.count} ${data.count === 1 ? "registro" : "registros"} con costo cargado`}
          </T>
        </View>
        {data.byType.map((t) => (
          <View key={t.tipo} style={{ gap: 6 }}>
            <Row>
              <Ionicons name={RECORD_ICONS[t.tipo] ?? "document-text"} size={15} color={color.textMuted} />
              <T variant="label" style={{ flex: 1 }}>{RECORD_LABELS[t.tipo] ?? t.tipo}</T>
              <T variant="label">{money(t.total)}</T>
            </Row>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.max(3, (t.total / top) * 100)}%` }]} />
            </View>
          </View>
        ))}
      </Surface>
    </Section>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: radius.pill, backgroundColor: color.elevated, overflow: "hidden" },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: color.brand },
});

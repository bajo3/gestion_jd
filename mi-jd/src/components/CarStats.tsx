import { StyleSheet, View } from "react-native";
import { currentKm } from "@/lib/reminders";
import type { Vehicle } from "@/lib/types";
import { color, radius, space, type } from "@/theme";
import { T } from "./ui";
import { CountUp, FadeIn } from "./motion";

type Stat = { label: string; value: number; unit: string };

const DAY = 86400000;

function since(iso: string): Stat {
  const days = Math.max(0, Math.floor((Date.now() - new Date(`${iso.slice(0, 10)}T12:00:00`).getTime()) / DAY));
  if (days < 45) return { label: "CON VOS", value: days, unit: days === 1 ? "día" : "días" };
  const months = Math.round(days / 30.44);
  if (months < 24) return { label: "CON VOS", value: months, unit: months === 1 ? "mes" : "meses" };
  const years = Math.floor(months / 12);
  return { label: "CON VOS", value: years, unit: "años" };
}

/** "Tu auto en numeros": cuanto hace que lo tiene, cuanto anduvo y cuanto cargo en la libreta. */
export function CarStats({ vehicle }: { vehicle: Vehicle }) {
  const start = vehicle.delivered_at ?? vehicle.exit_date;
  const kmNow = currentKm(vehicle);
  const driven = kmNow !== null && vehicle.kilometers !== null && kmNow > vehicle.kilometers ? kmNow - vehicle.kilometers : null;
  const records = vehicle.records.length;
  const stats: Stat[] = [
    ...(start ? [since(start)] : []),
    ...(driven ? [{ label: "RECORRISTE", value: driven, unit: "km" }] : kmNow ? [{ label: "KILOMETRAJE", value: kmNow, unit: "km" }] : []),
    { label: "EN LA LIBRETA", value: records, unit: records === 1 ? "registro" : "registros" },
  ];
  return (
    <View style={styles.row}>
      {stats.map((stat, index) => (
        <FadeIn key={stat.label} delay={140 + index * 70} style={styles.tile}>
          <T variant="micro" tone="faint">{stat.label}</T>
          <CountUp value={stat.value} style={styles.value} />
          <T variant="caption" tone="muted">{stat.unit}</T>
        </FadeIn>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.sm },
  tile: {
    flex: 1,
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.lineSoft,
  },
  value: { ...type.title, fontSize: 24, lineHeight: 28, color: color.text },
});

import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { haptic } from "@/lib/haptics";
import { color, radius, space, type } from "@/theme";
import { Button, Notice, Row, Segmented, Sheet, T } from "./ui";

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const WEEKDAYS_LONG = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Proximos dias habiles (sin domingos), empezando manana. */
function nextDays(count: number) {
  const out: Date[] = [];
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  while (out.length < count) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) out.push(new Date(d));
  }
  return out;
}

type Slot = "mañana" | "tarde";

export function visitMessage(unit: string, day: Date, slot: Slot, testDrive: boolean) {
  const when = `el ${WEEKDAYS_LONG[day.getDay()]} ${day.getDate()}/${day.getMonth() + 1} por la ${slot}`;
  return `Quiero ir a ver el ${unit} ${when}${testDrive ? " y hacer un test drive" : ""}. ¿Me confirman el horario?`;
}

/** Hoja para pedir una visita (y test drive) a una unidad: dia, franja y listo. */
export function VisitSheet({
  visible,
  onClose,
  unit,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  unit: string;
  onSend: (mensaje: string) => Promise<void>;
}) {
  const days = useMemo(() => nextDays(8), []);
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<Slot>("tarde");
  const [testDrive, setTestDrive] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    setSending(true);
    setError("");
    try {
      await onSend(visitMessage(unit, days[day], slot, testDrive));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Agendá una visita">
      <View style={styles.body}>
        <T tone="muted">Elegí cuándo te queda cómodo. Un vendedor te confirma el horario.</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }} style={{ marginHorizontal: -space.xl }}>
          <View style={{ width: space.xl - space.sm }} />
          {days.map((d, index) => {
            const active = index === day;
            return (
              <Pressable
                key={d.toISOString()}
                onPress={() => {
                  haptic.select();
                  setDay(index);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${WEEKDAYS_LONG[d.getDay()]} ${d.getDate()}`}
                style={[styles.day, active && styles.dayActive]}
              >
                <Text style={[type.micro, { color: active ? color.onBrand : color.textFaint }]}>{WEEKDAYS[d.getDay()].toUpperCase()}</Text>
                <Text style={[type.title, { color: active ? color.onBrand : color.text }]}>{d.getDate()}</Text>
                <Text style={[type.caption, { color: active ? color.onBrand : color.textMuted }]}>{MONTHS[d.getMonth()]}</Text>
              </Pressable>
            );
          })}
          <View style={{ width: space.xl - space.sm }} />
        </ScrollView>
        <Segmented
          options={[
            { value: "mañana", label: "Mañana" },
            { value: "tarde", label: "Tarde" },
          ]}
          value={slot}
          onChange={setSlot}
        />
        <Row style={styles.toggle}>
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong">Quiero manejarla</T>
            <T variant="caption" tone="muted">Te la preparamos para un test drive</T>
          </View>
          <Switch
            value={testDrive}
            onValueChange={(next) => {
              haptic.select();
              setTestDrive(next);
            }}
            trackColor={{ true: color.brand, false: color.line }}
            thumbColor={color.onBrand}
            accessibilityLabel="Quiero hacer un test drive"
          />
        </Row>
        <Notice>{error}</Notice>
        <Button title="Pedir visita" icon="calendar-outline" loading={sending} onPress={() => void send()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.lg },
  day: {
    width: 64,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    alignItems: "center",
    backgroundColor: color.elevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.line,
  },
  dayActive: { backgroundColor: color.brand, borderColor: color.brand },
  toggle: { alignItems: "center", backgroundColor: color.elevated, borderRadius: radius.lg, padding: space.lg },
});

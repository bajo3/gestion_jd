import { router } from "expo-router";
import { Text, View } from "react-native";
import type { Reminder } from "@/lib/reminders";
import { Button, Card, colors } from "./ui";

const LEVEL_COLOR = { vencido: colors.danger, pronto: colors.warn, info: colors.info };

export function ReminderCard({ reminder }: { reminder: Reminder }) {
  return (
    <Card style={{ borderLeftWidth: 4, borderLeftColor: LEVEL_COLOR[reminder.level] }}>
      <Text style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}>{reminder.title}</Text>
      <Text style={{ color: colors.muted }}>{reminder.detail}</Text>
      {reminder.action ? (
        <View style={{ marginTop: 4 }}>
          <Button
            variant="secondary"
            title={reminder.action === "km" ? "Cargar kilómetros" : "Ya lo hice: cargar service"}
            onPress={() => router.push({ pathname: "/registro", params: { vehicleId: reminder.vehicleId, tipo: reminder.action === "km" ? "km" : "service" } })}
          />
        </View>
      ) : null}
    </Card>
  );
}

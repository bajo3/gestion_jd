import { Text, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { remindersFor, currentKm } from "@/lib/reminders";
import { date, km, REQUEST_LABELS, STATE_LABELS, vehicleName } from "@/lib/format";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { ReminderCard } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { Badge, Button, Card, Empty, ErrorText, H2, P, Row, Screen, Title, colors } from "@/components/ui";

export default function Inicio() {
  const { me, vehicle, loading, error, refresh } = useSession();
  const firstName = me?.client?.nombre?.split(/\s+/)[0] ?? "";
  const reminders = vehicle ? remindersFor(vehicle).filter((r) => r.level !== "info" || r.action === "km") : [];
  const open = (me?.requests ?? []).filter((r) => r.estado === "nueva" || r.estado === "en_curso");
  const answered = (me?.requests ?? []).filter((r) => r.estado === "resuelta" && r.respuesta).slice(0, 2);

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <Title>{firstName ? `Hola, ${firstName}` : "Hola"}</Title>
      <ErrorText>{error}</ErrorText>
      <VehiclePicker />

      {vehicle ? (
        <Card onPress={() => router.navigate("/(tabs)/auto")}>
          <Text style={{ color: colors.muted, fontSize: 13, fontWeight: "600" }}>TU AUTO</Text>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>{vehicleName(vehicle)}</Text>
          <Row>
            {vehicle.license_plate ? <Badge label={vehicle.license_plate} color={colors.text} /> : null}
            {currentKm(vehicle) ? <P muted>{km(currentKm(vehicle))}</P> : null}
            {vehicle.delivered_at ? <P muted>· Entregado el {date(vehicle.delivered_at)}</P> : null}
          </Row>
        </Card>
      ) : me ? (
        <Empty>Todavía no hay autos asociados a tu cuenta. Si ya retiraste el tuyo, avisale a la agencia.</Empty>
      ) : null}

      {reminders.map((r) => <ReminderCard key={r.id} reminder={r} />)}

      {answered.length ? (
        <View style={{ gap: 10 }}>
          <H2>Respuestas de la agencia</H2>
          {answered.map((r) => (
            <Card key={r.id} onPress={() => router.navigate("/(tabs)/consultas")}>
              <P muted>{REQUEST_LABELS[r.tipo]}</P>
              <P>{r.respuesta}</P>
            </Card>
          ))}
        </View>
      ) : null}

      {open.length ? (
        <Card onPress={() => router.navigate("/(tabs)/consultas")}>
          <H2>Consultas abiertas</H2>
          {open.slice(0, 3).map((r) => (
            <P key={r.id} muted>
              {REQUEST_LABELS[r.tipo]} · {STATE_LABELS[r.estado]} · {date(r.created_at)}
            </P>
          ))}
        </Card>
      ) : null}

      <View style={{ gap: 10 }}>
        <H2>¿Qué necesitás?</H2>
        <Button variant="secondary" title="Cotizar mi auto (tasación)" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <Button variant="secondary" title="Consulta de postventa" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
        {canWhatsApp() ? (
          <Button
            title="Escribirle a la agencia por WhatsApp"
            onPress={() => void openWhatsApp(`Hola, soy ${me?.client?.nombre ?? ""}${vehicle ? ` (${vehicleName(vehicle)}${vehicle.license_plate ? ` ${vehicle.license_plate}` : ""})` : ""}. Les escribo desde Mi JD.`)}
          />
        ) : null}
      </View>
    </Screen>
  );
}

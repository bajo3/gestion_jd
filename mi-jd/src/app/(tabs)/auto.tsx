import { useState } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor } from "@/lib/reminders";
import { date, km, money, RECORD_LABELS, vehicleName } from "@/lib/format";
import { shareServiceBookPdf } from "@/lib/pdf";
import { ReminderCard } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { Badge, Button, Card, Empty, ErrorText, H2, P, Row, Screen, Title, colors } from "@/components/ui";

function Info({ label, value }: { label: string; value?: string | number | null }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
      <Text style={{ color: colors.muted }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: "600", flexShrink: 1, textAlign: "right" }}>{value}</Text>
    </View>
  );
}

export default function MiAuto() {
  const { me, vehicle, loading, refresh } = useSession();
  const [pdfError, setPdfError] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);

  if (!vehicle) {
    return (
      <Screen refreshing={loading} onRefresh={() => void refresh()}>
        <Title>Mi auto</Title>
        <Empty>Todavía no hay autos asociados a tu cuenta.</Empty>
      </Screen>
    );
  }

  const reminders = remindersFor(vehicle);

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <Title>{vehicleName(vehicle)}</Title>
      <VehiclePicker />
      <Card>
        <Info label="Patente" value={vehicle.license_plate} />
        <Info label="Kilometraje" value={km(currentKm(vehicle))} />
        <Info label="Color" value={vehicle.color} />
        <Info label="Chasis (VIN)" value={vehicle.vin} />
        <Info label="Entrega" value={date(vehicle.delivered_at)} />
        {vehicle.has_credit ? <Info label="Crédito" value={vehicle.credit_installments_text || `${vehicle.credit_total_installments ?? ""} cuotas`} /> : null}
        {vehicle.has_credit && vehicle.credit_due_day ? <Info label="Vencimiento de cuota" value={`día ${vehicle.credit_due_day} de cada mes`} /> : null}
      </Card>

      <Row>
        <Button title="Cargar service" style={{ flex: 1 }} onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })} />
        <Button title="Cargar km" variant="secondary" style={{ flex: 1 }} onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })} />
      </Row>

      {reminders.length ? <H2>Recordatorios</H2> : null}
      {reminders.map((r) => <ReminderCard key={r.id} reminder={r} />)}

      <Row style={{ justifyContent: "space-between" }}>
        <H2>Libreta</H2>
        <Pressable
          disabled={pdfLoading}
          onPress={() => {
            setPdfLoading(true);
            setPdfError("");
            shareServiceBookPdf(vehicle, me?.client?.nombre ?? "")
              .catch((err: unknown) => setPdfError(err instanceof Error ? err.message : "No se pudo generar el PDF."))
              .finally(() => setPdfLoading(false));
          }}
        >
          <Text style={{ color: colors.info, fontWeight: "700" }}>{pdfLoading ? "Generando…" : "Descargar PDF"}</Text>
        </Pressable>
      </Row>
      <ErrorText>{pdfError}</ErrorText>
      {vehicle.records.length ? (
        vehicle.records.map((r) => (
          <Card key={r.id}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}>{RECORD_LABELS[r.tipo] ?? r.tipo}</Text>
              <Text style={{ color: colors.muted }}>{date(r.fecha)}</Text>
            </Row>
            {r.kilometros !== null ? <P muted>{km(r.kilometros)}</P> : null}
            {r.descripcion ? <P>{r.descripcion}</P> : null}
            <Row>
              {r.taller ? <P muted>{r.taller}</P> : null}
              {r.costo ? <P muted>· {money(r.costo)}</P> : null}
              {r.vencimiento ? <P muted>Vence {date(r.vencimiento)}</P> : null}
              {r.source === "agencia" ? <Badge label="Agencia" /> : null}
            </Row>
            {r.photo_url ? (
              <Pressable onPress={() => void Linking.openURL(r.photo_url!)}>
                <Image source={{ uri: r.photo_url }} style={{ width: 96, height: 96, borderRadius: 10 }} />
              </Pressable>
            ) : null}
          </Card>
        ))
      ) : (
        <Empty>Cargá acá los services, reparaciones y kilómetros. Así te avisamos a tiempo y el día que lo vendas tenés todo el historial.</Empty>
      )}

      {vehicle.documents.length ? <H2>Documentación</H2> : null}
      {vehicle.documents.map((d) => (
        <Card key={d.id} onPress={d.file_url ? () => void Linking.openURL(d.file_url!) : undefined}>
          <Text style={{ color: colors.text, fontWeight: "600" }}>{d.file_name}</Text>
          <P muted>{date(d.created_at)}</P>
        </Card>
      ))}
    </Screen>
  );
}

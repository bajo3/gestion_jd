import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { currentKm, remindersFor } from "@/lib/reminders";
import { dateShort, km, money, RECORD_ICONS, RECORD_LABELS, vehicleName } from "@/lib/format";
import { shareServiceBookPdf } from "@/lib/pdf";
import type { ServiceRecord, Vehicle } from "@/lib/types";
import { CarPhoto, useCarPhoto } from "@/components/CarPhoto";
import { CarStats } from "@/components/CarStats";
import { OfflineNotice } from "@/components/OfflineNotice";
import { ReminderCard } from "@/components/ReminderCard";
import { VehiclePicker } from "@/components/VehiclePicker";
import { Expenses } from "@/components/Expenses";
import { ServiceProgress } from "@/components/ServiceProgress";
import { Plate } from "@/components/Plate";
import { Photo } from "@/components/Photo";
import { PhotoViewer } from "@/components/Gallery";
import { Button, EmptyState, ListGroup, ListRow, Notice, Pill, Row, Screen, Section, Surface, T, LargeTitle } from "@/components/ui";
import { BrandMark, FadeIn } from "@/components/motion";
import { color, radius, space } from "@/theme";

function TimelineItem({ record, last, onPhoto }: { record: ServiceRecord; last: boolean; onPhoto: (uri: string) => void }) {
  const extra = [record.taller, record.costo ? money(record.costo) : "", record.vencimiento ? `Vence ${dateShort(record.vencimiento)}` : ""].filter(Boolean).join(" · ");
  return (
    <View style={{ flexDirection: "row", gap: space.md }}>
      <View style={{ alignItems: "center", width: 36 }}>
        <View style={[styles.node, record.source === "agencia" && styles.nodeAgency]}>
          <Ionicons name={RECORD_ICONS[record.tipo] ?? "document-text"} size={17} color={record.source === "agencia" ? color.onBrand : color.text} />
        </View>
        {!last ? <View style={styles.rail} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : space.xl }}>
        <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <T variant="bodyStrong" style={{ flex: 1 }}>{RECORD_LABELS[record.tipo] ?? record.tipo}</T>
          <T variant="caption" tone="faint">{dateShort(record.fecha)}</T>
        </Row>
        {record.kilometros !== null ? <T variant="label" tone="muted">{km(record.kilometros)}</T> : null}
        {record.descripcion ? <T tone="muted">{record.descripcion}</T> : null}
        {extra ? <T variant="caption" tone="faint">{extra}</T> : null}
        {record.source === "agencia" ? <View style={{ marginTop: 4 }}><Pill label="CARGADO POR LA AGENCIA" icon="checkmark-circle" /></View> : null}
        {record.photo_url ? (
          <Pressable onPress={() => onPhoto(record.photo_url!)} accessibilityRole="imagebutton" accessibilityLabel="Ver comprobante" style={{ marginTop: space.sm, alignSelf: "flex-start" }}>
            <Photo uri={record.photo_url} style={{ width: 88, height: 66, borderRadius: radius.sm }} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function credit(vehicle: Vehicle) {
  if (!vehicle.has_credit) return null;
  return vehicle.credit_installments_text || (vehicle.credit_total_installments ? `${vehicle.credit_total_installments} cuotas` : "Sí");
}

export default function MiAuto() {
  const { me, vehicle, loading, refresh } = useSession();
  const [pdfError, setPdfError] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  const photo = useCarPhoto(vehicle);

  if (!vehicle) {
    return (
      <Screen refreshing={loading} onRefresh={() => void refresh()}>
        <LargeTitle title="Mi auto" />
        <EmptyState
          icon="car-sport-outline"
          title="Todavía no hay autos en tu cuenta"
          text="Cuando la agencia asocie tu auto, acá vas a tener la libreta de services, los vencimientos y la documentación."
        />
      </Screen>
    );
  }

  const reminders = remindersFor(vehicle).filter((r) => r.action !== "service");
  const kmNow = currentKm(vehicle);
  const details: [string, string | null | undefined][] = [
    ["Kilometraje", kmNow ? km(kmNow) : null],
    ["Color", vehicle.color],
    ["Chasis", vehicle.vin],
    ["Entregado", dateShort(vehicle.delivered_at)],
    ["Crédito", credit(vehicle)],
    ["Vence la cuota", vehicle.has_credit && vehicle.credit_due_day ? `El ${vehicle.credit_due_day} de cada mes` : null],
  ];

  function exportPdf() {
    setPdfLoading(true);
    setPdfError("");
    shareServiceBookPdf(vehicle!, me?.client?.nombre ?? "")
      .catch((err: unknown) => setPdfError(err instanceof Error ? err.message : "No se pudo generar el PDF."))
      .finally(() => setPdfLoading(false));
  }

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <View style={{ gap: space.md, paddingTop: space.sm }}>
        <OfflineNotice />
        <VehiclePicker />
        <CarPhoto vehicle={vehicle} onChange={photo.choose} onView={() => setViewer(vehicle.photo_url ?? null)} busy={photo.busy} />
        <Row style={{ justifyContent: "space-between", alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <T variant="micro" tone="faint">{[vehicle.brand, vehicle.year].filter(Boolean).join(" · ").toUpperCase()}</T>
            <T variant="title" numberOfLines={2}>{vehicle.model || vehicleName(vehicle)}</T>
            <BrandMark style={{ marginTop: 6 }} />
          </View>
          {vehicle.license_plate ? <Plate value={vehicle.license_plate} /> : null}
        </Row>
      </View>

      <FadeIn delay={80}>
      <Surface style={{ gap: space.lg, padding: space.xl }}>
        <ServiceProgress vehicle={vehicle} />
        <Row gap={space.md}>
          <Button
            size="md"
            title="Cargar service"
            style={{ flex: 1 }}
            onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })}
          />
          <Button
            size="md"
            variant="secondary"
            title="Actualizar km"
            style={{ flex: 1 }}
            onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "km" } })}
          />
        </Row>
      </Surface>
      </FadeIn>

      <CarStats vehicle={vehicle} />

      {reminders.length ? <Section title="Recordatorios">{reminders.map((r) => <ReminderCard key={r.id} reminder={r} />)}</Section> : null}

      <Section title="Libreta" action={vehicle.records.length ? (pdfLoading ? "Generando…" : "Exportar PDF") : undefined} onAction={pdfLoading ? undefined : exportPdf}>
        <Notice>{pdfError}</Notice>
        {vehicle.records.length ? (
          <Surface style={{ padding: space.xl }}>
            {vehicle.records.map((r, i) => (
              <TimelineItem key={r.id} record={r} last={i === vehicle.records.length - 1} onPhoto={setViewer} />
            ))}
          </Surface>
        ) : (
          <EmptyState
            icon="book-outline"
            title="La libreta está vacía"
            text="Cargá services, reparaciones y kilómetros. Te avisamos a tiempo y el día que lo vendas tenés todo el historial."
            action="Cargar el primer registro"
            onAction={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "service" } })}
          />
        )}
        <Button
          variant="ghost"
          size="md"
          icon="add-circle-outline"
          title="Agregar reparación, VTV u otro"
          onPress={() => router.push({ pathname: "/registro", params: { vehicleId: vehicle.id, tipo: "reparacion" } })}
        />
      </Section>

      <Expenses vehicle={vehicle} />

      <Section title="Datos del auto">
        <ListGroup>
          {details.filter(([, v]) => v).map(([label, value]) => <ListRow key={label} title={label} value={String(value)} />)}
        </ListGroup>
      </Section>

      {vehicle.documents.length ? (
        <Section title="Documentación">
          <ListGroup>
            {vehicle.documents.map((d) => (
              <ListRow
                key={d.id}
                icon={d.file_type?.includes("pdf") ? "document-text-outline" : "document-outline"}
                title={d.file_name}
                subtitle={dateShort(d.created_at)}
                onPress={d.file_url ? () => void Linking.openURL(d.file_url!) : undefined}
              />
            ))}
          </ListGroup>
        </Section>
      ) : null}

      <PhotoViewer photos={viewer ? [viewer] : []} start={viewer ? 0 : null} onClose={() => setViewer(null)} />
      {photo.sheet}
    </Screen>
  );
}

const styles = StyleSheet.create({
  node: { width: 36, height: 36, borderRadius: 18, backgroundColor: color.elevated, alignItems: "center", justifyContent: "center" },
  nodeAgency: { backgroundColor: color.brand },
  rail: { flex: 1, width: 2, backgroundColor: color.line, marginTop: 4, marginBottom: -2 },
});

import { Text } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { date, km, REQUEST_LABELS, STATE_LABELS } from "@/lib/format";
import type { RequestState } from "@/lib/types";
import { Badge, Button, Card, Empty, P, Row, Screen, Title, colors } from "@/components/ui";

const STATE_COLOR: Record<RequestState, string> = {
  nueva: colors.info,
  en_curso: colors.warn,
  resuelta: colors.ok,
  descartada: colors.muted,
};

export default function Consultas() {
  const { me, loading, refresh } = useSession();
  const requests = me?.requests ?? [];

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <Title>Consultas</Title>
      <Button title="Nueva consulta" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
      <Button variant="secondary" title="Pedir tasación de mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
      {requests.length ? (
        requests.map((r) => (
          <Card key={r.id}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}>{REQUEST_LABELS[r.tipo]}</Text>
              <Badge label={STATE_LABELS[r.estado]} color={STATE_COLOR[r.estado]} />
            </Row>
            <P muted>{date(r.created_at)}{r.kilometros !== null ? ` · ${km(r.kilometros)}` : ""}</P>
            {r.mensaje ? <P>{r.mensaje}</P> : null}
            {r.respuesta ? (
              <Card style={{ backgroundColor: "#0b2a17", borderColor: "#14532d" }}>
                <Text style={{ color: colors.ok, fontWeight: "700" }}>Respuesta de la agencia</Text>
                <P>{r.respuesta}</P>
              </Card>
            ) : null}
          </Card>
        ))
      ) : (
        <Empty>Desde acá podés hacer consultas de postventa, reclamos o pedir que tasen tu auto. Te respondemos por la app.</Empty>
      )}
    </Screen>
  );
}

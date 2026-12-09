import { Linking } from "react-native";
import { SUCURSALES } from "@/lib/config";
import { Button, Card, Empty, H2, P, Screen } from "@/components/ui";

export default function Sucursales() {
  return (
    <Screen edges={[]}>
      {SUCURSALES.length ? (
        SUCURSALES.map((s) => (
          <Card key={s.nombre}>
            <H2>{s.nombre}</H2>
            <P>{s.direccion}</P>
            {s.horarios.map((h) => <P key={h} muted>{h}</P>)}
            {s.telefonos.map((t) => (
              <Button key={t} variant="secondary" title={`Llamar ${t}`} onPress={() => void Linking.openURL(`tel:${t.replace(/[^\d+]/g, "")}`)} />
            ))}
            {s.mapa ? <Button variant="secondary" title="Cómo llegar" onPress={() => void Linking.openURL(s.mapa!)} /> : null}
          </Card>
        ))
      ) : (
        <Empty>Pronto vas a ver acá las direcciones y horarios de la agencia.</Empty>
      )}
    </Screen>
  );
}

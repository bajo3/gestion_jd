import { Linking, View } from "react-native";
import { SUCURSALES } from "@/lib/config";
import { useSession } from "@/lib/session";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { Button, Divider, EmptyState, Row, Screen, Surface, T } from "@/components/ui";
import { space } from "@/theme";

export default function Sucursales() {
  // Las sucursales llegan con /me (configuracion del CRM): suscribirse a la sesion re-renderiza al llegar.
  useSession();
  return (
    <Screen edges={[]}>
      {SUCURSALES.length ? (
        SUCURSALES.map((s) => (
          <Surface key={s.nombre} style={{ gap: space.md, padding: space.xl }}>
            <View style={{ gap: 2 }}>
              <T variant="headline">{s.nombre}</T>
              <T tone="muted">{s.direccion}</T>
            </View>
            {s.horarios.length ? (
              <>
                <Divider />
                <View style={{ gap: 4 }}>
                  {s.horarios.map((h) => <T key={h} variant="label">{h}</T>)}
                </View>
              </>
            ) : null}
            <Row gap={space.md}>
              {s.mapa ? <Button size="md" icon="navigate-outline" title="Cómo llegar" style={{ flex: 1 }} onPress={() => void Linking.openURL(s.mapa!)} /> : null}
              {s.telefonos[0] ? (
                <Button size="md" variant="secondary" icon="call-outline" title="Llamar" style={{ flex: 1 }} onPress={() => void Linking.openURL(`tel:${s.telefonos[0].replace(/[^\d+]/g, "")}`)} />
              ) : null}
            </Row>
          </Surface>
        ))
      ) : (
        <EmptyState
          icon="location-outline"
          title="Pronto vas a ver las sucursales acá"
          text="Direcciones, horarios y cómo llegar."
          action={canWhatsApp() ? "Preguntar por WhatsApp" : undefined}
          onAction={canWhatsApp() ? () => void openWhatsApp("Hola, ¿me pasan la dirección y los horarios?") : undefined}
        />
      )}
    </Screen>
  );
}

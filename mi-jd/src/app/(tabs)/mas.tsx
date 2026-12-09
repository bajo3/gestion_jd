import { router } from "expo-router";
import { useSession } from "@/lib/session";
import { unregisterPush } from "@/lib/push";
import { AGENCIA } from "@/lib/config";
import { canWhatsApp, openWhatsApp } from "@/lib/whatsapp";
import { Button, Card, P, Screen, Title } from "@/components/ui";

export default function Mas() {
  const { me, signOut } = useSession();
  return (
    <Screen>
      <Title>Más</Title>
      {me?.client ? (
        <Card>
          <P>{me.client.nombre}</P>
          <P muted>DNI {me.client.dni}</P>
        </Card>
      ) : null}
      <Button variant="secondary" title="Recordatorios" onPress={() => router.push("/recordatorios")} />
      <Button variant="secondary" title="Favoritos" onPress={() => router.push("/favoritos")} />
      <Button variant="secondary" title="Sucursales y horarios" onPress={() => router.push("/sucursales")} />
      {canWhatsApp() ? <Button variant="secondary" title="WhatsApp de la agencia" onPress={() => void openWhatsApp("Hola, les escribo desde Mi JD.")} /> : null}
      <Button variant="secondary" title="Cambiar contraseña" onPress={() => router.push("/password")} />
      <Button
        variant="ghost"
        title="Cerrar sesión"
        onPress={() => {
          void unregisterPush().finally(() => signOut());
        }}
      />
      <P muted style={{ textAlign: "center", fontSize: 12 }}>{AGENCIA.nombre}</P>
    </Screen>
  );
}

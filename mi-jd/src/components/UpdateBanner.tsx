import { Linking, Platform, View } from "react-native";
import * as Updates from "expo-updates";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { isOlderVersion } from "@/lib/version";
import { Button, T } from "./ui";
import { color, radius, space } from "@/theme";

/**
 * Las actualizaciones de pantallas y arreglos (EAS Update) se bajan solas al abrir la app y se
 * aplican en la próxima apertura; si ya hay una bajada, se ofrece aplicarla ya.
 * Lo que necesita una APK nueva (permisos, librerías nativas) se avisa comparando la versión
 * instalada con la que la agencia cargó en CRM > MI-JD > Configuración.
 */
export function UpdateBanner() {
  const { me } = useSession();
  const { isUpdatePending } = Updates.useUpdates();
  const config = me?.config;

  const installed = Updates.isEnabled ? Updates.runtimeVersion : null;
  const needsApk = Platform.OS === "android" && Boolean(config?.apk_url) && isOlderVersion(installed, config?.apk_version);

  if (needsApk) {
    return (
      <Card icon="download-outline" title="Hay una versión nueva de Mi JD" text="Bajala e instalala encima de esta. No perdés nada de lo que cargaste.">
        <Button size="md" icon="download-outline" title="Descargar" onPress={() => void Linking.openURL(config!.apk_url!)} />
      </Card>
    );
  }
  if (isUpdatePending) {
    return (
      <Card icon="sparkles-outline" title="Mi JD se actualizó" text="Hay mejoras listas. Tocá para verlas ahora, o se aplican la próxima vez que abras la app.">
        <Button size="md" variant="secondary" icon="refresh-outline" title="Actualizar ahora" onPress={() => void Updates.reloadAsync()} />
      </Card>
    );
  }
  return null;
}

function Card({ icon, title, text, children }: { icon: "download-outline" | "sparkles-outline"; title: string; text: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: color.surface, borderWidth: 1, borderColor: color.brandGlow }}>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <Ionicons name={icon} size={22} color={color.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyStrong">{title}</T>
          <T variant="caption" tone="muted">{text}</T>
        </View>
      </View>
      {children}
    </View>
  );
}

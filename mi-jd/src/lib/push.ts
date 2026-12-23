import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { api } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let registered: string | null = null;

function projectId() {
  return (
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    null
  );
}

/** En Expo Go, en emuladores o sin proyecto de EAS no hay avisos: la app funciona igual, sin ellos. */
function available() {
  return Device.isDevice && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient && Boolean(projectId());
}

/** "on": llegan. "ask": se puede pedir permiso. "blocked": solo se activan desde los ajustes del celular. */
export type PushState = "unavailable" | "on" | "ask" | "blocked";

export async function pushState(): Promise<PushState> {
  if (!available()) return "unavailable";
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status === "granted") return "on";
  return canAskAgain ? "ask" : "blocked";
}

/**
 * Registra el celular para recibir avisos (respuestas, recordatorios, bajas de precio).
 * El permiso se pide solo con ask: true, desde la bienvenida o desde Cuenta, donde se explica
 * para que es. Al abrir la app se llama sin pedir nada.
 */
export async function registerPush({ ask = false }: { ask?: boolean } = {}) {
  const id = projectId();
  if (!available() || !id) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Avisos de la agencia",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted" && ask) status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return null;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  if (token && token !== registered) {
    await api.registerPush(token, Platform.OS);
    registered = token;
  }
  return token;
}

export async function unregisterPush() {
  if (!registered) return;
  await api.unregisterPush(registered).catch(() => undefined);
  registered = null;
}

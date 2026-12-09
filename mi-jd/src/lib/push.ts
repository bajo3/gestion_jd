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

/**
 * Registra el celular para recibir avisos (respuestas de la agencia).
 * No hace nada en Expo Go, en emuladores o si la app todavia no tiene proyecto de EAS:
 * en esos casos la app funciona igual, solo que sin avisos.
 */
export async function registerPush() {
  if (!Device.isDevice || Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return null;
  const id = projectId();
  if (!id) return null;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Avisos de la agencia",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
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

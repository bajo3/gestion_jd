import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";

/** Lo que va pegado a un reporte de problema: en qué teléfono y con qué versión de la app. */
export type DeviceInfo = {
  plataforma: "ios" | "android" | "web";
  sistema: string | null;
  modelo: string | null;
  version_app: string | null;
  build: string | null;
};

export function deviceInfo(): DeviceInfo {
  const plataforma = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web";
  const osName = Device.osName ?? (plataforma === "ios" ? "iOS" : plataforma === "android" ? "Android" : "Web");
  const sistema = [osName, Device.osVersion].filter(Boolean).join(" ") || null;
  const maker = plataforma === "android" && Device.manufacturer ? Device.manufacturer : "";
  const modelo = [maker, Device.modelName].filter(Boolean).join(" ") || null;
  const expoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const native = plataforma === "ios" ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode;
  return {
    plataforma,
    sistema,
    modelo,
    version_app: Constants.expoConfig?.version ?? null,
    build: expoGo ? "Expo Go" : native !== undefined && native !== null ? String(native) : null,
  };
}

/** "Android 14 · Samsung SM-A515F · Mi JD 0.1.0" */
export function deviceLine(info = deviceInfo()) {
  const app = info.version_app ? `Mi JD ${info.version_app}${info.build ? ` (${info.build})` : ""}` : "";
  return [info.sistema, info.modelo, app].filter(Boolean).join(" · ");
}

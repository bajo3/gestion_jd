// Entrar con huella / Face ID.
//
// No reemplaza el login: la sesion (token firmado, 180 dias) ya queda guardada en el celular.
// La huella bloquea la app al abrirla o al volver despues de un rato, y la desbloquea sin
// escribir la contrasena. Si falla o el cliente prefiere, puede entrar con DNI y contrasena.
import { Platform } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { storage } from "./storage";

const ENABLED_KEY = "mi-jd-biometria";
const OFFERED_KEY = "mi-jd-biometria-ofrecida";

export { RELOCK_MINUTES, shouldRelock } from "./relock";

export type Biometric = {
  /** "huella", "Face ID" o "rostro", para los textos. */
  name: string;
  icon: "finger-print" | "scan-outline";
};

/** Lo que ofrece el celular, o null si no tiene biometria configurada (o es la vista web). */
export async function biometricSupport(): Promise<Biometric | null> {
  if (Platform.OS === "web") return null;
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    if (!hardware || !enrolled) return null;
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    if (face && !finger) return { name: Platform.OS === "ios" ? "Face ID" : "rostro", icon: "scan-outline" };
    return { name: "huella", icon: "finger-print" };
  } catch {
    return null;
  }
}

export async function isBiometricEnabled() {
  return (await storage.get(ENABLED_KEY)) === "1";
}

export async function setBiometricEnabled(on: boolean) {
  if (on) await storage.set(ENABLED_KEY, "1");
  else await storage.remove(ENABLED_KEY);
}

/** Pide la huella (o el PIN del celular como alternativa). true si la valido. */
export async function authenticate(promptMessage = "Entrá a Mi JD") {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancelar",
      fallbackLabel: "Usar el PIN del celular",
    });
    return result.success;
  } catch {
    return false;
  }
}

/** Se ofrece una sola vez por celular. */
export async function wasOffered() {
  return (await storage.get(OFFERED_KEY)) === "1";
}

export async function markOffered() {
  await storage.set(OFFERED_KEY, "1");
}

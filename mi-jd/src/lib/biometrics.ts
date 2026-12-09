import { Platform } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { storage } from "./storage";

// Entrar con huella / Face ID: la sesion sigue guardada en SecureStore como siempre, y si el
// cliente lo activa la app pide la biometria del celular para abrirse.
const ENABLED_KEY = "mi-jd-biometria";
const ASKED_KEY = "mi-jd-biometria-ofrecida";

export type BiometricSupport = { available: boolean; label: string; icon: "finger-print" | "scan-outline" };

const NONE: BiometricSupport = { available: false, label: "huella", icon: "finger-print" };

/** Si el celular tiene huella o cara configurada, y como llamarla en los textos. */
export async function biometricSupport(): Promise<BiometricSupport> {
  if (Platform.OS === "web") return NONE;
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    if (!hardware || !enrolled) return NONE;
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const finger = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    if (face && !finger) {
      return { available: true, label: Platform.OS === "ios" ? "Face ID" : "reconocimiento facial", icon: "scan-outline" };
    }
    return { available: true, label: "huella", icon: "finger-print" };
  } catch {
    return NONE;
  }
}

export async function isBiometricEnabled() {
  return (await storage.get(ENABLED_KEY)) === "1";
}

export async function setBiometricEnabled(on: boolean) {
  if (on) await storage.set(ENABLED_KEY, "1");
  else await storage.remove(ENABLED_KEY);
}

/** Ya se le ofrecio activarla despues de ingresar (se pregunta una sola vez). */
export async function wasBiometricOffered() {
  return (await storage.get(ASKED_KEY)) === "1";
}

export async function markBiometricOffered() {
  await storage.set(ASKED_KEY, "1");
}

/** Pide la huella o la cara. Si no hay, el celular ofrece su PIN o patron. */
export async function authenticate(promptMessage: string) {
  if (Platform.OS === "web") return true;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: "Cancelar",
    fallbackLabel: "Usar el PIN del celular",
    disableDeviceFallback: false,
  });
  return result.success;
}

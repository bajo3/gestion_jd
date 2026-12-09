import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSession } from "@/lib/session";
import {
  authenticate,
  biometricSupport,
  isBiometricEnabled,
  markBiometricOffered,
  setBiometricEnabled,
  wasBiometricOffered,
  type BiometricSupport,
} from "@/lib/biometrics";
import { haptic } from "@/lib/haptics";
import { toast } from "./Toast";
import { Button, T } from "./ui";
import { FadeIn } from "./motion";
import { color, space } from "@/theme";

/** Si la app estuvo en segundo plano mas que esto, se vuelve a pedir la huella. */
const RELOCK_MS = 60_000;

/**
 * Bloqueo con huella / Face ID. Tapa la app (sin desmontarla) cuando:
 * - se abre con la sesion guardada y el cliente activo la huella, o
 * - vuelve de segundo plano despues de un rato.
 * Despues de ingresar con DNI y contraseña ofrece activarla una sola vez.
 */
export function BiometricLock() {
  const { ready, signedIn, signOut } = useSession();
  const [support, setSupport] = useState<BiometricSupport | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [locked, setLocked] = useState(false);
  const [checking, setChecking] = useState(true);
  const restored = useRef<boolean | null>(null);
  const backgroundAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async (s: BiometricSupport) => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await authenticate(`Entrá a Mi JD con tu ${s.label}`)) {
        haptic.success();
        setLocked(false);
      }
    } finally {
      prompting.current = false;
    }
  }, []);

  // Al abrir: si la sesion venia guardada y la huella esta activa, se bloquea.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    void Promise.all([biometricSupport(), isBiometricEnabled()]).then(([s, on]) => {
      if (!alive) return;
      setSupport(s);
      setEnabled(on);
      if (restored.current === null) {
        restored.current = signedIn;
        if (signedIn && on && s.available) {
          setLocked(true);
          void unlock(s);
        }
      }
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, [ready, signedIn, unlock]);

  // Recien ingreso con DNI y contraseña: se ofrece una vez activar la huella.
  useEffect(() => {
    if (!signedIn || restored.current !== false || !support?.available || enabled) return;
    let alive = true;
    void wasBiometricOffered().then((asked) => {
      if (!alive || asked) return;
      void markBiometricOffered();
      Alert.alert(
        `¿Entrar con tu ${support.label}?`,
        `La próxima vez abrís Mi JD con tu ${support.label}, sin escribir la contraseña. Lo podés cambiar en Más › Seguridad.`,
        [
          { text: "Ahora no", style: "cancel" },
          {
            text: "Activar",
            onPress: () => {
              void authenticate(`Confirmá tu ${support.label}`).then(async (ok) => {
                if (!ok) return;
                await setBiometricEnabled(true);
                setEnabled(true);
                toast(`Listo, vas a entrar con tu ${support.label}.`);
              });
            },
          },
        ],
      );
    });
    return () => {
      alive = false;
    };
  }, [signedIn, support, enabled]);

  // Volver de segundo plano despues de un rato vuelve a bloquear.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") backgroundAt.current = Date.now();
      if (state !== "active" || backgroundAt.current === null) return;
      const away = Date.now() - backgroundAt.current;
      backgroundAt.current = null;
      void isBiometricEnabled().then((on) => {
        setEnabled(on);
        if (on && signedIn && support?.available && away > RELOCK_MS) {
          setLocked(true);
          void unlock(support);
        }
      });
    });
    return () => sub.remove();
  }, [signedIn, support, unlock]);

  if (!signedIn || !locked || checking || !support) return null;

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: color.bg }]} />
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(236,24,83,0.30)", "rgba(236,24,83,0.08)", "rgba(236,24,83,0)"]}
        locations={[0, 0.45, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 460 }}
      />
      <View style={styles.content}>
        <FadeIn style={{ alignItems: "center", gap: space.xl }}>
          <Image source={require("../../assets/logo-dark.png")} style={{ width: 200, height: 58 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
          <T variant="title" center>Hola de nuevo</T>
          <T tone="muted" center>{`Usá tu ${support.label} para entrar a Mi JD.`}</T>
        </FadeIn>
        <View style={{ alignSelf: "stretch", gap: space.md }}>
          <Button title={`Entrar con ${support.label}`} icon={support.icon} onPress={() => void unlock(support)} />
          <Button
            title="Ingresar con DNI y contraseña"
            variant="ghost"
            onPress={() => {
              setLocked(false);
              void signOut();
            }}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, justifyContent: "space-between", alignItems: "center", padding: space.xxl, paddingTop: 140, paddingBottom: 56, maxWidth: 480, width: "100%", alignSelf: "center" },
});

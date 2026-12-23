import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Image, Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import {
  authenticate,
  biometricSupport,
  isBiometricEnabled,
  markOffered,
  setBiometricEnabled,
  shouldRelock,
  wasOffered,
  type Biometric,
} from "@/lib/biometric";
import { color, radius, space } from "@/theme";
import { Button, T } from "./ui";
import { FadeIn } from "./motion";
import { toast } from "./Toast";

type State = "checking" | "locked" | "open";

/** Ofrece activar la huella (una sola vez por celular). */
export function offerBiometric(bio: Biometric) {
  Alert.alert(`¿Entrar con tu ${bio.name}?`, `La próxima vez abrís Mi JD con tu ${bio.name}, sin escribir la contraseña.`, [
    { text: "Ahora no", style: "cancel", onPress: () => void markOffered() },
    {
      text: "Activar",
      onPress: () =>
        void (async () => {
          await markOffered();
          if (await authenticate(`Confirmá tu ${bio.name}`)) {
            await setBiometricEnabled(true);
            haptic.success();
            toast(`Listo: la próxima vez entrás con tu ${bio.name}.`);
          }
        })(),
    },
  ]);
}

/**
 * Bloqueo con huella / Face ID sobre toda la app. Se muestra al abrirla (si el cliente lo activo)
 * y al volver despues de unos minutos en segundo plano. Recien iniciada la sesion no se pide.
 */
export function BiometricLock() {
  const { ready, signedIn, me, signOut, welcomed } = useSession();
  const [state, setState] = useState<State>("checking");
  const [bio, setBio] = useState<Biometric | null>(null);
  const [busy, setBusy] = useState(false);
  const launched = useRef(false);
  const prompting = useRef(false);
  const backgroundAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    setBusy(true);
    const ok = await authenticate("Entrá a Mi JD");
    prompting.current = false;
    setBusy(false);
    if (ok) {
      haptic.success();
      setState("open");
    }
  }, []);

  const lock = useCallback(
    (support: Biometric) => {
      setBio(support);
      setState("locked");
      void unlock();
    },
    [unlock],
  );

  // Al abrir la app y cada vez que cambia la sesion.
  useEffect(() => {
    if (!ready) return;
    const atLaunch = !launched.current;
    launched.current = true;
    if (!signedIn) {
      setState("open");
      return;
    }
    let cancelled = false;
    let offerTimer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const [enabled, support] = await Promise.all([isBiometricEnabled(), biometricSupport()]);
      if (cancelled) return;
      if (enabled && support && atLaunch) return lock(support);
      setState("open");
      // En la primera vez ya tuvo la bienvenida y el permiso de avisos: la huella se ofrece otro día.
      if (support && !enabled && welcomed && !(await wasOffered()) && !cancelled) {
        offerTimer = setTimeout(() => offerBiometric(support), 1500);
      }
    })();
    return () => {
      cancelled = true;
      if (offerTimer) clearTimeout(offerTimer);
    };
    // welcomed queda afuera a propósito: terminar la bienvenida no tiene que disparar la oferta.
  }, [ready, signedIn, lock]);

  // Volver a pedirla si la app estuvo un rato en segundo plano.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        backgroundAt.current = Date.now();
        return;
      }
      if (next !== "active") return;
      const since = backgroundAt.current;
      backgroundAt.current = null;
      if (!signedIn || !shouldRelock(since)) return;
      void Promise.all([isBiometricEnabled(), biometricSupport()]).then(([enabled, support]) => {
        if (enabled && support) lock(support);
      });
    });
    return () => sub.remove();
  }, [signedIn, lock]);

  // Mismo cierre de sesion que en Cuenta: este celular deja de recibir los avisos del cliente.
  async function usePassword() {
    const { unregisterPush } = await import("@/lib/push");
    await unregisterPush().catch(() => undefined);
    await signOut();
  }

  if (!ready || state === "open" || !signedIn) return null;
  if (state === "checking" || !bio) return <View style={[StyleSheet.absoluteFill, { backgroundColor: color.bg }]} />;

  const firstName = me?.client?.nombre?.split(/\s+/)[0] ?? "";

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: color.bg }]} accessibilityViewIsModal>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(236,24,83,0.30)", "rgba(236,24,83,0.08)", "rgba(236,24,83,0)"]}
        locations={[0, 0.45, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 460 }}
      />
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <FadeIn from={8} style={{ alignItems: "center", paddingTop: space.xxxl }}>
          <Image source={require("../../assets/logo-dark.png")} style={{ width: 200, height: 58 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
        </FadeIn>

        <FadeIn delay={120} style={{ alignItems: "center", gap: space.lg }}>
          <Pressable
            onPress={() => void unlock()}
            accessibilityRole="button"
            accessibilityLabel={`Entrar con ${bio.name}`}
            style={({ pressed }) => [styles.bio, pressed && { transform: [{ scale: 0.96 }] }]}
          >
            <Ionicons name={bio.icon} size={46} color={color.brand} />
          </Pressable>
          <View style={{ gap: space.xs }}>
            <T variant="title" center>{firstName ? `Hola, ${firstName}` : "Hola"}</T>
            <T tone="muted" center>{`Usá tu ${bio.name} para entrar a Mi JD.`}</T>
          </View>
        </FadeIn>

        <FadeIn delay={220} style={{ gap: space.md, width: "100%", maxWidth: 480, alignSelf: "center" }}>
          <Button title={`Entrar con ${bio.name}`} icon={bio.icon} loading={busy} onPress={() => void unlock()} />
          <Button title="Usar DNI y contraseña" variant="ghost" onPress={() => void usePassword()} />
        </FadeIn>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingHorizontal: space.xl, paddingBottom: space.xl, justifyContent: "space-between" },
  bio: {
    width: 104,
    height: 104,
    borderRadius: radius.pill,
    backgroundColor: color.brandSoft,
    borderWidth: 1,
    borderColor: color.brandGlow,
    alignItems: "center",
    justifyContent: "center",
  },
});

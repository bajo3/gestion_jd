import { useEffect, useState } from "react";
import { BackHandler, Image, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { usePush } from "@/lib/usePush";
import { color, radius, space } from "@/theme";
import { Button, T, type IconName } from "./ui";
import { FadeIn } from "./motion";

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "book-outline", title: "La libreta de tu auto", text: "Cargás services y kilómetros, y queda todo el historial." },
  { icon: "notifications-outline", title: "Te avisamos a tiempo", text: "El service, la VTV y la cuota, antes de que venzan." },
  { icon: "chatbubbles-outline", title: "La agencia a mano", text: "Preguntás por acá y te llega un aviso cuando respondemos." },
  { icon: "heart-outline", title: "El auto que te gusta", text: "Lo guardás y te enterás si baja de precio." },
];

/** Primera vez que entra con su cuenta: qué hace la app y para qué son los avisos, antes de pedir el permiso. */
export function Welcome() {
  const { ready, signedIn, welcomed } = useSession();
  if (!ready || !signedIn || welcomed !== false) return null;
  return <WelcomeScreen />;
}

function WelcomeScreen() {
  const { me, finishWelcome } = useSession();
  const { state, enable } = usePush();
  const [busy, setBusy] = useState(false);
  const firstName = me?.client?.nombre?.split(/\s+/)[0] ?? "";
  const canAsk = state === "ask";

  // El botón atrás de Android no tiene que mover la pantalla que quedó abajo.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, []);

  async function activate() {
    setBusy(true);
    await enable();
    finishWelcome();
  }

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: color.bg }]} accessibilityViewIsModal>
      <LinearGradient pointerEvents="none" colors={["rgba(236,24,83,0.30)", "rgba(236,24,83,0.08)", "rgba(236,24,83,0)"]} locations={[0, 0.45, 1]} style={styles.glow} />
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <FadeIn from={8}>
            <Image source={require("../../assets/logo-dark.png")} style={{ width: 160, height: 46 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
          </FadeIn>
          <FadeIn delay={80} style={{ gap: space.sm }}>
            <T variant="display">{firstName ? `Hola, ${firstName}.` : "Hola."}</T>
            <T tone="muted">Esto es lo que podés hacer con Mi JD.</T>
          </FadeIn>
          <View style={{ gap: space.xl }}>
            {POINTS.map((p, i) => (
              <FadeIn key={p.title} delay={160 + i * 70} style={styles.point}>
                <View style={styles.icon}>
                  <Ionicons name={p.icon} size={22} color={color.accent} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyStrong">{p.title}</T>
                  <T tone="muted">{p.text}</T>
                </View>
              </FadeIn>
            ))}
          </View>
        </ScrollView>
        <FadeIn delay={460} style={styles.actions}>
          {canAsk ? (
            <>
              <T variant="caption" tone="faint" center>Para avisarte necesitamos tu permiso. Lo podés sacar cuando quieras.</T>
              <Button title="Activar los avisos" icon="notifications-outline" loading={busy} onPress={() => void activate()} />
              <Button title="Ahora no" variant="ghost" size="md" disabled={busy} onPress={finishWelcome} />
            </>
          ) : (
            <Button title="Empezar" loading={state === null} onPress={finishWelcome} />
          )}
        </FadeIn>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: "absolute", top: 0, left: 0, right: 0, height: 460 },
  safe: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center" },
  content: { flexGrow: 1, paddingHorizontal: space.xl, paddingTop: space.xxxl, paddingBottom: space.xl, gap: space.xxxl },
  point: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  icon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: color.brandSoft, alignItems: "center", justifyContent: "center" },
  actions: { paddingHorizontal: space.xl, paddingBottom: space.lg, paddingTop: space.sm, gap: space.sm },
});

import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { Button, NumberField, Notice, Screen, StickyBar, T } from "@/components/ui";
import { color, space } from "@/theme";

/** "Me olvidé la contraseña": llega un código por mail y se usa en "Tengo un código". */
export default function Recuperar() {
  const params = useLocalSearchParams<{ dni?: string }>();
  const [dni, setDni] = useState(String(params.dni ?? "").replace(/\D/g, ""));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit() {
    setLoading(true);
    setError("");
    try {
      await api.recoverPassword(dni);
      haptic.success();
      setSent(true);
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No pudimos mandar el código.");
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <Screen edges={["bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "center", gap: space.lg }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: color.successSoft, alignItems: "center", justifyContent: "center", alignSelf: "center" }}>
          <Ionicons name="mail-outline" size={34} color={color.success} />
        </View>
        <T variant="title" center>Revisá tu mail</T>
        <T tone="muted" center>
          Si tu DNI tiene un mail cargado en la agencia, en unos minutos te llega un código de 6 números. Mirá también en spam o promociones.
        </T>
        <T tone="faint" center variant="caption">¿No te llegó? Puede que no tengamos tu mail: pedile el código a tu vendedor.</T>
        <View style={{ gap: space.md, marginTop: space.lg }}>
          <Button title="Ya tengo el código" onPress={() => router.replace({ pathname: "/activar", params: { dni } })} />
          <Button title="Volver" variant="ghost" onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title="Mandarme el código" icon="mail-outline" loading={loading} disabled={dni.length < 7} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <View style={{ gap: space.sm }}>
          <T variant="title">¿Te olvidaste la contraseña?</T>
          <T tone="muted">Te mandamos un código al mail que tenés cargado en la agencia. Con ese código elegís una contraseña nueva.</T>
        </View>
        <NumberField label="DNI" value={dni} onChangeValue={setDni} placeholder="Ej: 30.123.456" autoFocus />
        <Notice>{error}</Notice>
      </Screen>
    </KeyboardAvoidingView>
  );
}

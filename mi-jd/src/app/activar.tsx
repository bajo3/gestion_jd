import { useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import { CodeInput } from "@/components/CodeInput";
import { Button, Field, Notice, Screen, StickyBar, T } from "@/components/ui";
import { BrandMark } from "@/components/motion";
import { color, space } from "@/theme";

/** mijd://activar?c=123456&dni=30123456 (viene del QR o del WhatsApp de la agencia). */
export default function Activar() {
  const params = useLocalSearchParams<{ c?: string; dni?: string }>();
  const { signIn } = useSession();
  const [dni, setDni] = useState(String(params.dni ?? "").replace(/\D/g, ""));
  const [code, setCode] = useState(String(params.c ?? "").replace(/\D/g, "").slice(0, 6));
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const mismatch = repeat.length > 0 && password !== repeat;

  async function submit() {
    if (password.length < 6) return setError("La contraseña tiene que tener al menos 6 caracteres.");
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    setError("");
    try {
      const { token } = await api.activar(dni, code, password);
      haptic.success();
      await signIn(token);
      router.replace("/(tabs)");
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No pudimos activar tu cuenta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen
        edges={[]}
        footer={
          <StickyBar>
            <Button title="Activar mi cuenta" loading={loading} disabled={!dni || code.length !== 6 || password.length < 6 || mismatch} style={{ flex: 1 }} onPress={() => void submit()} />
          </StickyBar>
        }
      >
        <View style={{ gap: space.sm }}>
          <T variant="title">Activá tu cuenta</T>
          <BrandMark style={{ marginBottom: 4 }} />
          <T tone="muted">Usá el código de 6 números que te dio la agencia. Después elegís una contraseña para entrar las próximas veces.</T>
        </View>
        <Field label="DNI" keyboardType="number-pad" value={dni} onChangeText={(t) => setDni(t.replace(/\D/g, ""))} placeholder="Sin puntos" />
        <View style={{ gap: 6 }}>
          <T variant="label" tone="muted">Código de la agencia</T>
          <CodeInput value={code} onChange={setCode} />
        </View>
        <Field label="Elegí una contraseña" secureTextEntry value={password} onChangeText={setPassword} hint="Al menos 6 caracteres." autoComplete="new-password" />
        <Field label="Repetila" secureTextEntry value={repeat} onChangeText={setRepeat} error={mismatch ? "No coincide." : undefined} autoComplete="new-password" />
        <Notice>{error}</Notice>
      </Screen>
    </KeyboardAvoidingView>
  );
}

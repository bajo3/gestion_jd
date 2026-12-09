import { useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button, ErrorText, Field, P, Screen } from "@/components/ui";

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

  async function submit() {
    if (password.length < 6) return setError("La contraseña tiene que tener al menos 6 caracteres.");
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    setError("");
    try {
      const { token } = await api.activar(dni, code, password);
      await signIn(token);
      router.replace("/(tabs)");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos activar tu cuenta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={[]}>
        <P muted>Ingresá tu DNI y el código de 6 números que te dio la agencia. Después elegí una contraseña para entrar las próximas veces.</P>
        <Field label="DNI" keyboardType="number-pad" value={dni} onChangeText={setDni} />
        <Field label="Código" keyboardType="number-pad" maxLength={6} value={code} onChangeText={setCode} />
        <Field label="Contraseña nueva" secureTextEntry value={password} onChangeText={setPassword} hint="Al menos 6 caracteres." />
        <Field label="Repetí la contraseña" secureTextEntry value={repeat} onChangeText={setRepeat} />
        <ErrorText>{error}</ErrorText>
        <Button title="Activar" loading={loading} disabled={!dni || code.length !== 6 || !password} onPress={() => void submit()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

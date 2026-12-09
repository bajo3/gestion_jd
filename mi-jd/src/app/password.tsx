import { useState } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import { toast } from "@/components/Toast";
import { Button, Field, Notice, Screen, T } from "@/components/ui";
import { color } from "@/theme";

export default function Password() {
  const { signIn } = useSession();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const mismatch = repeat.length > 0 && password !== repeat;

  async function submit() {
    if (password.length < 6) return setError("La contraseña nueva tiene que tener al menos 6 caracteres.");
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    setError("");
    try {
      const { token } = await api.changePassword(current, password);
      await signIn(token);
      haptic.success();
      toast("Contraseña cambiada.");
      router.back();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No se pudo cambiar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen edges={[]}>
        <T tone="muted">Al cambiarla se cierra la sesión en tus otros celulares.</T>
        <Field label="Contraseña actual" secureTextEntry value={current} onChangeText={setCurrent} autoComplete="current-password" />
        <Field label="Contraseña nueva" secureTextEntry value={password} onChangeText={setPassword} hint="Al menos 6 caracteres." autoComplete="new-password" />
        <Field label="Repetí la nueva" secureTextEntry value={repeat} onChangeText={setRepeat} error={mismatch ? "No coincide con la nueva." : undefined} autoComplete="new-password" />
        <Notice>{error}</Notice>
        <Button title="Cambiar contraseña" loading={loading} disabled={!current || password.length < 6 || mismatch} onPress={() => void submit()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

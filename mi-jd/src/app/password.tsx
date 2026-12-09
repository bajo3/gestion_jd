import { useState } from "react";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button, ErrorText, Field, Screen } from "@/components/ui";

export default function Password() {
  const { signIn } = useSession();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (password !== repeat) return setError("Las contraseñas no coinciden.");
    setLoading(true);
    setError("");
    try {
      const { token } = await api.changePassword(current, password);
      await signIn(token);
      router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cambiar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen edges={[]}>
      <Field label="Contraseña actual" secureTextEntry value={current} onChangeText={setCurrent} />
      <Field label="Contraseña nueva" secureTextEntry value={password} onChangeText={setPassword} hint="Al menos 6 caracteres. Se cierra la sesión en tus otros celulares." />
      <Field label="Repetí la nueva" secureTextEntry value={repeat} onChangeText={setRepeat} />
      <ErrorText>{error}</ErrorText>
      <Button title="Guardar" loading={loading} disabled={!current || password.length < 6} onPress={() => void submit()} />
    </Screen>
  );
}

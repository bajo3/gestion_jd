import { useState } from "react";
import { Image, KeyboardAvoidingView, Platform, View } from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { Button, ErrorText, Field, P, Screen, Title } from "@/components/ui";

export default function Ingresar() {
  const { signIn } = useSession();
  const [dni, setDni] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setLoading(true);
    setError("");
    try {
      const { token } = await api.login(dni, password);
      await signIn(token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos ingresar.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={{ alignItems: "center", marginTop: 32, marginBottom: 8 }}>
          <Image source={require("../../assets/logo.png")} style={{ width: 140, height: 140 }} resizeMode="contain" />
        </View>
        <Title>Mi JD</Title>
        <P muted>Tu auto, la libreta de services y la agencia en el celular.</P>
        <Field label="DNI" keyboardType="number-pad" value={dni} onChangeText={setDni} autoComplete="off" />
        <Field label="Contraseña" secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={() => void submit()} />
        <ErrorText>{error}</ErrorText>
        <Button title="Ingresar" loading={loading} disabled={!dni || !password} onPress={() => void submit()} />
        <Button title="Tengo un código de la agencia" variant="secondary" onPress={() => router.push("/activar")} />
        <P muted style={{ fontSize: 13 }}>
          ¿Te olvidaste la contraseña? Pedile un código nuevo a tu vendedor y entrá con “Tengo un código”.
        </P>
      </Screen>
    </KeyboardAvoidingView>
  );
}

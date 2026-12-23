import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Image, KeyboardAvoidingView, Platform, View, TextInput } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import { Button, Field, NumberField, Notice, Screen, T } from "@/components/ui";
import { BrandMark, FadeIn } from "@/components/motion";
import { color, space } from "@/theme";

export default function Ingresar() {
  const { signIn, guest, enterGuest } = useSession();
  const [dni, setDni] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (!dni || !password) return;
    setLoading(true);
    setError("");
    try {
      const { token } = await api.login(dni, password);
      haptic.success();
      await signIn(token);
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "No pudimos ingresar.");
    } finally {
      setLoading(false);
    }
  }

  // El catálogo recién existe para el navegador cuando ya entró como invitado: se va en el render siguiente.
  const browsing = useRef(false);
  useEffect(() => {
    if (!guest || !browsing.current) return;
    browsing.current = false;
    router.replace("/(tabs)/catalogo");
  }, [guest]);

  function browse() {
    if (guest) return router.canGoBack() ? router.back() : router.replace("/(tabs)/catalogo");
    browsing.current = true;
    enterGuest();
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: color.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(236,24,83,0.30)", "rgba(236,24,83,0.08)", "rgba(236,24,83,0)"]}
        locations={[0, 0.45, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: 460 }}
      />
      <Screen transparent edges={["top", "bottom"]} contentStyle={{ flexGrow: 1, justifyContent: "space-between", maxWidth: 480, width: "100%", alignSelf: "center" }}>
        <View style={{ gap: space.xxl, paddingTop: space.xxxl }}>
          <FadeIn from={8}>
            <Image source={require("../../assets/logo-dark.png")} style={{ width: 200, height: 58 }} resizeMode="contain" accessibilityLabel="Jesús Díaz Automotores" />
          </FadeIn>
          <FadeIn delay={120} style={{ gap: space.sm }}>
            <T variant="display">Tu auto, siempre al día.</T>
            <BrandMark width={40} style={{ marginVertical: 4 }} />
            <T tone="muted">La libreta de services, los avisos y la agencia en el celular.</T>
          </FadeIn>
        </View>

        <FadeIn delay={220} style={{ gap: space.lg }}>
          <NumberField
            label="DNI"
            value={dni}
            onChangeValue={setDni}
            autoComplete="username"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            placeholder="Ej: 30.123.456"
          />
          <Field
            ref={passwordRef}
            label="Contraseña"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
          />
          <Notice>{error}</Notice>
          <Button title="Ingresar" loading={loading} disabled={!dni || !password} onPress={() => void submit()} />
        </FadeIn>

        <View style={{ gap: space.md }}>
          <Button title="Tengo un código de la agencia" variant="secondary" icon="qr-code-outline" onPress={() => router.push("/activar")} />
          <Button title={guest ? "Seguir sin cuenta" : "Ver los autos sin cuenta"} variant="secondary" icon="car-sport-outline" onPress={browse} />
          <Button title="Me olvidé la contraseña" variant="ghost" size="md" onPress={() => router.push({ pathname: "/recuperar", params: { dni } })} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

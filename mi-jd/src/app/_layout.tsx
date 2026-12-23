import { useEffect } from "react";
import { AppState, Platform, Pressable, View } from "react-native";
import { Stack, router, usePathname, type ErrorBoundaryProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Barlow_400Regular } from "@expo-google-fonts/barlow/400Regular";
import { Barlow_500Medium } from "@expo-google-fonts/barlow/500Medium";
import { Barlow_600SemiBold } from "@expo-google-fonts/barlow/600SemiBold";
import { Barlow_700Bold } from "@expo-google-fonts/barlow/700Bold";
import { BarlowSemiCondensed_600SemiBold } from "@expo-google-fonts/barlow-semi-condensed/600SemiBold";
import { BarlowSemiCondensed_700Bold } from "@expo-google-fonts/barlow-semi-condensed/700Bold";
import { BarlowSemiCondensed_800ExtraBold } from "@expo-google-fonts/barlow-semi-condensed/800ExtraBold";
import { SessionProvider, useSession } from "@/lib/session";
import { Loading } from "@/components/ui";
import { ToastHost } from "@/components/Toast";
import { BiometricLock } from "@/components/BiometricLock";
import { Welcome } from "@/components/Welcome";
import { color, font, space } from "@/theme";
import { installGlobalErrorHandler, reportError, setCurrentScreen } from "@/lib/errors";
import { track } from "@/lib/track";
import { Button, T } from "@/components/ui";

if (Platform.OS !== "web") installGlobalErrorHandler();

/** Si una pantalla se rompe: se avisa sola a la agencia y el cliente puede reintentar. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    reportError(error, { fatal: false });
  }, [error]);
  return (
    <View style={{ flex: 1, backgroundColor: color.bg, justifyContent: "center", padding: space.xl, gap: space.lg }}>
      <T variant="title">Algo falló en esta pantalla</T>
      <T tone="muted">Ya le avisamos a la agencia para arreglarlo. Probá de nuevo o volvé al inicio.</T>
      <Button title="Reintentar" onPress={() => void retry()} />
      <Pressable onPress={() => router.replace("/")} accessibilityRole="button" style={{ alignItems: "center", padding: space.md }}>
        <T tone="muted">Volver al inicio</T>
      </Pressable>
    </View>
  );
}

/** Pantalla actual: para las fallas y para el uso que ve la agencia (sin ids: /unidad/abc -> /unidad). */
function useScreenTracking(signedIn: boolean) {
  const pathname = usePathname();
  useEffect(() => {
    setCurrentScreen(pathname);
    if (signedIn) track("pantalla", pathname.replace(/\/[0-9a-f-]{8,}$/i, ""));
  }, [pathname, signedIn]);
  useEffect(() => {
    if (!signedIn) return;
    track("abrir");
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") track("abrir");
    });
    return () => sub.remove();
  }, [signedIn]);
}

function useNotifications(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || Platform.OS === "web") return;
    let remove = () => {};
    // Se cargan aca (y no arriba) para que la vista web no toque modulos nativos.
    void Promise.all([import("@/lib/push"), import("expo-notifications")]).then(([push, Notifications]) => {
      // Sin pedir permiso: eso se hace explicado, en la bienvenida o en Cuenta.
      push.registerPush().catch(() => undefined);
      // Tocar un aviso abre lo que corresponde: la respuesta, la unidad, los recordatorios o la búsqueda.
      const sub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = (response.notification.request.content.data ?? {}) as { screen?: string; requestId?: string; unit?: string; q?: string; marca?: string };
        if (data.unit) router.push({ pathname: "/unidad/[id]", params: { id: String(data.unit) } });
        else if (data.screen === "consultas" && data.requestId) router.push({ pathname: "/consulta/[id]", params: { id: String(data.requestId) } });
        else if (data.screen === "consultas") router.navigate("/(tabs)/consultas");
        else if (data.screen === "recordatorios") router.push("/recordatorios");
        else if (data.screen === "favoritos") router.push("/favoritos");
        else if (data.screen === "catalogo") router.navigate({ pathname: "/(tabs)/catalogo", params: { q: data.q ?? "", marca: data.marca ?? "" } });
      });
      remove = () => sub.remove();
    });
    return () => remove();
  }, [signedIn]);
}

function RootStack() {
  const { ready, signedIn, guest } = useSession();
  useNotifications(signedIn);
  useScreenTracking(signedIn);
  if (!ready) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: color.bg },
        headerTintColor: color.text,
        headerTitleStyle: { fontFamily: font.display, fontSize: 19 },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: color.bg },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      {/* Con cuenta o como invitado. Si no, se abre el ingreso (sin redirectTo iria a la primera pantalla libre, que es activar). */}
      <Stack.Protected guard={signedIn || guest} redirectTo="/ingresar">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="comparar" options={{ title: "Comparar" }} />
        <Stack.Screen name="favoritos" options={{ title: "Favoritos" }} />
        <Stack.Screen name="sucursales" options={{ title: "Sucursales y horarios" }} />
      </Stack.Protected>
      {/* Lo que es del cliente. */}
      <Stack.Protected guard={signedIn} redirectTo="/ingresar">
        <Stack.Screen name="registro" options={{ title: "Cargar en la libreta", presentation: "modal" }} />
        <Stack.Screen name="nueva-consulta" options={{ title: "Nueva consulta", presentation: "modal" }} />
        <Stack.Screen name="consignar" options={{ title: "Dejar mi auto en consignación", presentation: "modal" }} />
        <Stack.Screen name="consulta/[id]" options={{ title: "Consulta" }} />
        <Stack.Screen name="recordatorios" options={{ title: "Recordatorios" }} />
        <Stack.Screen name="password" options={{ title: "Cambiar contraseña" }} />
        <Stack.Screen name="reportar" options={{ title: "Reportar un problema", presentation: "modal" }} />
        <Stack.Screen name="busquedas" options={{ title: "Búsquedas guardadas" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="ingresar" options={{ headerShown: false }} />
        <Stack.Screen name="recuperar" options={{ title: "" }} />
      </Stack.Protected>
      {/* Siempre disponibles: el link compartido de una unidad lo puede abrir cualquiera, y el del QR
          de activar puede llegar con la sesion abierta. */}
      <Stack.Screen name="unidad/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="contacto" options={{ title: "Dejanos tus datos", presentation: "modal" }} />
      <Stack.Screen name="activar" options={{ title: "" }} />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
    BarlowSemiCondensed_600SemiBold,
    BarlowSemiCondensed_700Bold,
    BarlowSemiCondensed_800ExtraBold,
  });

  return (
    <SafeAreaProvider style={{ backgroundColor: color.bg }}>
      <SessionProvider>
        <StatusBar style="light" />
        {fontsLoaded || fontError ? (
          <View style={{ flex: 1, backgroundColor: color.bg }}>
            <RootStack />
            <Welcome />
            <BiometricLock />
            <ToastHost />
          </View>
        ) : (
          <Loading />
        )}
      </SessionProvider>
    </SafeAreaProvider>
  );
}

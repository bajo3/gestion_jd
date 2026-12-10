import { useEffect } from "react";
import { Platform, View } from "react-native";
import { Stack, router } from "expo-router";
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
import { color, font } from "@/theme";

function useNotifications(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || Platform.OS === "web") return;
    let remove = () => {};
    // Se cargan aca (y no arriba) para que la vista web no toque modulos nativos.
    void Promise.all([import("@/lib/push"), import("expo-notifications")]).then(([push, Notifications]) => {
      push.registerPush().catch(() => undefined);
      // Tocar un aviso de respuesta abre Consultas.
      const sub = Notifications.addNotificationResponseReceivedListener((response) => {
        const screen = response.notification.request.content.data?.screen;
        if (screen === "consultas") router.navigate("/(tabs)/consultas");
      });
      remove = () => sub.remove();
    });
    return () => remove();
  }, [signedIn]);
}

function RootStack() {
  const { ready, signedIn } = useSession();
  useNotifications(signedIn);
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
      {/* Sin sesion se abre el ingreso con DNI y contraseña (sin redirectTo iria a la primera pantalla libre, que es activar). */}
      <Stack.Protected guard={signedIn} redirectTo="/ingresar">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="registro" options={{ title: "Cargar en la libreta", presentation: "modal" }} />
        <Stack.Screen name="nueva-consulta" options={{ title: "Nueva consulta", presentation: "modal" }} />
        <Stack.Screen name="consignar" options={{ title: "Dejar mi auto en consignación", presentation: "modal" }} />
        <Stack.Screen name="unidad/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="favoritos" options={{ title: "Favoritos" }} />
        <Stack.Screen name="recordatorios" options={{ title: "Recordatorios" }} />
        <Stack.Screen name="password" options={{ title: "Cambiar contraseña" }} />
        <Stack.Screen name="sucursales" options={{ title: "Sucursales y horarios" }} />
        <Stack.Screen name="reportar" options={{ title: "Reportar un problema", presentation: "modal" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo="/">
        <Stack.Screen name="ingresar" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Activar queda siempre disponible: el link del QR puede llegar con la sesion abierta. */}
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

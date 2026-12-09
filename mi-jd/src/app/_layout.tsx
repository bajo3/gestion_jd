import { useEffect } from "react";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { SessionProvider, useSession } from "@/lib/session";
import { registerPush } from "@/lib/push";
import { Loading, colors } from "@/components/ui";

function RootStack() {
  const { ready, signedIn } = useSession();

  useEffect(() => {
    if (!signedIn) return;
    registerPush().catch(() => undefined);
    // Tocar un aviso de respuesta abre Consultas.
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response.notification.request.content.data?.screen;
      if (screen === "consultas") router.navigate("/(tabs)/consultas");
    });
    return () => sub.remove();
  }, [signedIn]);

  if (!ready) return <Loading />;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: "minimal",
      }}
    >
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="registro" options={{ title: "Cargar en la libreta", presentation: "modal" }} />
        <Stack.Screen name="nueva-consulta" options={{ title: "Nueva consulta", presentation: "modal" }} />
        <Stack.Screen name="unidad/[id]" options={{ title: "" }} />
        <Stack.Screen name="favoritos" options={{ title: "Favoritos" }} />
        <Stack.Screen name="recordatorios" options={{ title: "Recordatorios" }} />
        <Stack.Screen name="password" options={{ title: "Cambiar contraseña" }} />
        <Stack.Screen name="sucursales" options={{ title: "Sucursales" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="ingresar" options={{ headerShown: false }} />
      </Stack.Protected>
      {/* Activar queda siempre disponible: el link del QR puede llegar con la sesion abierta. */}
      <Stack.Screen name="activar" options={{ title: "Activar Mi JD" }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootStack />
    </SessionProvider>
  );
}

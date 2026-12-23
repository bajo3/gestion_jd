import { StyleSheet, type ColorValue } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSession } from "@/lib/session";
import { haptic } from "@/lib/haptics";
import type { IconName } from "@/components/ui";
import { color, font } from "@/theme";

function icon(active: IconName, idle: IconName) {
  return ({ color: tint, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons name={focused ? active : idle} color={focused ? color.brand : (tint as string)} size={23} />
  );
}

export default function TabsLayout() {
  const { unread, signedIn } = useSession();
  // Sin cuenta no hay auto ni consultas: esas pestañas no aparecen.
  const own = signedIn ? undefined : null;
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: color.bg,
          borderTopColor: color.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
        },
        tabBarActiveTintColor: color.text,
        tabBarInactiveTintColor: color.textFaint,
        tabBarLabelStyle: { fontFamily: font.semibold, fontSize: 11, lineHeight: 14, minHeight: 14, marginTop: 2 },
        tabBarBadgeStyle: { backgroundColor: "#059669", color: "#FFFFFF", fontFamily: font.bold, fontSize: 11 },
      }}
      screenListeners={{ tabPress: () => haptic.select() }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio", tabBarIcon: icon("home", "home-outline") }} />
      <Tabs.Screen name="auto" options={{ title: "Mi auto", href: own, tabBarIcon: icon("car-sport", "car-sport-outline") }} />
      <Tabs.Screen name="catalogo" options={{ title: "Catálogo", tabBarIcon: icon("search", "search-outline") }} />
      <Tabs.Screen
        name="consultas"
        options={{
          title: "Consultas",
          href: own,
          tabBarIcon: icon("chatbubbles", "chatbubbles-outline"),
          tabBarBadge: unread.length ? unread.length : undefined,
        }}
      />
      <Tabs.Screen name="mas" options={{ title: "Cuenta", tabBarIcon: icon("person-circle", "person-circle-outline") }} />
    </Tabs>
  );
}

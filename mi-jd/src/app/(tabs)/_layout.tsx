import type { ColorValue } from "react-native";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { colors } from "@/components/ui";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function icon(name: IconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.bg, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Inicio", tabBarIcon: icon("home") }} />
      <Tabs.Screen name="auto" options={{ title: "Mi auto", tabBarIcon: icon("car-sport") }} />
      <Tabs.Screen name="catalogo" options={{ title: "Catálogo", tabBarIcon: icon("pricetags") }} />
      <Tabs.Screen name="consultas" options={{ title: "Consultas", tabBarIcon: icon("chatbubbles") }} />
      <Tabs.Screen name="mas" options={{ title: "Más", tabBarIcon: icon("menu") }} />
    </Tabs>
  );
}

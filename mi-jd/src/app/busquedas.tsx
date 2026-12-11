import { View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { relative } from "@/lib/format";
import { searchLabel, useSavedSearches } from "@/lib/searches";
import { EmptyState, IconButton, ListGroup, Screen, T } from "@/components/ui";
import { color, space } from "@/theme";

/** Las búsquedas de "Avisame cuando entre": se ven y se borran acá. */
export default function Busquedas() {
  const { searches, remove } = useSavedSearches();

  if (!searches.length) {
    return (
      <Screen contentStyle={{ flexGrow: 1, justifyContent: "center" }}>
        <EmptyState
          icon="notifications-outline"
          title="No tenés búsquedas guardadas"
          text='Buscá un auto en el catálogo y tocá "Avisame": te mandamos una notificación cuando entre uno así.'
          action="Ir al catálogo"
          onAction={() => router.navigate("/(tabs)/catalogo")}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <T tone="muted">Te avisamos con una notificación cuando entra un auto que coincide. Revisamos todas las mañanas.</T>
      <ListGroup>
        {searches.map((s) => (
          <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg }}>
            <Ionicons name="notifications-outline" size={20} color={color.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="bodyStrong" numberOfLines={1}>{searchLabel(s)}</T>
              <T variant="caption" tone="muted">
                {s.avisos ? `${s.avisos} ${s.avisos === 1 ? "aviso" : "avisos"} · ` : ""}Guardada {relative(s.created_at)}
              </T>
            </View>
            <IconButton icon="search-outline" label="Ver en el catálogo" onPress={() => router.navigate({ pathname: "/(tabs)/catalogo", params: { q: s.texto, marca: s.marca } })} />
            <IconButton icon="trash-outline" label="Borrar búsqueda" onPress={() => void remove(s.id)} />
          </View>
        ))}
      </ListGroup>
    </Screen>
  );
}

import { useCallback, useState } from "react";
import { View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useSession } from "@/lib/session";
import { catalogTitle, useCatalog } from "@/lib/catalog";
import { OfflineNotice } from "@/components/OfflineNotice";
import { RequestCard } from "@/components/RequestCard";
import { EmptyState, LargeTitle, Screen, Section, Segmented } from "@/components/ui";
import { ActionTile } from "@/components/ActionTile";
import { space } from "@/theme";

type Filter = "todas" | "abiertas" | "respondidas";

export default function Consultas() {
  const { me, loading, refresh, unread, markSeen } = useSession();
  const { items } = useCatalog();
  const [filter, setFilter] = useState<Filter>("todas");
  // Lo que estaba sin leer al entrar sigue marcado mientras la pantalla esta abierta.
  const [highlight, setHighlight] = useState<Set<string>>(new Set());

  useFocusEffect(
    useCallback(() => {
      if (unread.length) {
        setHighlight(new Set(unread.map((r) => r.id)));
        markSeen();
      }
    }, [unread, markSeen]),
  );

  // Primero lo último que se movió: una respuesta nueva en una consulta vieja queda arriba.
  const requests = [...(me?.requests ?? [])].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const list = requests.filter((r) =>
    filter === "abiertas" ? r.estado === "nueva" || r.estado === "en_curso" : filter === "respondidas" ? Boolean(r.respuesta) : true,
  );
  const unitTitle = (id: string | null) => {
    const unit = id ? items.find((i) => i.id === id) : null;
    return unit ? catalogTitle(unit) : undefined;
  };

  return (
    <Screen refreshing={loading} onRefresh={() => void refresh()}>
      <LargeTitle
        title="Consultas"
        subtitle="Te respondemos por acá y te avisamos con una notificación."
      />
      <OfflineNotice />

      <View style={{ flexDirection: "row", gap: space.sm }}>
        <ActionTile icon="chatbubble-ellipses-outline" title="Consulta o reclamo" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "postventa" } })} />
        <ActionTile icon="pricetag-outline" title="Cotizar mi auto" onPress={() => router.push({ pathname: "/nueva-consulta", params: { tipo: "tasacion" } })} />
        <ActionTile icon="storefront-outline" title="Dejarlo en consignación" onPress={() => router.push("/consignar")} />
      </View>

      {requests.length ? (
        <Section title="Historial">
          {requests.length > 2 ? (
            <Segmented<Filter>
              value={filter}
              onChange={setFilter}
              options={[
                { value: "todas", label: "Todas" },
                { value: "abiertas", label: "Abiertas" },
                { value: "respondidas", label: "Respondidas" },
              ]}
            />
          ) : null}
          {list.map((r) => <RequestCard key={r.id} request={r} unread={highlight.has(r.id)} unitTitle={r.tipo === "consignacion" ? undefined : unitTitle(r.price_list_id)} />)}
          {!list.length ? <EmptyState icon="file-tray-outline" title={filter === "abiertas" ? "No tenés consultas abiertas" : "Todavía no hay respuestas"} /> : null}
        </Section>
      ) : me ? (
        <EmptyState icon="chatbubbles-outline" title="Todavía no hiciste consultas" text="Preguntá lo que necesites del auto o pedí que lo tasemos. Las respuestas quedan guardadas acá." />
      ) : null}
    </Screen>
  );
}

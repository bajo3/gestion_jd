import { useState } from "react";
import { Image, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { catalogTitle, priceLines, useCatalog } from "@/lib/catalog";
import { useSession } from "@/lib/session";
import { Button, Card, Empty, ErrorText, P, Screen, colors } from "@/components/ui";

export default function Unidad() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, loading } = useCatalog();
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState<"" | "fav" | "consulta">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const item = items.find((i) => i.id === id);
  const isFavorite = Boolean(me?.favorites.some((f) => f.price_list_id === id));
  const asked = me?.requests.some((r) => r.price_list_id === id && (r.estado === "nueva" || r.estado === "en_curso"));

  if (!item) return <Screen edges={[]}>{loading ? null : <Empty>Esta unidad ya no está publicada.</Empty>}</Screen>;

  async function toggleFavorite() {
    setBusy("fav");
    setError("");
    try {
      if (isFavorite) await api.removeFavorite(item!.id);
      else await api.addFavorite(item!.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setBusy("");
    }
  }

  async function interested() {
    setBusy("consulta");
    setError("");
    try {
      await api.addRequest({ tipo: "consulta_unidad", price_list_id: item!.id });
      setNotice("¡Listo! Un vendedor te va a contactar por esta unidad.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar.");
    } finally {
      setBusy("");
    }
  }

  const details: [string, string | null][] = [
    ["Año", item.year_label],
    ["Kilómetros", item.km_label],
    ["Versión", item.version],
    ["Color", item.color],
    ["Combustible", item.fuel],
    ["Caja", item.gearbox],
  ];

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title: catalogTitle(item) }} />
      {item.photo_url ? <Image source={{ uri: item.photo_url }} style={{ width: "100%", height: 240, borderRadius: 18 }} resizeMode="cover" /> : null}
      <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>{catalogTitle(item)}</Text>
      {priceLines(item).map((line) => <Text key={line} style={{ color: colors.text, fontSize: 18, fontWeight: "700" }}>{line}</Text>)}
      <Card>
        {details.filter(([, v]) => v).map(([label, value]) => (
          <View key={label} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ color: colors.muted }}>{label}</Text>
            <Text style={{ color: colors.text, fontWeight: "600" }}>{value}</Text>
          </View>
        ))}
      </Card>
      <ErrorText>{error}</ErrorText>
      {notice ? <P style={{ color: colors.ok }}>{notice}</P> : null}
      <Button
        title={asked ? "Ya consultaste por esta unidad" : "Me interesa"}
        disabled={Boolean(asked)}
        loading={busy === "consulta"}
        onPress={() => void interested()}
      />
      <Button
        variant="secondary"
        title={isFavorite ? "Quitar de favoritos" : "Guardar en favoritos"}
        loading={busy === "fav"}
        onPress={() => void toggleFavorite()}
      />
      <P muted style={{ fontSize: 13 }}>Si guardás la unidad en favoritos, te avisamos si baja de precio.</P>
    </Screen>
  );
}

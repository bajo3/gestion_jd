import { useMemo, useState } from "react";
import { router } from "expo-router";
import { useCatalog } from "@/lib/catalog";
import { CatalogCard } from "@/components/CatalogCard";
import { Button, Chip, Empty, ErrorText, Field, P, Row, Screen, Title } from "@/components/ui";

export default function Catalogo() {
  const { items, loading, error, reload } = useCatalog();
  const [brand, setBrand] = useState("");
  const [query, setQuery] = useState("");
  const brands = useMemo(() => [...new Set(items.map((i) => i.brand))].sort(), [items]);
  const q = query.trim().toLowerCase();
  const visible = items.filter(
    (i) => (!brand || i.brand === brand) && (!q || `${i.brand} ${i.unit} ${i.version ?? ""} ${i.year_label ?? ""}`.toLowerCase().includes(q)),
  );

  return (
    <Screen refreshing={loading} onRefresh={() => void reload()}>
      <Title>Catálogo</Title>
      <P muted>Unidades disponibles en la agencia.</P>
      <Button variant="secondary" title="Mis favoritos" onPress={() => router.push("/favoritos")} />
      <Field label="Buscar" value={query} onChangeText={setQuery} placeholder="Modelo, versión o año" />
      {brands.length > 1 ? (
        <Row>
          <Chip label="Todas" active={!brand} onPress={() => setBrand("")} />
          {brands.map((b) => <Chip key={b} label={b} active={brand === b} onPress={() => setBrand(b)} />)}
        </Row>
      ) : null}
      <ErrorText>{error}</ErrorText>
      {visible.map((item) => <CatalogCard key={item.id} item={item} />)}
      {!loading && !visible.length ? <Empty>No hay unidades con ese filtro.</Empty> : null}
    </Screen>
  );
}

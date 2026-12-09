import { useCatalog, referencePrice } from "@/lib/catalog";
import { useSession } from "@/lib/session";
import { money } from "@/lib/format";
import { CatalogCard } from "@/components/CatalogCard";
import { Empty, Screen } from "@/components/ui";

export default function Favoritos() {
  const { me, refresh } = useSession();
  const { items, loading, reload } = useCatalog();
  const favorites = me?.favorites ?? [];
  const list = favorites
    .map((f) => ({ fav: f, item: items.find((i) => i.id === f.price_list_id) }))
    .filter((x) => x.item);

  return (
    <Screen edges={[]} refreshing={loading} onRefresh={() => void Promise.all([refresh(), reload()])}>
      {list.map(({ fav, item }) => {
        const now = referencePrice(item!);
        const dropped = fav.precio_al_guardar && now && now < fav.precio_al_guardar;
        return (
          <CatalogCard
            key={item!.id}
            item={item!}
            note={dropped ? `Bajó: antes ${money(fav.precio_al_guardar, item!.currency)}` : undefined}
          />
        );
      })}
      {!loading && !list.length ? <Empty>Todavía no guardaste unidades. Tocá “Guardar en favoritos” en el catálogo.</Empty> : null}
    </Screen>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Heart, ImageOff, Loader2, MessageSquare, Pencil, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { displayCase, formatPrice } from "@/lib/priceList";
import { countFavoritesByUnit, countInquiriesByUnit, isSoldMark } from "@/services/miJdService";
import { listPriceListItems, setPriceListItemPublic } from "@/services/priceListService";
import type { PriceListItem } from "@/types/priceList";

type Filter = "en_app" | "sin_fotos" | "ocultas" | "vendidas" | "";

function photosOf(item: PriceListItem) {
  if (item.photos.length) return item.photos;
  return item.photoUrl ? [item.photoUrl] : [];
}

function kmText(label: string) {
  const value = label.trim();
  if (!value) return "";
  if (/km/i.test(value)) return value;
  const digits = value.replace(/\D/g, "");
  return digits && /^[\d.,\s]+$/.test(value) ? `${Number(digits).toLocaleString("es-AR")} km` : value;
}

function inApp(item: PriceListItem) {
  return item.isPublic && !isSoldMark(item.controlMark);
}

/** Mi JD > Catalogo: que unidades ve el cliente en la app, con fotos, favoritos y consultas. */
export function CatalogoTab({ onChange }: { onChange?: () => void }) {
  const [items, setItems] = useState<PriceListItem[]>([]);
  const [favorites, setFavorites] = useState<Record<string, number>>({});
  const [inquiries, setInquiries] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("en_app");
  const [saving, setSaving] = useState<string | null>(null);

  // setState solo dentro de callbacks de la promesa: se puede llamar desde el efecto de carga.
  const fetchAll = useCallback(
    () =>
      Promise.all([listPriceListItems(), countFavoritesByUnit().catch(() => ({})), countInquiriesByUnit().catch(() => ({}))])
        .then(([list, favs, asks]) => {
          setItems(list);
          setFavorites(favs);
          setInquiries(asks);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo cargar el catálogo."))
        .finally(() => setLoading(false)),
    [],
  );

  const load = useCallback(() => {
    setLoading(true);
    return fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  async function togglePublic(item: PriceListItem) {
    setSaving(item.id);
    setError("");
    try {
      await setPriceListItemPublic(item.id, !item.isPublic);
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, isPublic: !item.isPublic } : entry)));
      onChange?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(null);
    }
  }

  const counts = useMemo(
    () => ({
      en_app: items.filter(inApp).length,
      sin_fotos: items.filter((i) => inApp(i) && !photosOf(i).length).length,
      ocultas: items.filter((i) => !i.isPublic && !isSoldMark(i.controlMark)).length,
      vendidas: items.filter((i) => isSoldMark(i.controlMark)).length,
    }),
    [items],
  );

  const visible = useMemo(() => {
    const search = term.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "en_app" && !inApp(item)) return false;
      if (filter === "sin_fotos" && (!inApp(item) || photosOf(item).length)) return false;
      if (filter === "ocultas" && (item.isPublic || isSoldMark(item.controlMark))) return false;
      if (filter === "vendidas" && !isSoldMark(item.controlMark)) return false;
      if (!search) return true;
      return [item.brand, item.unit, item.version, item.yearLabel, item.color].join(" ").toLowerCase().includes(search);
    });
  }, [items, term, filter]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Sale de la lista de precios: el cliente ve las unidades marcadas para la app que no están vendidas. Precios, datos y fotos se editan en la lista de precios.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar marca, modelo, año o color" />
        </div>
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="en_app">En la app ({counts.en_app})</option>
          <option value="sin_fotos">En la app sin fotos ({counts.sin_fotos})</option>
          <option value="ocultas">Ocultas ({counts.ocultas})</option>
          <option value="vendidas">Vendidas ({counts.vendidas})</option>
          <option value="">Todas ({items.length})</option>
        </Select>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
      ) : visible.length ? (
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {visible.map((item) => {
            const photos = photosOf(item);
            const sold = isSoldMark(item.controlMark);
            const shown = inApp(item);
            const favs = favorites[item.id] ?? 0;
            const asks = inquiries[item.id] ?? 0;
            return (
              <Card key={item.id} className={cn(!shown && "opacity-80")}>
                <CardContent className="flex gap-3 p-3">
                  <div className="h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {photos[0] ? (
                      <img src={photos[0]} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
                        <ImageOff className="h-5 w-5" />Sin fotos
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <p className="truncate font-semibold text-slate-950">
                      {displayCase(item.brand)} {displayCase(item.unit)}{item.yearLabel ? ` ${item.yearLabel}` : ""}
                    </p>
                    <p className="truncate text-xs text-slate-500">{[item.version, kmText(item.kmLabel), item.color].filter(Boolean).join(" · ") || " "}</p>
                    <p className="text-sm font-semibold text-slate-900">{formatPrice(item.cashPrice ?? item.listPrice, item.currency)}</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {sold ? (
                        <Badge className="border-slate-200 bg-slate-100 text-slate-600">Vendida</Badge>
                      ) : shown ? (
                        <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">En la app</Badge>
                      ) : (
                        <Badge className="border-slate-200 bg-slate-50 text-slate-500">Oculta</Badge>
                      )}
                      <span className="text-xs text-slate-500">{photos.length} {photos.length === 1 ? "foto" : "fotos"}</span>
                      {favs ? <span className="inline-flex items-center gap-1 text-xs text-fuchsia-700"><Heart className="h-3 w-3" />{favs}</span> : null}
                      {asks ? <span className="inline-flex items-center gap-1 text-xs text-slate-600"><MessageSquare className="h-3 w-3" />{asks}</span> : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!sold ? (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            className="h-4 w-4 rounded border-slate-300"
                            checked={item.isPublic}
                            disabled={saving === item.id}
                            onChange={() => void togglePublic(item)}
                          />
                          Mostrar en la app
                        </label>
                      ) : null}
                      <Link to={`/lista-precios?unidad=${item.id}`} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:underline">
                        <Pencil className="h-3 w-3" />Editar y fotos
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay unidades con esos filtros.</p>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CarFront, ExternalLink, Images, Inbox, Loader2, RefreshCw, Settings, Smartphone, Store, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { MiJdAccessCard } from "@/components/mijd/MiJdAccessCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn, formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import { MI_JD_ANDROID_PACKAGE, miJdActivationUrl } from "@/lib/miJd";
import { priceListItemStatus } from "@/lib/priceList";
import { listClients } from "@/services/clientsService";
import { countOpenClientRequests, getMiJdStatusMany, listDeliveredVehicles, type MiJdAccountStatus, type MiJdDeliveredVehicle } from "@/services/miJdService";
import { listPriceListItems, setPriceListPublic } from "@/services/priceListService";
import { SolicitudesPage } from "@/pages/SolicitudesPage";
import type { Client } from "@/types/clients";
import type { PriceListItem } from "@/types/priceList";

const TABS = [
  { id: "resumen", label: "Resumen", icon: Smartphone },
  { id: "clientes", label: "Clientes y accesos", icon: Users },
  { id: "solicitudes", label: "Solicitudes", icon: Inbox },
  { id: "catalogo", label: "Catálogo", icon: Store },
  { id: "autos", label: "Autos de clientes", icon: CarFront },
  { id: "configuracion", label: "Configuración", icon: Settings },
] as const;

type TabId = (typeof TABS)[number]["id"];

const PAGE = 60;

function isTab(value: string | null): value is TabId {
  return TABS.some((t) => t.id === value);
}

/** Una unidad se ve en la app si está publicada y no figura como vendida. */
function inApp(item: PriceListItem) {
  return item.isPublic && priceListItemStatus(item) !== "vendido";
}

function accessState(status: MiJdAccountStatus | undefined) {
  if (status?.activatedAt) return { key: "activa", label: "App activa", className: "bg-emerald-100 text-emerald-800" } as const;
  if (status?.codePending) return { key: "pendiente", label: "Código enviado", className: "bg-amber-100 text-amber-800" } as const;
  return { key: "sin", label: "Sin acceso", className: "bg-slate-100 text-slate-600" } as const;
}

function useLoader<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const run = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await load());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar.");
    } finally {
      setLoading(false);
    }
  }, [load]);
  useEffect(() => {
    void run();
  }, [run]);
  return { data, loading, error, reload: run, setData };
}

async function loadClientsWithStatus() {
  const clients = await listClients();
  const status = await getMiJdStatusMany(clients.map((c) => c.id));
  return { clients, status };
}

async function loadCatalog() {
  return listPriceListItems();
}

function Loading() {
  return <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>;
}

function ErrorBox({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{children}</p>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">{children}</p>;
}

// Resumen ---------------------------------------------------------------------------------------

function Stat({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: string; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-950">{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
    </button>
  );
}

function ResumenTab({ go }: { go: (tab: TabId) => void }) {
  const clients = useLoader(loadClientsWithStatus);
  const catalog = useLoader(loadCatalog);
  const vehicles = useLoader(listDeliveredVehicles);
  const requests = useLoader(countOpenClientRequests);

  const access = useMemo(() => {
    const values = Object.values(clients.data?.status ?? {});
    return { activas: values.filter((s) => s.activatedAt).length, pendientes: values.filter((s) => !s.activatedAt && s.codePending).length };
  }, [clients.data]);
  const visible = useMemo(() => (catalog.data ?? []).filter(inApp), [catalog.data]);
  const n = (loading: boolean, value: number) => (loading ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : value);

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Clientes con la app" value={n(clients.loading, access.activas)} hint={`${access.pendientes} con código sin usar`} onClick={() => go("clientes")} />
        <Stat label="Solicitudes abiertas" value={n(requests.loading, requests.data ?? 0)} hint="Consultas, reclamos, tasaciones y consignaciones" onClick={() => go("solicitudes")} />
        <Stat label="Unidades en el catálogo" value={n(catalog.loading, visible.length)} hint={`${visible.filter((i) => !i.photos.length && !i.photoUrl).length} sin fotos`} onClick={() => go("catalogo")} />
        <Stat label="Autos en libretas" value={n(vehicles.loading, vehicles.data?.length ?? 0)} hint={`${(vehicles.data ?? []).filter((v) => v.records).length} con registros cargados`} onClick={() => go("autos")} />
        <Stat label="Clientes en la base" value={n(clients.loading, clients.data?.clients.length ?? 0)} hint="Se les puede generar el acceso" onClick={() => go("clientes")} />
        <Stat label="Configuración" value={<Settings className="h-6 w-6 text-slate-400" />} hint="App, links de activación y descarga" onClick={() => go("configuracion")} />
      </div>
      {clients.error || catalog.error || vehicles.error || requests.error ? (
        <ErrorBox>{clients.error || catalog.error || vehicles.error || requests.error}</ErrorBox>
      ) : null}
    </div>
  );
}

// Clientes y accesos ----------------------------------------------------------------------------

function ClientRow({ client, status }: { client: Client; status: MiJdAccountStatus | undefined }) {
  const [open, setOpen] = useState(false);
  const state = accessState(status);
  return (
    <div className="border-b border-slate-100 last:border-0">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium text-slate-900">{client.nombre || "Sin nombre"}</div>
          <div className="text-xs text-slate-500">
            DNI {client.dni || "—"}
            {status?.lastLoginAt ? ` · último ingreso ${formatDateTime(status.lastLoginAt)}` : ""}
          </div>
        </div>
        <Badge className={state.className}>{state.label}</Badge>
        <Button variant="outline" onClick={() => setOpen((v) => !v)}>{open ? "Cerrar" : state.key === "activa" ? "Acceso" : "Dar acceso"}</Button>
        <Link to={`/ventas/clientes/${client.id}`} className="text-sm text-slate-600 underline-offset-2 hover:underline">Ficha</Link>
      </div>
      {open ? (
        <div className="px-4 pb-4">
          <MiJdAccessCard clientId={client.id} clientName={client.nombre} dni={client.dni} phone={client.celular || client.telefono} />
        </div>
      ) : null}
    </div>
  );
}

function ClientesTab() {
  const { data, loading, error, reload } = useLoader(loadClientsWithStatus);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"" | "activa" | "pendiente" | "sin">("");
  const [limit, setLimit] = useState(PAGE);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return (data?.clients ?? []).filter((c) => {
      if (filter && accessState(data?.status[c.id]).key !== filter) return false;
      if (!q) return true;
      return c.nombre.toLowerCase().includes(q) || (digits.length > 2 && c.dni.replace(/\D/g, "").includes(digits));
    });
  }, [data, query, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input className="w-full sm:w-72" placeholder="Buscar por nombre o DNI" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="">Todos</option>
          <option value="activa">Con la app activa</option>
          <option value="pendiente">Código sin usar</option>
          <option value="sin">Sin acceso</option>
        </Select>
        <span className="text-sm text-slate-500">{loading ? "" : `${rows.length} cliente${rows.length === 1 ? "" : "s"}`}</span>
        <Button variant="outline" className="ml-auto" onClick={() => void reload()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </div>
      <p className="text-sm text-slate-600">
        Cada cliente entra a Mi JD con su DNI y un código que se genera acá (o al finalizar la venta). El código se manda por WhatsApp o con el QR y vence en 30 días.
      </p>
      {error ? <ErrorBox>{error}</ErrorBox> : null}
      {loading ? (
        <Loading />
      ) : rows.length ? (
        <Card>
          <CardContent className="p-0">
            {rows.slice(0, limit).map((c) => <ClientRow key={c.id} client={c} status={data?.status[c.id]} />)}
          </CardContent>
        </Card>
      ) : (
        <Empty>No hay clientes con esos filtros.</Empty>
      )}
      {rows.length > limit ? <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)}>Mostrar más</Button> : null}
    </div>
  );
}

// Catálogo --------------------------------------------------------------------------------------

function CatalogoTab() {
  const { data, loading, error, reload, setData } = useLoader(loadCatalog);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"" | "app" | "ocultas" | "sinfotos" | "vendidas">("app");
  const [saving, setSaving] = useState<string | null>(null);
  const [saveError, setSaveError] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((item) => {
      const sold = priceListItemStatus(item) === "vendido";
      if (filter === "app" && !inApp(item)) return false;
      if (filter === "ocultas" && (item.isPublic || sold)) return false;
      if (filter === "sinfotos" && (!inApp(item) || item.photos.length || item.photoUrl)) return false;
      if (filter === "vendidas" && !sold) return false;
      if (!q) return true;
      return [item.brand, item.unit, item.version, item.yearLabel].join(" ").toLowerCase().includes(q);
    });
  }, [data, query, filter]);

  async function toggle(item: PriceListItem) {
    setSaving(item.id);
    setSaveError("");
    try {
      await setPriceListPublic(item.id, !item.isPublic);
      setData((list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, isPublic: !item.isPublic } : i)));
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input className="w-full sm:w-72" placeholder="Buscar marca, modelo o año" value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          <option value="app">Se ven en la app</option>
          <option value="sinfotos">En la app sin fotos</option>
          <option value="ocultas">Ocultas</option>
          <option value="vendidas">Vendidas</option>
          <option value="">Todas</option>
        </Select>
        <span className="text-sm text-slate-500">{loading ? "" : `${rows.length} unidad${rows.length === 1 ? "" : "es"}`}</span>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => void reload()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
          <Link to="/lista-precios"><Button variant="outline"><Images className="mr-2 h-4 w-4" />Precios y fotos</Button></Link>
        </div>
      </div>
      <p className="text-sm text-slate-600">
        El catálogo de la app sale de la lista de precios: se ven las unidades publicadas que no están vendidas. Precios, datos y fotos se editan en Lista de precios.
      </p>
      {error || saveError ? <ErrorBox>{error || saveError}</ErrorBox> : null}
      {loading ? (
        <Loading />
      ) : rows.length ? (
        <Card>
          <CardContent className="p-0">
            {rows.map((item) => {
              const cover = item.photos[0] || item.photoUrl;
              const sold = priceListItemStatus(item) === "vendido";
              const price = item.cashPrice ?? item.listPrice;
              return (
                <div key={item.id} className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {cover ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-[11px] text-slate-400">Sin foto</div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900">{[item.brand, item.unit, item.version].filter(Boolean).join(" ")}</div>
                    <div className="text-xs text-slate-500">
                      {[item.yearLabel, item.kmLabel, price ? formatCurrency(price, item.currency) : "Sin precio", `${item.photos.length || (item.photoUrl ? 1 : 0)} foto${item.photos.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  {sold ? <Badge className="bg-slate-100 text-slate-600">Vendida</Badge> : null}
                  <label className={cn("flex items-center gap-2 text-sm", sold ? "text-slate-400" : "text-slate-700")}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-slate-900"
                      checked={item.isPublic}
                      disabled={saving === item.id}
                      onChange={() => void toggle(item)}
                    />
                    Publicada
                  </label>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        <Empty>No hay unidades con esos filtros.</Empty>
      )}
    </div>
  );
}

// Autos de clientes -----------------------------------------------------------------------------

function AutosTab() {
  const { data, loading, error, reload } = useLoader(listDeliveredVehicles);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((v: MiJdDeliveredVehicle) => !q || [v.label, v.plate, v.clientName].join(" ").toLowerCase().includes(q));
  }, [data, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input className="w-full sm:w-72" placeholder="Buscar auto, patente o cliente" value={query} onChange={(e) => setQuery(e.target.value)} />
        <span className="text-sm text-slate-500">{loading ? "" : `${rows.length} auto${rows.length === 1 ? "" : "s"}`}</span>
        <Button variant="outline" className="ml-auto" onClick={() => void reload()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </div>
      <p className="text-sm text-slate-600">
        Los autos que cada cliente ve en su libreta: los de sus ventas finalizadas. Desde la ficha del auto se cargan services, se ven los registros del cliente y se eligen qué documentos ve.
      </p>
      {error ? <ErrorBox>{error}</ErrorBox> : null}
      {loading ? (
        <Loading />
      ) : rows.length ? (
        <Card>
          <CardContent className="p-0">
            {rows.slice(0, limit).map((v) => (
              <div key={`${v.clientId}-${v.vehicleId}`} className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-900">{v.label}{v.plate ? ` · ${v.plate}` : ""}</div>
                  <div className="text-xs text-slate-500">
                    <Link to={`/ventas/clientes/${v.clientId}`} className="underline-offset-2 hover:underline">{v.clientName || "Cliente"}</Link>
                    {v.deliveredAt ? ` · entregado ${formatDate(v.deliveredAt)}` : ""}
                  </div>
                </div>
                <Badge className={v.records ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}>
                  {v.records ? `${v.records} registro${v.records === 1 ? "" : "s"}` : "Libreta vacía"}
                </Badge>
                <Link to={`/autos/${v.vehicleId}`}><Button variant="outline">Libreta</Button></Link>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Empty>No hay autos entregados con esa búsqueda.</Empty>
      )}
      {rows.length > limit ? <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)}>Mostrar más</Button> : null}
    </div>
  );
}

// Configuración ---------------------------------------------------------------------------------

function ConfigRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 px-4 py-3 last:border-0 sm:grid-cols-[220px_1fr] sm:gap-4">
      <div className="text-sm font-medium text-slate-700">{label}</div>
      <div className="min-w-0 text-sm text-slate-600">{children}</div>
    </div>
  );
}

function ConfiguracionTab() {
  const example = miJdActivationUrl("30123456", "123456");
  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-0">
          <ConfigRow label="App para Android">
            <a className="inline-flex items-center gap-1 text-slate-900 underline-offset-2 hover:underline" href="https://expo.dev/accounts/bajo31/projects/mi-jd/builds" target="_blank" rel="noreferrer">
              Descargas del APK (Expo) <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <div className="text-xs text-slate-500">Paquete {MI_JD_ANDROID_PACKAGE}. En iPhone hace falta la cuenta de Apple para publicarla.</div>
          </ConfigRow>
          <ConfigRow label="Link de activación">
            <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-xs">{example}</code>
            <div className="text-xs text-slate-500">Es el que va en el QR y en el WhatsApp de bienvenida: abre la app con el DNI y el código cargados.</div>
          </ConfigRow>
          <ConfigRow label="Acceso de clientes">
            DNI y código de 6 números que vence en 30 días. Un código nuevo cierra la sesión del cliente. Se puede entrar con huella o Face ID si el cliente la activa.
          </ConfigRow>
          <ConfigRow label="Catálogo">Unidades publicadas de la lista de precios que no están vendidas, con sus fotos.</ConfigRow>
          <ConfigRow label="Avisos al cliente">
            Le llega una notificación al celular cuando se responde una solicitud suya (y cuando se publica su auto en consignación).
          </ConfigRow>
          <ConfigRow label="Servidor de la app">https://gestion-jd.vercel.app/api/mi</ConfigRow>
        </CardContent>
      </Card>
    </div>
  );
}

// Página ----------------------------------------------------------------------------------------

export function MiJdPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = isTab(raw) ? raw : "resumen";
  const go = (next: TabId) => setParams(next === "resumen" ? {} : { tab: next });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="App de clientes"
        title="MI-JD"
        description="Todo lo de la app Mi JD en un lugar: accesos de los clientes, solicitudes, catálogo, autos y configuración."
      />
      <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 px-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => go(id)}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition",
              tab === id ? "border-slate-900 text-slate-950" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
      {tab === "resumen" ? <ResumenTab go={go} /> : null}
      {tab === "clientes" ? <ClientesTab /> : null}
      {tab === "solicitudes" ? <SolicitudesPage embedded /> : null}
      {tab === "catalogo" ? <CatalogoTab /> : null}
      {tab === "autos" ? <AutosTab /> : null}
      {tab === "configuracion" ? <ConfiguracionTab /> : null}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Activity, BarChart3, CarFront, CheckCircle2, ChevronRight, Heart, ImageOff, Inbox, Loader2, NotebookPen, PartyPopper, Settings, Smartphone, Store, Users, type LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { AutosTab } from "@/components/mijd/AutosTab";
import { CatalogoTab } from "@/components/mijd/CatalogoTab";
import { ClientesTab } from "@/components/mijd/ClientesTab";
import { ConfigTab } from "@/components/mijd/ConfigTab";
import { SolicitudesTab } from "@/components/mijd/SolicitudesTab";
import { UsoTab } from "@/components/mijd/UsoTab";
import { cn } from "@/lib/utils";
import { REQUEST_META, requestSubject, timeAgo } from "@/components/mijd/requestMeta";
import { getMiJdFeed, getMiJdSummary, type MiJdFeedEntry, type MiJdSummary } from "@/services/miJdService";
import { SERVICE_RECORD_LABELS } from "@/types/miJd";

const TABS = [
  { id: "resumen", label: "Resumen", icon: Smartphone },
  { id: "clientes", label: "Clientes", icon: Users },
  { id: "solicitudes", label: "Solicitudes", icon: Inbox },
  { id: "catalogo", label: "Catálogo", icon: Store },
  { id: "autos", label: "Autos", icon: CarFront },
  { id: "uso", label: "Uso de la app", icon: BarChart3 },
  { id: "configuracion", label: "Configuración", icon: Settings },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((t) => t.id === value);
}

function Stat({ icon: Icon, label, value, hint, onClick, children }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="group flex flex-col justify-start rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <Icon className="h-4 w-4 text-slate-300 transition group-hover:text-slate-500" />
      </div>
      <div className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
      {children}
    </button>
  );
}

function TodoCard({ tone, icon: Icon, count, title, action, onClick }: { tone: "brand" | "amber" | "slate"; icon: LucideIcon; count: number; title: string; action: string; onClick: () => void }) {
  // Apilada (icono y accion arriba, numero y texto abajo): no se aprieta en pantallas angostas.
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col gap-3 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md",
        tone === "brand" && "bg-[#ff0a8a] text-white",
        tone === "amber" && "bg-amber-50 text-amber-950 ring-1 ring-inset ring-amber-200",
        tone === "slate" && "bg-white text-slate-900 ring-1 ring-inset ring-slate-200",
      )}
    >
      <span className="flex w-full items-center justify-between gap-3">
        <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", tone === "brand" ? "bg-white/20" : tone === "amber" ? "bg-amber-100" : "bg-slate-100")}>
          <Icon className="h-5 w-5" />
        </span>
        <span className={cn("inline-flex shrink-0 items-center gap-1 text-sm font-semibold", tone === "brand" ? "text-white" : "text-slate-700")}>
          {action}<ChevronRight className="h-4 w-4" />
        </span>
      </span>
      <span>
        <span className="block text-3xl font-bold leading-none">{count}</span>
        <span className="mt-1 block text-sm font-medium opacity-90">{title}</span>
      </span>
    </button>
  );
}

function FeedRow({ entry }: { entry: MiJdFeedEntry }) {
  let icon: ReactNode;
  let text: ReactNode;
  let to: string;
  const who = <span className="font-semibold text-slate-950">{entry.clientName}</span>;
  if (entry.kind === "request") {
    const meta = REQUEST_META[entry.request.tipo];
    const Icon = meta.icon;
    icon = <span className={cn("grid h-9 w-9 place-items-center rounded-xl", meta.tile)}><Icon className="h-4 w-4" /></span>;
    const subject = requestSubject(entry.request).split(" · ")[0];
    text = <>{who} {meta.verb}{subject ? <span className="text-slate-500"> · {subject}</span> : null}</>;
    to = `/mijd?tab=solicitudes&id=${entry.request.id}`;
  } else if (entry.kind === "record") {
    icon = <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-700"><NotebookPen className="h-4 w-4" /></span>;
    text = <>{who} cargó {SERVICE_RECORD_LABELS[entry.tipo].toLowerCase()} en su libreta{entry.kilometros != null ? <span className="text-slate-500"> · {entry.kilometros.toLocaleString("es-AR")} km</span> : null}</>;
    to = `/autos/${entry.vehicleId}`;
  } else if (entry.kind === "favorite") {
    icon = <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-100 text-rose-600"><Heart className="h-4 w-4" /></span>;
    text = <>{who} guardó en favoritos <span className="text-slate-500">· {entry.unitLabel}</span></>;
    to = `/lista-precios?unidad=${entry.unitId}`;
  } else {
    icon = <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><PartyPopper className="h-4 w-4" /></span>;
    text = <>{who} activó la app</>;
    to = `/ventas/clientes/${entry.clientId}`;
  }
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-slate-50">
      {icon}
      <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{text}</span>
      <span className="shrink-0 text-xs text-slate-400">{timeAgo(entry.at)}</span>
    </Link>
  );
}

function ResumenTab({ summary, error, go }: { summary: MiJdSummary | null; error: string; go: (tab: TabId, extra?: Record<string, string>) => void }) {
  const [feed, setFeed] = useState<MiJdFeedEntry[] | null>(null);
  const [feedError, setFeedError] = useState("");
  useEffect(() => {
    let active = true;
    getMiJdFeed()
      .then((rows) => active && setFeed(rows))
      .catch((err: unknown) => active && setFeedError(err instanceof Error ? err.message : "No se pudo cargar la actividad."));
    return () => {
      active = false;
    };
  }, []);

  const n = (value: number | undefined) => (summary ? value : <Loader2 className="h-6 w-6 animate-spin text-slate-300" />);
  const entries = useMemo(() => {
    const activations: MiJdFeedEntry[] = (summary?.activaciones ?? []).map((a) => ({ kind: "activation", at: a.at, clientId: a.clientId, clientName: a.nombre }));
    return [...(feed ?? []), ...activations].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 14);
  }, [feed, summary]);
  const conApp = summary ? summary.compradores - summary.compradoresSinApp : 0;
  const adoption = summary && summary.compradores ? Math.round((conApp / summary.compradores) * 100) : 0;
  const todo = summary
    ? [
        summary.nuevas ? <TodoCard key="nuevas" tone="brand" icon={Inbox} count={summary.nuevas} title={summary.nuevas === 1 ? "solicitud nueva sin responder" : "solicitudes nuevas sin responder"} action="Responder" onClick={() => go("solicitudes")} /> : null,
        summary.compradoresSinApp ? <TodoCard key="sinapp" tone="amber" icon={Smartphone} count={summary.compradoresSinApp} title={summary.compradoresSinApp === 1 ? "cliente compró y no tiene la app" : "clientes compraron y no tienen la app"} action="Invitar" onClick={() => go("clientes", { filtro: "compraron_sin_app" })} /> : null,
        summary.sinFotos ? <TodoCard key="fotos" tone="slate" icon={ImageOff} count={summary.sinFotos} title={summary.sinFotos === 1 ? "unidad del catálogo sin fotos" : "unidades del catálogo sin fotos"} action="Ver" onClick={() => go("catalogo")} /> : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="space-y-6">
      {summary ? (
        todo.length ? (
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-900">Para hacer</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{todo}</div>
          </section>
        ) : (
          <p className="flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">
            <CheckCircle2 className="h-5 w-5" />Todo al día: no hay solicitudes nuevas ni clientes esperando la app.
          </p>
        )
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Clientes con la app" value={n(summary?.activas)} hint={summary ? `${summary.pendientes} con código sin usar` : undefined} onClick={() => go("clientes", { filtro: "activa" })}>
          {summary && summary.compradores ? (
            <div className="mt-3 space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-[#ff0a8a] transition-all" style={{ width: `${adoption}%` }} />
              </div>
              <p className="text-[11px] text-slate-500">{adoption}% de los que compraron ({conApp} de {summary.compradores})</p>
            </div>
          ) : null}
        </Stat>
        <Stat icon={Inbox} label="Solicitudes en curso" value={n(summary?.enCurso)} hint={summary ? `${summary.nuevas} nuevas` : undefined} onClick={() => go("solicitudes")} />
        <Stat icon={Store} label="En el catálogo" value={n(summary?.catalogo)} hint={summary ? `${summary.sinFotos} sin fotos` : undefined} onClick={() => go("catalogo")} />
        <Stat icon={CarFront} label="Autos en libretas" value={n(summary?.autos)} hint={summary ? `${summary.autosConRegistros} con registros` : undefined} onClick={() => go("autos")} />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[1fr_320px]">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center justify-between px-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Activity className="h-4 w-4 text-slate-400" />Actividad reciente en la app</h2>
          </div>
          {feedError ? <p className="px-2 text-sm text-red-600">{feedError}</p> : null}
          {!feed && !feedError ? (
            <p className="flex items-center gap-2 px-2 py-4 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
          ) : entries.length ? (
            <div className="divide-y divide-slate-50">{entries.map((entry, index) => <FeedRow key={`${entry.kind}-${index}`} entry={entry} />)}</div>
          ) : (
            <p className="px-2 py-4 text-sm text-slate-500">Todavía no hay actividad de clientes.</p>
          )}
        </section>
        <section className="space-y-3">
          <button type="button" onClick={() => go("configuracion")} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-slate-300">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600"><Settings className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900">Configuración</span>
              <span className="block text-xs text-slate-500">WhatsApp, sucursales, service, precios y respuestas rápidas</span>
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
            <p className="font-semibold text-slate-900">Clientes en la base</p>
            <p className="mt-1 text-3xl font-bold tracking-tight text-slate-950">{n(summary?.clientes)}</p>
            <p className="mt-1 text-xs text-slate-500">A todos se les puede dar acceso desde Clientes.</p>
          </div>
        </section>
      </div>
      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
    </div>
  );
}

/** MI-JD: todo lo de la app de clientes en un lugar. */
export function MiJdPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = isTab(raw) ? raw : "resumen";
  const go = (next: TabId, extra?: Record<string, string>) => setParams(next === "resumen" ? {} : { tab: next, ...extra });
  const [summary, setSummary] = useState<MiJdSummary | null>(null);
  const [summaryError, setSummaryError] = useState("");

  const refreshSummary = useCallback(() => {
    getMiJdSummary()
      .then((data) => {
        setSummary(data);
        setSummaryError("");
      })
      .catch((err: unknown) => setSummaryError(err instanceof Error ? err.message : "No se pudo cargar el resumen."));
  }, []);

  useEffect(() => {
    refreshSummary();
  }, [refreshSummary]);

  const badge = (id: TabId) => {
    if (!summary) return null;
    if (id === "solicitudes" && summary.nuevas) return summary.nuevas;
    return null;
  };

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
              tab === id ? "border-[#ff0a8a] text-slate-950" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
            {badge(id) ? <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">{badge(id)}</span> : null}
          </button>
        ))}
      </div>
      {tab === "resumen" ? <ResumenTab summary={summary} error={summaryError} go={go} /> : null}
      {tab === "clientes" ? <ClientesTab onChange={refreshSummary} /> : null}
      {tab === "solicitudes" ? <SolicitudesTab onChange={refreshSummary} /> : null}
      {tab === "catalogo" ? <CatalogoTab onChange={refreshSummary} /> : null}
      {tab === "autos" ? <AutosTab /> : null}
      {tab === "uso" ? <UsoTab /> : null}
      {tab === "configuracion" ? <ConfigTab /> : null}
    </div>
  );
}

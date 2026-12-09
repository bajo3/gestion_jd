import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { CarFront, Inbox, Loader2, Settings, Smartphone, Store, Users } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { AutosTab } from "@/components/mijd/AutosTab";
import { CatalogoTab } from "@/components/mijd/CatalogoTab";
import { ClientesTab } from "@/components/mijd/ClientesTab";
import { ConfigTab } from "@/components/mijd/ConfigTab";
import { SolicitudesTab } from "@/components/mijd/SolicitudesTab";
import { cn } from "@/lib/utils";
import { getMiJdSummary, type MiJdSummary } from "@/services/miJdService";

const TABS = [
  { id: "resumen", label: "Resumen", icon: Smartphone },
  { id: "clientes", label: "Clientes", icon: Users },
  { id: "solicitudes", label: "Solicitudes", icon: Inbox },
  { id: "catalogo", label: "Catálogo", icon: Store },
  { id: "autos", label: "Autos", icon: CarFront },
  { id: "configuracion", label: "Configuración", icon: Settings },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((t) => t.id === value);
}

function Stat({ label, value, hint, onClick }: { label: string; value: ReactNode; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:shadow-sm">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-950">{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
    </button>
  );
}

function ResumenTab({ summary, error, go }: { summary: MiJdSummary | null; error: string; go: (tab: TabId) => void }) {
  const n = (value: number | undefined) => (summary ? value : <Loader2 className="h-5 w-5 animate-spin text-slate-400" />);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Solicitudes nuevas" value={n(summary?.nuevas)} hint={summary ? `${summary.enCurso} en curso` : undefined} onClick={() => go("solicitudes")} />
        <Stat label="Clientes con la app" value={n(summary?.activas)} hint={summary ? `${summary.pendientes} con código sin usar` : undefined} onClick={() => go("clientes")} />
        <Stat label="Unidades en el catálogo" value={n(summary?.catalogo)} hint={summary ? `${summary.sinFotos} sin fotos` : undefined} onClick={() => go("catalogo")} />
        <Stat label="Autos en libretas" value={n(summary?.autos)} hint={summary ? `${summary.autosConRegistros} con registros cargados` : undefined} onClick={() => go("autos")} />
        <Stat label="Clientes en la base" value={n(summary?.clientes)} hint="A todos se les puede dar acceso" onClick={() => go("clientes")} />
        <Stat label="Configuración" value={<Settings className="h-6 w-6 text-slate-400" />} hint="WhatsApp, sucursales, service y precios" onClick={() => go("configuracion")} />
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
  const go = (next: TabId) => setParams(next === "resumen" ? {} : { tab: next });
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
            {badge(id) ? <span className="rounded-full bg-[#ff0a8a] px-2 py-0.5 text-[11px] font-bold text-white">{badge(id)}</span> : null}
          </button>
        ))}
      </div>
      {tab === "resumen" ? <ResumenTab summary={summary} error={summaryError} go={go} /> : null}
      {tab === "clientes" ? <ClientesTab onChange={refreshSummary} /> : null}
      {tab === "solicitudes" ? <SolicitudesTab onChange={refreshSummary} /> : null}
      {tab === "catalogo" ? <CatalogoTab onChange={refreshSummary} /> : null}
      {tab === "autos" ? <AutosTab /> : null}
      {tab === "configuracion" ? <ConfigTab /> : null}
    </div>
  );
}

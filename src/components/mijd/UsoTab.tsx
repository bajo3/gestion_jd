import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, BellRing, Check, Eye, Loader2, MessageCircle, MousePointerClick, RefreshCw, Search, Smartphone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { getMiJdUsage, setMiJdErrorResolved, type MiJdAppError, type MiJdRanked, type MiJdUsage } from "@/services/miJdService";
import { timeAgo } from "./requestMeta";

function Kpi({ icon: Icon, label, value, hint }: { icon: typeof Users; label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <Icon className="h-4 w-4 text-slate-300" />
      </div>
      <div className="mt-2 text-3xl font-bold tracking-tight text-slate-950">{value.toLocaleString("es-AR")}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
    </div>
  );
}

function RankList({ title, icon: Icon, items, empty, unit }: { title: string; icon: typeof Users; items: MiJdRanked[]; empty: string; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Icon className="h-4 w-4 text-slate-400" />{title}</h3>
        {items.length ? (
          <ol className="space-y-2">
            {items.map((item) => {
              const label = item.to ? <Link to={item.to} className="truncate hover:underline">{item.label}</Link> : <span className="truncate">{item.label}</span>;
              return (
                <li key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between gap-3 text-sm text-slate-700">
                    {label}
                    <span className="shrink-0 tabular-nums text-xs text-slate-500">{item.count.toLocaleString("es-AR")} {unit}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100">
                    <div className="h-1.5 rounded-full bg-[#ff0a8a]/70" style={{ width: `${(item.count / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-sm text-slate-500">{empty}</p>
        )}
      </CardContent>
    </Card>
  );
}

function DayBars({ data }: { data: { date: string; clients: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.clients));
  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Clientes que usaron la app por día (últimas 2 semanas)</h3>
        <div className="flex h-32 items-end gap-1.5">
          {data.map((d) => {
            const [, m, day] = d.date.split("-");
            return (
              <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${day}/${m}: ${d.clients} clientes`}>
                <span className="text-[10px] tabular-nums text-slate-500">{d.clients || ""}</span>
                <div className="w-full rounded-t-md bg-[#ff0a8a]/75" style={{ height: `${Math.max(d.clients ? 6 : 2, (d.clients / max) * 96)}px`, opacity: d.clients ? 1 : 0.25 }} />
                <span className="text-[10px] text-slate-400">{day}</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function ErrorRow({ error, onToggle }: { error: MiJdAppError; onToggle: (e: MiJdAppError) => void }) {
  const [open, setOpen] = useState(false);
  const where = [error.sistema, error.modelo, error.version_app ? `Mi JD ${error.version_app}` : "", error.pantalla].filter(Boolean).join(" · ");
  return (
    <li className={cn("rounded-xl border px-3 py-2.5", error.resuelta ? "border-slate-200 bg-slate-50 opacity-70" : "border-red-200 bg-red-50/50")}>
      <div className="flex items-start gap-3">
        <AlertTriangle className={cn("mt-0.5 h-4 w-4 shrink-0", error.resuelta ? "text-slate-400" : "text-red-600")} />
        <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen((v) => !v)}>
          <p className="truncate text-sm font-semibold text-slate-900">{error.mensaje}</p>
          <p className="truncate text-xs text-slate-500">{where || "Sin datos del teléfono"}</p>
          <p className="text-xs text-slate-500">
            {error.veces} {error.veces === 1 ? "vez" : "veces"} · última {timeAgo(error.last_at)}{error.fatal ? " · cerró la app" : ""}
          </p>
        </button>
        <Button variant="outline" className="h-8 shrink-0 px-2.5 text-xs!" onClick={() => onToggle(error)}>
          {error.resuelta ? "Reabrir" : <><Check className="mr-1 h-3.5 w-3.5" />Resuelta</>}
        </Button>
      </div>
      {open && error.detalle ? <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-white p-2 text-[11px] text-slate-600 ring-1 ring-slate-200">{error.detalle}</pre> : null}
    </li>
  );
}

/** Qué usan los clientes en la app: lo arma la app mandando eventos (sin datos personales). */
export function UsoTab() {
  const [usage, setUsage] = useState<MiJdUsage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUsage(await getMiJdUsage(30));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el uso de la app.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleError(target: MiJdAppError) {
    const next = !target.resuelta;
    setUsage((u) => (u ? { ...u, errors: u.errors.map((e) => (e.id === target.id ? { ...e, resuelta: next } : e)) } : u));
    try {
      await setMiJdErrorResolved(target.id, next);
    } catch {
      void load();
    }
  }

  if (loading && !usage) {
    return <div className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando el uso de la app…</div>;
  }
  if (error) return <p className="py-6 text-sm text-red-600">{error}</p>;
  if (!usage) return null;
  if (usage.missingTables) {
    return (
      <Card>
        <CardContent className="space-y-2 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">Todavía no hay datos de uso.</p>
          <p>Falta aplicar la migración 20261210c en la base. Después, los datos aparecen a medida que los clientes usan la app nueva (versión 0.2.0 o posterior).</p>
        </CardContent>
      </Card>
    );
  }

  const openErrors = usage.errors.filter((e) => !e.resuelta);
  const { ios, android, other } = usage.platforms;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Últimos {usage.days} días. Se actualiza con cada uso de la app.</p>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={cn("mr-1.5 h-4 w-4", loading && "animate-spin")} />Actualizar
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Users} label="Clientes activos" value={usage.activeClients} hint={`${usage.activeClients7} en los últimos 7 días`} />
        <Kpi icon={Smartphone} label="Aperturas" value={usage.opens} hint={[ios ? `${ios} iPhone` : "", android ? `${android} Android` : "", other ? `${other} otros` : ""].filter(Boolean).join(" · ") || undefined} />
        <Kpi icon={Eye} label="Autos vistos" value={usage.unitViews} hint={`${usage.shares} compartidos`} />
        <Kpi icon={MessageCircle} label="Toques en WhatsApp" value={usage.whatsapp} />
      </div>

      <DayBars data={usage.byDay} />

      <Card>
        <CardContent className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <AlertTriangle className="h-4 w-4 text-slate-400" />Fallas de la app
            {openErrors.length ? <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">{openErrors.length}</span> : null}
          </h3>
          {usage.errors.length ? (
            <ul className="space-y-2">{usage.errors.map((e) => <ErrorRow key={e.id} error={e} onToggle={(x) => void toggleError(x)} />)}</ul>
          ) : (
            <p className="text-sm text-slate-500">Sin fallas reportadas. La app avisa sola cuando algo se rompe.</p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <RankList title="Autos más vistos" icon={Eye} items={usage.topUnits} empty="Todavía nadie abrió una unidad." unit="vistas" />
        <RankList title="Qué buscan" icon={Search} items={usage.topSearches} empty="Todavía no hay búsquedas." unit="veces" />
        <RankList title={`Búsquedas guardadas (${usage.savedSearchesTotal})`} icon={BellRing} items={usage.savedSearches} empty='Nadie tocó "Avisame" todavía.' unit="clientes" />
        <RankList title="Pantallas más usadas" icon={MousePointerClick} items={usage.topScreens} empty="Sin datos." unit="visitas" />
        <RankList title="Clientes más activos" icon={Users} items={usage.topClients} empty="Sin datos." unit="acciones" />
      </div>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Loader2, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDate } from "@/lib/utils";
import { listFinalizedSales } from "@/services/clientsService";
import { getMiJdConfig, getMiJdStatus, listAllServiceRecords, type MiJdAccountStatus, type ServiceRecordSummary } from "@/services/miJdService";
import type { FinalizedSale } from "@/types/clients";
import { DEFAULT_MI_JD_CONFIG, SERVICE_RECORD_LABELS } from "@/types/miJd";

type ServiceState = "vencido" | "pronto" | "al_dia" | "sin_datos";
type Filter = "" | "vencido" | "pronto" | "cliente" | "app";

/** Mismo aviso que ve el cliente en la app (mi-jd/src/lib/reminders.ts): 30 dias o 1.000 km antes. */
const WINDOW = { days: 30, km: 1000 };
const DAY = 86400000;

type Row = {
  sale: FinalizedSale;
  records: ServiceRecordSummary[];
  fromClient: number;
  last: ServiceRecordSummary | null;
  due: { date: string; km: number | null } | null;
  state: ServiceState;
  hasApp: boolean;
};

function addMonths(iso: string, months: number) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function daysUntil(iso: string) {
  return Math.round((new Date(`${iso.slice(0, 10)}T12:00:00`).getTime() - Date.now()) / DAY);
}

const STATE_BADGE: Record<ServiceState, { label: string; className: string }> = {
  vencido: { label: "Service vencido", className: "border-red-200 bg-red-50 text-red-700" },
  pronto: { label: "Service pronto", className: "border-amber-200 bg-amber-50 text-amber-700" },
  al_dia: { label: "Al día", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  sin_datos: { label: "Sin fecha de entrega", className: "border-slate-200 bg-slate-50 text-slate-500" },
};

const STATE_ORDER: Record<ServiceState, number> = { vencido: 0, pronto: 1, al_dia: 2, sin_datos: 3 };

/** Mi JD > Autos: los autos que los clientes ven en la app, con su libreta y el proximo service. */
export function AutosTab() {
  const [sales, setSales] = useState<FinalizedSale[]>([]);
  const [records, setRecords] = useState<ServiceRecordSummary[]>([]);
  const [status, setStatus] = useState<Record<string, MiJdAccountStatus>>({});
  const [rule, setRule] = useState({ km: DEFAULT_MI_JD_CONFIG.service_km, months: DEFAULT_MI_JD_CONFIG.service_meses });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("");

  // setState solo dentro de callbacks de la promesa: se puede llamar desde el efecto de carga.
  const fetchAll = useCallback(
    () =>
      Promise.all([listFinalizedSales(), listAllServiceRecords(), getMiJdConfig().catch(() => null)])
        .then(async ([finalized, recs, config]) => {
          // La app solo muestra los autos de operaciones finalizadas (no las ventas viejas sin operacion).
          const inApp = finalized.filter((sale) => sale.source === "operation" && sale.clientId);
          const accounts = await getMiJdStatus([...new Set(inApp.map((sale) => sale.clientId))]);
          setSales(inApp);
          setRecords(recs);
          if (config) setRule({ km: config.config.service_km, months: config.config.service_meses });
          setStatus(accounts);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudieron cargar los autos."))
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

  const rows = useMemo<Row[]>(() => {
    const byVehicle = new Map<string, ServiceRecordSummary[]>();
    for (const r of records) byVehicle.set(r.vehicle_id, [...(byVehicle.get(r.vehicle_id) ?? []), r]);
    return sales.map((sale) => {
      const own = byVehicle.get(sale.vehicleId) ?? [];
      const lastService = own.find((r) => r.tipo === "service");
      const baseDate = lastService?.fecha || sale.saleDate;
      const due = baseDate
        ? {
            date: addMonths(baseDate, rule.months),
            km: lastService?.kilometros !== null && lastService?.kilometros !== undefined ? lastService.kilometros + rule.km : null,
          }
        : null;
      const kmNow = Math.max(0, ...own.map((r) => r.kilometros ?? 0)) || null;
      let state: ServiceState = "sin_datos";
      if (due) {
        const days = daysUntil(due.date);
        const kmLeft = due.km !== null && kmNow !== null ? due.km - kmNow : null;
        if (days < 0 || (kmLeft !== null && kmLeft <= 0)) state = "vencido";
        else if (days <= WINDOW.days || (kmLeft !== null && kmLeft <= WINDOW.km)) state = "pronto";
        else state = "al_dia";
      }
      return {
        sale,
        records: own,
        fromClient: own.filter((r) => r.source === "cliente").length,
        last: own[0] ?? null,
        due,
        state,
        hasApp: Boolean(status[sale.clientId]?.activatedAt),
      };
    });
  }, [sales, records, status, rule]);

  const visible = useMemo(() => {
    const search = term.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (filter === "vencido" && row.state !== "vencido") return false;
        if (filter === "pronto" && row.state !== "pronto") return false;
        if (filter === "cliente" && !row.fromClient) return false;
        if (filter === "app" && !row.hasApp) return false;
        if (!search) return true;
        return [row.sale.clientName, row.sale.vehicleLabel, row.sale.licensePlate, row.sale.clientDni].some((v) => v.toLowerCase().includes(search));
      })
      .sort((a, b) => {
        const byState = STATE_ORDER[a.state] - STATE_ORDER[b.state];
        if (byState) return byState;
        return (b.last?.fecha ?? b.sale.saleDate).localeCompare(a.last?.fecha ?? a.sale.saleDate);
      });
  }, [rows, term, filter]);

  const count = (fn: (row: Row) => boolean) => rows.filter(fn).length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Los autos que cada cliente ve en su libreta: los de sus operaciones finalizadas. Service cada {rule.km.toLocaleString("es-AR")} km o {rule.months} meses, lo que llegue primero (se cambia en Configuración).
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Buscar por cliente, auto o patente" />
        </div>
        <Select className="w-auto" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="">Todos ({rows.length})</option>
          <option value="vencido">Service vencido ({count((r) => r.state === "vencido")})</option>
          <option value="pronto">Service pronto ({count((r) => r.state === "pronto")})</option>
          <option value="cliente">Con cargas del cliente ({count((r) => r.fromClient > 0)})</option>
          <option value="app">Dueño con la app ({count((r) => r.hasApp)})</option>
        </Select>
        <Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
      ) : visible.length ? (
        <Card>
          <CardContent className="divide-y divide-slate-100 p-0">
            {visible.map((row) => (
              <div key={row.sale.operationId} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="min-w-[200px] flex-1">
                  <Link to={`/autos/${row.sale.vehicleId}`} className="font-semibold text-slate-950 hover:underline">
                    {row.sale.vehicleLabel}{row.sale.licensePlate ? ` · ${row.sale.licensePlate}` : ""}
                  </Link>
                  <p className="text-xs text-slate-500">
                    <Link to={`/ventas/clientes/${row.sale.clientId}`} className="hover:underline">{row.sale.clientName}</Link>
                    {row.sale.saleDate ? ` · entregado ${formatDate(row.sale.saleDate)}` : ""}
                    {row.hasApp ? " · con la app" : ""}
                  </p>
                </div>
                <div className="min-w-[190px] flex-1 text-sm">
                  {row.last ? (
                    <>
                      <p className="text-slate-800">
                        {SERVICE_RECORD_LABELS[row.last.tipo]} · {formatDate(row.last.fecha)}
                        {row.last.kilometros !== null ? ` · ${row.last.kilometros.toLocaleString("es-AR")} km` : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.records.length} {row.records.length === 1 ? "registro" : "registros"}
                        {row.fromClient ? ` · ${row.fromClient} del cliente` : ""}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-400">Libreta vacía</p>
                  )}
                </div>
                <div className="min-w-[170px] space-y-1">
                  <Badge className={STATE_BADGE[row.state].className}>{STATE_BADGE[row.state].label}</Badge>
                  {row.due ? (
                    <p className="text-xs text-slate-500">
                      Próximo: {formatDate(row.due.date)}{row.due.km !== null ? ` o ${row.due.km.toLocaleString("es-AR")} km` : ""}
                    </p>
                  ) : null}
                </div>
                <Link to={`/autos/${row.sale.vehicleId}`}>
                  <Button variant="outline"><BookOpen className="mr-2 h-4 w-4" />Libreta</Button>
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay autos con esos filtros.</p>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, KeyRound, Loader2, RefreshCw, Search } from "lucide-react";
import { MiJdAccessCard } from "@/components/mijd/MiJdAccessCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDate, formatDateTime } from "@/lib/utils";
import { listClients, listFinalizedSales } from "@/services/clientsService";
import { getMiJdStatus, type MiJdAccountStatus } from "@/services/miJdService";
import type { Client, FinalizedSale } from "@/types/clients";

type AppState = "activa" | "pendiente" | "sin_codigo";
type Filter = "" | AppState | "compraron";

const PAGE = 60;

function appState(status: MiJdAccountStatus | undefined): AppState {
  if (status?.activatedAt) return "activa";
  if (status?.codePending) return "pendiente";
  return "sin_codigo";
}

const STATE_ORDER: Record<AppState, number> = { activa: 0, pendiente: 1, sin_codigo: 2 };

function StateBadge({ status }: { status: MiJdAccountStatus | undefined }) {
  const state = appState(status);
  if (state === "activa") return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">App activa</Badge>;
  if (state === "pendiente") {
    return <Badge className="border-amber-200 bg-amber-50 text-amber-700">Código sin usar{status?.activationExpiresAt ? ` · vence ${formatDate(status.activationExpiresAt)}` : ""}</Badge>;
  }
  return <Badge className="border-slate-200 bg-slate-50 text-slate-500">Sin acceso</Badge>;
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Mi JD > Clientes: quien tiene la app, quien tiene un codigo sin usar y a quien falta darselo. */
export function ClientesTab({ onChange }: { onChange?: () => void }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [status, setStatus] = useState<Record<string, MiJdAccountStatus>>({});
  // Filtros y orden usan el estado de la ultima carga: si se genera un codigo, la fila no salta de lugar.
  const [loadedStatus, setLoadedStatus] = useState<Record<string, MiJdAccountStatus>>({});
  const [sales, setSales] = useState<FinalizedSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [filter, setFilter] = useState<Filter>("");
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  // setState solo dentro de callbacks de la promesa: se puede llamar desde el efecto de carga.
  const fetchAll = useCallback(
    () =>
      Promise.all([listClients(), listFinalizedSales().catch(() => [] as FinalizedSale[])])
        .then(async ([list, finalized]) => {
          const fresh = await getMiJdStatus(list.map((c) => c.id));
          setClients(list);
          setSales(finalized.filter((sale) => sale.source === "operation"));
          setStatus(fresh);
          setLoadedStatus(fresh);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes."))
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

  // Autos que el cliente ve en la app: los de sus operaciones finalizadas.
  const carsByClient = useMemo(() => {
    const map = new Map<string, FinalizedSale[]>();
    for (const sale of sales) map.set(sale.clientId, [...(map.get(sale.clientId) ?? []), sale]);
    return map;
  }, [sales]);

  const counts = useMemo(() => {
    const out = { activa: 0, pendiente: 0, sin_codigo: 0, compraron: 0 };
    for (const c of clients) {
      out[appState(loadedStatus[c.id])] += 1;
      if (carsByClient.has(c.id)) out.compraron += 1;
    }
    return out;
  }, [clients, loadedStatus, carsByClient]);

  const visible = useMemo(() => {
    const search = normalize(term.trim());
    const digits = term.replace(/\D/g, "");
    return clients
      .filter((c) => {
        if (filter === "compraron" && !carsByClient.has(c.id)) return false;
        if (filter && filter !== "compraron" && appState(loadedStatus[c.id]) !== filter) return false;
        if (!search) return true;
        if (normalize(c.nombre).includes(search)) return true;
        return digits.length >= 3 && [c.dniNormalized, c.dni, c.celular, c.telefono].some((v) => (v ?? "").replace(/\D/g, "").includes(digits));
      })
      .sort((a, b) => {
        const byState = STATE_ORDER[appState(loadedStatus[a.id])] - STATE_ORDER[appState(loadedStatus[b.id])];
        if (byState) return byState;
        const byCar = Number(carsByClient.has(b.id)) - Number(carsByClient.has(a.id));
        if (byCar) return byCar;
        const lastA = loadedStatus[a.id]?.lastLoginAt ?? "";
        const lastB = loadedStatus[b.id]?.lastLoginAt ?? "";
        if (lastA !== lastB) return lastB.localeCompare(lastA);
        return a.nombre.localeCompare(b.nombre, "es");
      });
  }, [clients, loadedStatus, carsByClient, term, filter]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Los clientes entran a la app con su DNI y la contraseña que crean con el código de acceso. Si alguien se olvidó la contraseña, generale un código nuevo.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" value={term} onChange={(e) => { setTerm(e.target.value); setLimit(PAGE); }} placeholder="Buscar por nombre, DNI o teléfono" />
        </div>
        <Select className="w-auto" value={filter} onChange={(e) => { setFilter(e.target.value as Filter); setLimit(PAGE); }}>
          <option value="">Todos ({clients.length})</option>
          <option value="activa">Con la app activa ({counts.activa})</option>
          <option value="pendiente">Código sin usar ({counts.pendiente})</option>
          <option value="sin_codigo">Sin acceso ({counts.sin_codigo})</option>
          <option value="compraron">Compraron un auto ({counts.compraron})</option>
        </Select>
        <Button variant="outline" onClick={() => { onChange?.(); void load(); }}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
      ) : visible.length ? (
        <Card>
          <CardContent className="divide-y divide-slate-100 p-0">
            {visible.slice(0, limit).map((c) => {
              const cars = carsByClient.get(c.id) ?? [];
              const s = status[c.id];
              const open = openId === c.id;
              return (
                <div key={c.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-[200px] flex-1">
                      <Link to={`/ventas/clientes/${c.id}`} className="font-semibold text-slate-950 hover:underline">{c.nombre || "Sin nombre"}</Link>
                      <p className="text-xs text-slate-500">
                        {[c.dni ? `DNI ${c.dni}` : "", c.celular || c.telefono].filter(Boolean).join(" · ") || "Sin DNI ni teléfono"}
                      </p>
                    </div>
                    <div className="min-w-[180px] flex-1 text-sm text-slate-700">
                      {cars.length ? (
                        cars.map((car) => (
                          <Link key={car.operationId} to={`/autos/${car.vehicleId}`} className="block truncate hover:underline">
                            {car.vehicleLabel}{car.licensePlate ? ` · ${car.licensePlate}` : ""}
                          </Link>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">Sin autos en la app</span>
                      )}
                    </div>
                    <div className="min-w-[160px] space-y-1">
                      <StateBadge status={s} />
                      {s?.lastLoginAt ? <p className="text-xs text-slate-500">Último ingreso {formatDateTime(s.lastLoginAt)}</p> : null}
                    </div>
                    <Button variant={open ? "secondary" : "outline"} onClick={() => setOpenId(open ? null : c.id)}>
                      <KeyRound className="mr-2 h-4 w-4" />{appState(s) === "activa" ? "Acceso" : "Dar acceso"}
                      {open ? <ChevronUp className="ml-1 h-4 w-4" /> : <ChevronDown className="ml-1 h-4 w-4" />}
                    </Button>
                  </div>
                  {open ? (
                    <div className="mt-3">
                      <MiJdAccessCard
                        clientId={c.id}
                        clientName={c.nombre}
                        dni={c.dni}
                        phone={c.celular || c.telefono}
                        onIssued={() => {
                          onChange?.();
                          void getMiJdStatus([c.id]).then((one) => setStatus((current) => ({ ...current, ...one })));
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay clientes con esos filtros.</p>
      )}

      {!loading && visible.length > limit ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>Mostrar más ({visible.length - limit} restantes)</Button>
        </div>
      ) : null}
    </div>
  );
}

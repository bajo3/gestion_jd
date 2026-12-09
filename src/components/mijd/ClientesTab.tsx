import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Ban,
  BellRing,
  CarFront,
  ChevronRight,
  Heart,
  KeyRound,
  Loader2,
  LockOpen,
  LogOut,
  MessageCircle,
  NotebookPen,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  UserRound,
  X,
} from "lucide-react";
import { MiJdAccessCard } from "@/components/mijd/MiJdAccessCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { listClients, listFinalizedSales } from "@/services/clientsService";
import {
  closeMiJdSessions,
  getMiJdActivity,
  getMiJdDetails,
  setMiJdBlocked,
  unlockMiJd,
  type MiJdAccountDetails,
  type MiJdActivity,
} from "@/services/miJdService";
import type { Client, FinalizedSale } from "@/types/clients";
import { SERVICE_RECORD_LABELS } from "@/types/miJd";
import { initials, REQUEST_META, requestSubject, timeAgo } from "./requestMeta";
import { StateBadge as RequestStateBadge } from "./SolicitudesTab";

type AppState = "activa" | "pendiente" | "sin_codigo" | "suspendida";
type Filter = "" | AppState | "compraron" | "compraron_sin_app";

const PAGE = 60;

function appState(account: MiJdAccountDetails | undefined): AppState {
  if (account?.blockedAt) return "suspendida";
  if (account?.activatedAt) return "activa";
  if (account?.codePending) return "pendiente";
  return "sin_codigo";
}

const STATE_ORDER: Record<AppState, number> = { activa: 0, pendiente: 1, suspendida: 2, sin_codigo: 3 };

const STATE_UI: Record<AppState, { label: string; chip: string; avatar: string; dot: string }> = {
  activa: { label: "App activa", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", avatar: "bg-emerald-600 text-white", dot: "bg-emerald-500" },
  pendiente: { label: "Código sin usar", chip: "bg-amber-50 text-amber-800 ring-amber-200", avatar: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  sin_codigo: { label: "Sin acceso", chip: "bg-slate-100 text-slate-500 ring-slate-200", avatar: "bg-slate-100 text-slate-500", dot: "bg-slate-300" },
  suspendida: { label: "Suspendido", chip: "bg-red-50 text-red-700 ring-red-200", avatar: "bg-red-100 text-red-700", dot: "bg-red-500" },
};

function AccountBadge({ account }: { account: MiJdAccountDetails | undefined }) {
  const state = appState(account);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", STATE_UI[state].chip)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", STATE_UI[state].dot)} />
      {STATE_UI[state].label}
    </span>
  );
}

function Avatar({ name, state, size = "md" }: { name: string; state: AppState; size?: "md" | "lg" }) {
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-full font-bold", STATE_UI[state].avatar, size === "lg" ? "h-14 w-14 text-lg" : "h-10 w-10 text-sm")}>
      {name ? initials(name) : <UserRound className="h-5 w-5" />}
    </span>
  );
}

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const isLocked = (account: MiJdAccountDetails | undefined) => Boolean(account?.lockedUntil && new Date(account.lockedUntil).getTime() > Date.now());

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-slate-900">{value}</p>
      {hint ? <p className="text-[11px] text-slate-500">{hint}</p> : null}
    </div>
  );
}

type ActivityItem = { at: string; icon: ReactNode; title: ReactNode; detail?: ReactNode; to?: string };

function activityItems(activity: MiJdActivity): ActivityItem[] {
  const items: ActivityItem[] = [
    ...activity.requests.map((r) => {
      const meta = REQUEST_META[r.tipo];
      const Icon = meta.icon;
      return {
        at: r.created_at,
        icon: <span className={cn("grid h-8 w-8 place-items-center rounded-lg", meta.tile)}><Icon className="h-4 w-4" /></span>,
        title: (
          <span className="flex flex-wrap items-center gap-2">
            {meta.label}
            <RequestStateBadge estado={r.estado} />
          </span>
        ),
        detail: requestSubject(r).split(" · ")[0] || r.mensaje || undefined,
        to: `/mijd?tab=solicitudes&id=${r.id}`,
      };
    }),
    ...activity.records.map((rec) => ({
      at: rec.created_at,
      icon: <span className="grid h-8 w-8 place-items-center rounded-lg bg-sky-100 text-sky-700"><NotebookPen className="h-4 w-4" /></span>,
      title: `Cargó ${SERVICE_RECORD_LABELS[rec.tipo].toLowerCase()} en su libreta`,
      detail: [rec.kilometros != null ? `${rec.kilometros.toLocaleString("es-AR")} km` : "", rec.descripcion].filter(Boolean).join(" · ") || undefined,
      to: `/autos/${rec.vehicle_id}`,
    })),
    ...activity.favorites.map((fav) => ({
      at: fav.created_at,
      icon: <span className="grid h-8 w-8 place-items-center rounded-lg bg-rose-100 text-rose-600"><Heart className="h-4 w-4" /></span>,
      title: "Guardó en favoritos",
      detail: fav.unit ? [fav.unit.brand, fav.unit.unit, fav.unit.year_label].filter(Boolean).join(" ") : undefined,
      to: `/lista-precios?unidad=${fav.price_list_id}`,
    })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25);
}

/** Panel lateral de un cliente: estado de su cuenta, acciones y lo que hizo en la app. */
function ClientDrawer({
  client,
  account,
  cars,
  manageable,
  onClose,
  onChanged,
}: {
  client: Client;
  account: MiJdAccountDetails | undefined;
  cars: FinalizedSale[];
  manageable: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [activity, setActivity] = useState<MiJdActivity | null>(null);
  const [activityError, setActivityError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const state = appState(account);
  const phone = client.celular || client.telefono || "";
  const hasAccount = Boolean(account && (account.activatedAt || account.codePending || account.blockedAt));

  useEffect(() => {
    let active = true;
    getMiJdActivity(client.id)
      .then((data) => active && setActivity(data))
      .catch((err: unknown) => active && setActivityError(err instanceof Error ? err.message : "No se pudo cargar la actividad."));
    return () => {
      active = false;
    };
  }, [client.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function run(id: string, confirmText: string | null, action: () => Promise<void>, done: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(done);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo hacer.");
    } finally {
      setBusy(null);
    }
  }

  const items = activity ? activityItems(activity) : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[2px]" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-xl flex-col overflow-hidden bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Mi JD de ${client.nombre}`}
      >
        <div className="flex items-start gap-3 border-b border-slate-200 p-5">
          <Avatar name={client.nombre} state={state} size="lg" />
          <div className="min-w-0 flex-1">
            <Link to={`/ventas/clientes/${client.id}`} className="block truncate text-lg font-bold text-slate-950 hover:underline">
              {client.nombre || "Sin nombre"}
            </Link>
            <p className="text-sm text-slate-500">{[client.dni ? `DNI ${client.dni}` : "", phone].filter(Boolean).join(" · ") || "Sin DNI ni teléfono"}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <AccountBadge account={account} />
              {isLocked(account) ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-200">
                  Trabado por intentos
                </span>
              ) : null}
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Estado de la cuenta */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Cuenta</h3>
            <div className="grid grid-cols-2 gap-2">
              <Fact label="Activó la app" value={account?.activatedAt ? formatDate(account.activatedAt) : "Todavía no"} />
              <Fact label="Último ingreso" value={account?.lastLoginAt ? timeAgo(account.lastLoginAt) : "Nunca"} hint={account?.lastLoginAt ? formatDateTime(account.lastLoginAt) : undefined} />
              {manageable ? (
                <>
                  <Fact label="Celulares con avisos" value={account?.devices ?? 0} hint={account?.devices ? "Le llegan las notificaciones" : "No activó los avisos"} />
                  <Fact
                    label="Intentos fallidos"
                    value={account?.failedAttempts ?? 0}
                    hint={isLocked(account) ? `Trabado hasta ${formatDateTime(account?.lockedUntil)}` : undefined}
                  />
                </>
              ) : null}
              {account?.codePending ? <Fact label="Código vigente" value={`Vence ${formatDate(account.activationExpiresAt)}`} /> : null}
              {account?.blockedAt ? <Fact label="Suspendido desde" value={formatDate(account.blockedAt)} /> : null}
            </div>
          </section>

          {/* Autos */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Autos que ve en la app</h3>
            {cars.length ? (
              <div className="space-y-1.5">
                {cars.map((car) => (
                  <Link key={car.operationId} to={`/autos/${car.vehicleId}`} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2 hover:border-slate-300 hover:bg-slate-50">
                    <CarFront className="h-4 w-4 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">{car.vehicleLabel}</span>
                    {car.licensePlate ? <span className="font-mono text-xs font-semibold uppercase text-slate-500">{car.licensePlate}</span> : null}
                    <ChevronRight className="h-4 w-4 text-slate-300" />
                  </Link>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-2.5 text-sm text-slate-500">
                No tiene operaciones finalizadas: en la app ve el catálogo y puede mandar consultas, pero no tiene libreta.
              </p>
            )}
          </section>

          {/* Acciones */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Acciones</h3>
            {!manageable ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
                Para suspender, cerrar sesiones, destrabar y ver los celulares falta aplicar en la base la migración 20261209e_mi_jd_usuarios.sql.
              </p>
            ) : null}
            <div className="grid gap-2 sm:grid-cols-2">
              {phone ? (
                <a
                  href={buildWhatsAppUrl(phone, `¡Hola ${client.nombre.split(/\s+/)[0] ?? ""}! Te escribimos de Jesús Díaz Automotores.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 text-left text-sm hover:border-slate-300 hover:bg-slate-50"
                >
                  <MessageCircle className="h-5 w-5 text-emerald-600" />
                  <span><span className="block font-semibold text-slate-900">WhatsApp</span><span className="text-xs text-slate-500">Escribirle ahora</span></span>
                </a>
              ) : null}
              {manageable && account?.activatedAt && !account.blockedAt ? (
                <ActionButton
                  icon={<LogOut className="h-5 w-5 text-slate-600" />}
                  title="Cerrar sesiones"
                  hint="En todos sus celulares; la contraseña sigue igual"
                  busy={busy === "close"}
                  onClick={() =>
                    void run(
                      "close",
                      `¿Cerrar la sesión de ${client.nombre} en todos sus celulares? Va a tener que volver a entrar con su DNI y contraseña.`,
                      () => closeMiJdSessions(client.id),
                      "Listo: se cerró la sesión en todos sus celulares.",
                    )
                  }
                />
              ) : null}
              {manageable && (isLocked(account) || (account?.failedAttempts ?? 0) > 0) ? (
                <ActionButton
                  icon={<LockOpen className="h-5 w-5 text-amber-600" />}
                  title="Destrabar"
                  hint="Borra los intentos fallidos"
                  busy={busy === "unlock"}
                  onClick={() => void run("unlock", null, () => unlockMiJd(client.id), "Listo: ya puede volver a intentar.")}
                />
              ) : null}
              {manageable && hasAccount ? (
                account?.blockedAt ? (
                  <ActionButton
                    icon={<ShieldCheck className="h-5 w-5 text-emerald-600" />}
                    title="Reactivar acceso"
                    hint="Vuelve a entrar con su contraseña"
                    busy={busy === "block"}
                    onClick={() => void run("block", null, () => setMiJdBlocked(client.id, false), "Listo: el acceso está activo de nuevo.")}
                  />
                ) : (
                  <ActionButton
                    icon={<Ban className="h-5 w-5 text-red-600" />}
                    title="Suspender acceso"
                    hint="Lo saca de la app y le apaga los avisos"
                    tone="danger"
                    busy={busy === "block"}
                    onClick={() =>
                      void run(
                        "block",
                        `¿Suspender el acceso de ${client.nombre} a Mi JD? Se cierra su sesión, deja de recibir avisos y no puede entrar hasta que lo reactives.`,
                        () => setMiJdBlocked(client.id, true),
                        "Acceso suspendido.",
                      )
                    }
                  />
                )
              ) : null}
            </div>
            {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
            {notice ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null}
          </section>

          {/* Codigo */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Código de acceso</h3>
            {account?.blockedAt ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-3 py-2.5 text-sm text-slate-500">Está suspendido: reactivalo para darle un código nuevo.</p>
            ) : (
              <MiJdAccessCard clientId={client.id} clientName={client.nombre} dni={client.dni} phone={phone} onIssued={onChanged} />
            )}
          </section>

          {/* Actividad */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Actividad en la app</h3>
            {activityError ? <p className="text-sm text-red-600">{activityError}</p> : null}
            {!activity && !activityError ? (
              <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
            ) : items.length ? (
              <ol className="relative space-y-1 before:absolute before:bottom-3 before:left-4 before:top-3 before:w-px before:bg-slate-200">
                {items.map((item, index) => {
                  const body = (
                    <>
                      <span className="relative z-10">{item.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
                        {item.detail ? <span className="block truncate text-xs text-slate-500">{item.detail}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{timeAgo(item.at)}</span>
                    </>
                  );
                  return (
                    <li key={index}>
                      {item.to ? (
                        <Link to={item.to} className="flex items-center gap-3 rounded-xl px-1 py-1.5 hover:bg-slate-50">{body}</Link>
                      ) : (
                        <div className="flex items-center gap-3 px-1 py-1.5">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-slate-500">Todavía no hizo nada en la app.</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function ActionButton({
  icon,
  title,
  hint,
  busy,
  tone,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  busy: boolean;
  tone?: "danger";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm! transition disabled:opacity-60",
        tone === "danger" ? "border-red-200 hover:border-red-300 hover:bg-red-50" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50",
      )}
    >
      {busy ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : icon}
      <span>
        <span className={cn("block font-semibold", tone === "danger" ? "text-red-700" : "text-slate-900")}>{title}</span>
        <span className="text-xs text-slate-500">{hint}</span>
      </span>
    </button>
  );
}

const FILTERS: { id: Filter; label: string; hint?: string }[] = [
  { id: "", label: "Todos" },
  { id: "activa", label: "Con la app" },
  { id: "pendiente", label: "Código sin usar" },
  { id: "compraron_sin_app", label: "Compraron sin app", hint: "Clientes con un auto comprado que todavía no activaron la app" },
  { id: "sin_codigo", label: "Sin acceso" },
  { id: "suspendida", label: "Suspendidos" },
  { id: "compraron", label: "Compraron" },
];

/** Mi JD > Clientes: quien tiene la app, quien tiene un codigo sin usar, a quien falta darselo, y gestion de cada usuario. */
export function ClientesTab({ onChange }: { onChange?: () => void }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [accounts, setAccounts] = useState<Record<string, MiJdAccountDetails>>({});
  // Filtros y orden usan el estado de la ultima carga: si se genera un codigo, la fila no salta de lugar.
  const [loadedAccounts, setLoadedAccounts] = useState<Record<string, MiJdAccountDetails>>({});
  const [manageable, setManageable] = useState(true);
  const [sales, setSales] = useState<FinalizedSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [term, setTerm] = useState("");
  const [params] = useSearchParams();
  // ?filtro= viene del Resumen (p. ej. "compraron_sin_app").
  const [filter, setFilter] = useState<Filter>(() => {
    const wanted = params.get("filtro") ?? "";
    return FILTERS.some((f) => f.id === wanted) ? (wanted as Filter) : "";
  });
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);

  // setState solo dentro de callbacks de la promesa: se puede llamar desde el efecto de carga.
  const fetchAll = useCallback(
    () =>
      Promise.all([listClients(), listFinalizedSales().catch(() => [] as FinalizedSale[])])
        .then(async ([list, finalized]) => {
          const fresh = await getMiJdDetails(list.map((c) => c.id));
          setClients(list);
          setSales(finalized.filter((sale) => sale.source === "operation"));
          setAccounts(fresh.details);
          setLoadedAccounts(fresh.details);
          setManageable(fresh.manageable);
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

  const refreshOne = useCallback(
    (clientId: string) => {
      onChange?.();
      void getMiJdDetails([clientId]).then((one) => setAccounts((current) => ({ ...current, ...one.details })));
    },
    [onChange],
  );

  // Autos que el cliente ve en la app: los de sus operaciones finalizadas.
  const carsByClient = useMemo(() => {
    const map = new Map<string, FinalizedSale[]>();
    for (const sale of sales) map.set(sale.clientId, [...(map.get(sale.clientId) ?? []), sale]);
    return map;
  }, [sales]);

  const matches = useCallback(
    (c: Client, f: Filter) => {
      if (!f) return true;
      if (f === "compraron") return carsByClient.has(c.id);
      if (f === "compraron_sin_app") return carsByClient.has(c.id) && appState(loadedAccounts[c.id]) !== "activa";
      return appState(loadedAccounts[c.id]) === f;
    },
    [carsByClient, loadedAccounts],
  );

  const counts = useMemo(() => {
    const out = {} as Record<Filter, number>;
    for (const f of FILTERS) out[f.id] = clients.filter((c) => matches(c, f.id)).length;
    return out;
  }, [clients, matches]);

  const visible = useMemo(() => {
    const search = normalize(term.trim());
    const digits = term.replace(/\D/g, "");
    return clients
      .filter((c) => {
        if (!matches(c, filter)) return false;
        if (!search) return true;
        if (normalize(c.nombre).includes(search)) return true;
        return digits.length >= 3 && [c.dniNormalized, c.dni, c.celular, c.telefono].some((v) => (v ?? "").replace(/\D/g, "").includes(digits));
      })
      .sort((a, b) => {
        const byState = STATE_ORDER[appState(loadedAccounts[a.id])] - STATE_ORDER[appState(loadedAccounts[b.id])];
        if (byState) return byState;
        const byCar = Number(carsByClient.has(b.id)) - Number(carsByClient.has(a.id));
        if (byCar) return byCar;
        const lastA = loadedAccounts[a.id]?.lastLoginAt ?? "";
        const lastB = loadedAccounts[b.id]?.lastLoginAt ?? "";
        if (lastA !== lastB) return lastB.localeCompare(lastA);
        return a.nombre.localeCompare(b.nombre, "es");
      });
  }, [clients, loadedAccounts, carsByClient, term, filter, matches]);

  const open = openId ? clients.find((c) => c.id === openId) : undefined;
  const closeDrawer = useCallback(() => setOpenId(null), []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
          {FILTERS.filter((f) => f.id !== "suspendida" || counts.suspendida).map((f) => (
            <button
              key={f.id || "todos"}
              type="button"
              title={f.hint}
              onClick={() => {
                setFilter(f.id);
                setLimit(PAGE);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm! font-semibold! transition",
                filter === f.id ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {f.label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] font-bold",
                  f.id === "compraron_sin_app" && counts[f.id] ? "bg-amber-500 text-white" : filter === f.id ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600",
                )}
              >
                {loading ? "…" : counts[f.id]}
              </span>
            </button>
          ))}
        </div>
        <Button
          variant="ghost"
          className="ml-auto"
          onClick={() => {
            onChange?.();
            void load();
          }}
        >
          <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />Actualizar
        </Button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input
          className="pl-9"
          value={term}
          onChange={(e) => {
            setTerm(e.target.value);
            setLimit(PAGE);
          }}
          placeholder="Buscar por nombre, DNI o teléfono"
        />
      </div>

      {filter === "compraron_sin_app" && counts.compraron_sin_app ? (
        <p className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          <BellRing className="h-4 w-4 shrink-0" />
          Compraron un auto y todavía no usan la app: abrí cada uno, generá el código y mandáselo por WhatsApp.
        </p>
      ) : null}

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

      {loading && !clients.length ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
      ) : visible.length ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="divide-y divide-slate-100">
            {visible.slice(0, limit).map((c) => {
              const cars = carsByClient.get(c.id) ?? [];
              const account = accounts[c.id];
              const state = appState(account);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setOpenId(c.id)}
                  className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-left transition hover:bg-slate-50"
                >
                  <div className="flex min-w-[220px] flex-1 items-center gap-3">
                    <Avatar name={c.nombre} state={state} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-950">{c.nombre || "Sin nombre"}</p>
                      <p className="truncate text-xs text-slate-500">{[c.dni ? `DNI ${c.dni}` : "", c.celular || c.telefono].filter(Boolean).join(" · ") || "Sin DNI ni teléfono"}</p>
                    </div>
                  </div>
                  <div className="min-w-[180px] flex-1 text-sm text-slate-700">
                    {cars.length ? (
                      <span className="flex items-center gap-1.5">
                        <CarFront className="h-4 w-4 shrink-0 text-slate-400" />
                        <span className="truncate">{cars[0].vehicleLabel}{cars[0].licensePlate ? ` · ${cars[0].licensePlate}` : ""}</span>
                        {cars.length > 1 ? <span className="shrink-0 text-xs text-slate-400">+{cars.length - 1}</span> : null}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Sin autos en la app</span>
                    )}
                  </div>
                  <div className="flex min-w-[170px] flex-col items-start gap-1">
                    <AccountBadge account={account} />
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      {account?.lastLoginAt ? <span>Entró {timeAgo(account.lastLoginAt)}</span> : null}
                      {account?.devices ? (
                        <span className="inline-flex items-center gap-0.5" title="Celulares con avisos">
                          <Smartphone className="h-3 w-3" />{account.devices}
                        </span>
                      ) : null}
                      {isLocked(account) ? <span className="font-semibold text-amber-700">Trabado</span> : null}
                    </span>
                  </div>
                  <span className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-slate-700">
                    {state === "sin_codigo" ? <><KeyRound className="h-4 w-4" />Dar acceso</> : "Gestionar"}
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay clientes con esos filtros.</p>
      )}

      {!loading && visible.length > limit ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>Mostrar más ({visible.length - limit} restantes)</Button>
        </div>
      ) : null}

      {open ? (
        <ClientDrawer
          key={open.id}
          client={open}
          account={accounts[open.id]}
          cars={carsByClient.get(open.id) ?? []}
          manageable={manageable}
          onClose={closeDrawer}
          onChanged={() => refreshOne(open.id)}
        />
      ) : null}
    </div>
  );
}

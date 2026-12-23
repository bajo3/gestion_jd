import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Inbox,
  Loader2,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Store,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { approveConsignment, getMiJdConfig, listClientRequests, requestPhotoUrl, updateClientRequest } from "@/services/miJdService";
import type { PriceCurrency } from "@/types/priceList";
import {
  CLIENT_REQUEST_LABELS,
  DEFAULT_QUICK_REPLIES,
  type ClientRequest,
  type ClientRequestState,
  type ClientRequestType,
  type MiJdQuickReply,
} from "@/types/miJd";
import { fillReply, initials, lastClientMessage, problemDevice, REQUEST_META, requestSubject, requestThread, STATE_META, timeAgo } from "./requestMeta";

const STATES: ClientRequestState[] = ["nueva", "en_curso", "resuelta", "descartada"];
const TYPES = Object.keys(CLIENT_REQUEST_LABELS) as ClientRequestType[];

type StateFilter = "pendientes" | "todas" | ClientRequestState;

const STATE_FILTERS: { id: StateFilter; label: string }[] = [
  { id: "pendientes", label: "Pendientes" },
  { id: "nueva", label: "Nuevas" },
  { id: "en_curso", label: "En curso" },
  { id: "resuelta", label: "Resueltas" },
  { id: "descartada", label: "Descartadas" },
  { id: "todas", label: "Todas" },
];

function matchesState(request: ClientRequest, filter: StateFilter) {
  if (filter === "todas") return true;
  if (filter === "pendientes") return request.estado === "nueva" || request.estado === "en_curso";
  return request.estado === filter;
}

function matchesSearch(request: ClientRequest, q: string) {
  if (!q) return true;
  const hay = [request.client?.nombre, request.client?.dni, request.client?.celular, request.mensaje, ...requestThread(request).map((m) => m.texto), request.asignado_a, requestSubject(request), CLIENT_REQUEST_LABELS[request.tipo]]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((word) => hay.includes(word));
}

const WIDE_QUERY = "(min-width: 1024px)";
function subscribeWide(callback: () => void) {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}
/** En pantallas anchas se ven la lista y el detalle juntos; en el celular, uno por vez. */
function useWide() {
  return useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => true);
}

function whatsappText(request: ClientRequest, respuesta: string) {
  if (respuesta.trim()) return respuesta.trim();
  const name = request.client?.nombre?.split(/\s+/)[0] || "";
  const about = requestSubject(request).split(" · ")[0];
  return `¡Hola${name ? ` ${name}` : ""}! Te escribimos de Jesús Díaz Automotores por tu ${CLIENT_REQUEST_LABELS[request.tipo].toLowerCase()}${about ? ` (${about})` : ""} desde Mi JD.`;
}

export function TypeTile({ tipo, size = "md" }: { tipo: ClientRequestType; size?: "sm" | "md" | "lg" }) {
  const meta = REQUEST_META[tipo];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-xl",
        meta.tile,
        size === "sm" && "h-8 w-8",
        size === "md" && "h-10 w-10",
        size === "lg" && "h-12 w-12 rounded-2xl",
      )}
    >
      <Icon className={size === "lg" ? "h-6 w-6" : size === "md" ? "h-5 w-5" : "h-4 w-4"} />
    </span>
  );
}

export function StateBadge({ estado }: { estado: ClientRequestState }) {
  const meta = STATE_META[estado];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", meta.chip)}>{meta.label}</span>;
}

/** Datos del auto que cargo el cliente y aprobacion para publicarlo en el catalogo de Mi JD. */
function ConsignmentPanel({ request, onSaved }: { request: ClientRequest; onSaved: () => void }) {
  const d = request.datos;
  const [form, setForm] = useState({
    brand: d?.marca ?? "",
    unit: d?.modelo ?? "",
    version: d?.version ?? "",
    yearLabel: d?.anio ? String(d.anio) : "",
    kmLabel: d?.km !== undefined && d?.km !== null ? String(d.km) : "",
    color: d?.color ?? "",
    fuel: d?.combustible ?? "",
    gearbox: d?.caja ?? "",
    price: d?.precio ? String(d.precio) : "",
    currency: (d?.moneda ?? "USD") as PriceCurrency,
    respuesta: "¡Listo! Tu auto ya está publicado en el catálogo de Mi JD. Te avisamos cuando haya interesados.",
  });
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  if (!d) return null;

  async function publish() {
    if (!window.confirm("¿Publicar este auto en el catálogo de Mi JD? Se crea la unidad en la lista de precios con las fotos del cliente.")) return;
    setPublishing(true);
    setError("");
    try {
      const price = Number(form.price.replace(/\D/g, ""));
      await approveConsignment(request, { ...form, price: price > 0 ? price : null });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo publicar.");
    } finally {
      setPublishing(false);
    }
  }

  const facts = [
    ["Año", d.anio],
    ["Kilómetros", d.km?.toLocaleString("es-AR")],
    ["Versión", d.version],
    ["Color", d.color],
    ["Combustible", d.combustible],
    ["Caja", d.caja],
  ].filter(([, v]) => v !== null && v !== undefined && v !== "");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-lg font-bold text-slate-950">{[d.marca, d.modelo].filter(Boolean).join(" ")}</p>
          <p className="text-sm text-slate-500">Lo deja en consignación</p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Pide</p>
          <p className="text-xl font-bold text-emerald-700">{formatCurrency(d.precio, d.moneda)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={String(label)} className="rounded-xl bg-slate-50 px-3 py-2">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</dt>
            <dd className="text-sm font-semibold text-slate-900">{value}</dd>
          </div>
        ))}
      </dl>
      {request.price_list_id ? (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />Publicada en el catálogo.
          <Link className="font-normal underline" to={`/lista-precios?unidad=${request.price_list_id}`}>Ver en la lista de precios</Link>
        </p>
      ) : (
        <details className="group rounded-xl border border-emerald-200 bg-emerald-50/40">
          <summary className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-sm font-semibold text-emerald-800">
            <Store className="h-4 w-4" />Revisar y publicar en el catálogo
          </summary>
          <div className="space-y-3 border-t border-emerald-200 p-3">
            <div className="grid gap-2 md:grid-cols-4">
              <Input value={form.brand} onChange={set("brand")} placeholder="Marca" />
              <Input value={form.unit} onChange={set("unit")} placeholder="Modelo" />
              <Input value={form.version} onChange={set("version")} placeholder="Versión" />
              <Input value={form.yearLabel} onChange={set("yearLabel")} placeholder="Año" />
              <Input value={form.kmLabel} onChange={set("kmLabel")} placeholder="Km" />
              <Input value={form.color} onChange={set("color")} placeholder="Color" />
              <Input value={form.fuel} onChange={set("fuel")} placeholder="Combustible" />
              <Input value={form.gearbox} onChange={set("gearbox")} placeholder="Caja" />
            </div>
            <div className="grid gap-2 md:grid-cols-[120px_200px]">
              <Select value={form.currency} onChange={set("currency")}>
                <option value="USD">USD</option>
                <option value="ARS">ARS</option>
              </Select>
              <Input value={form.price} onChange={set("price")} placeholder="Precio a publicar" inputMode="numeric" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Mensaje para el cliente</label>
              <Textarea value={form.respuesta} onChange={set("respuesta")} className="min-h-20" />
            </div>
            {error ? <p className="text-sm text-red-600">{error}</p> : null}
            <div className="flex justify-end">
              <Button disabled={publishing} onClick={() => void publish()} className="bg-emerald-600 hover:bg-emerald-500">
                <Store className="mr-2 h-4 w-4" />{publishing ? "Publicando…" : "Aprobar y publicar"}
              </Button>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}

function RequestRow({ request, active, onSelect }: { request: ClientRequest; active: boolean; onSelect: () => void }) {
  const meta = REQUEST_META[request.tipo];
  const subject = requestSubject(request).split(" · ")[0];
  const isNew = request.estado === "nueva";
  const last = lastClientMessage(request);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full gap-3 border-l-[3px] px-3 py-3 text-left transition",
        active ? "border-l-[#ff0a8a] bg-slate-100" : "border-l-transparent hover:bg-slate-50",
      )}
    >
      <TypeTile tipo={request.tipo} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className={cn("truncate text-sm text-slate-950", isNew ? "font-bold" : "font-semibold")}>{request.client?.nombre ?? "Cliente"}</span>
          <span className="ml-auto shrink-0 text-xs text-slate-400">{timeAgo(last.at)}</span>
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-700">{meta.label}</span>
          {subject ? <span className="truncate text-slate-500">· {subject}</span> : null}
        </span>
        {last.texto ? <span className="mt-1 line-clamp-1 text-xs text-slate-500">{last.texto}</span> : null}
        <span className="mt-1.5 flex items-center gap-2">
          {isNew ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[#ff0a8a]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#ff0a8a]" />{last.reply ? "Te contestó" : "Nueva"}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <span className={cn("h-1.5 w-1.5 rounded-full", STATE_META[request.estado].dot)} />
              {STATE_META[request.estado].label}
            </span>
          )}
          {request.asignado_a ? <span className="truncate text-[11px] text-slate-400">· Atiende {request.asignado_a}</span> : null}
          {request.fotos?.length ? <span className="text-[11px] text-slate-400">· {request.fotos.length} foto{request.fotos.length === 1 ? "" : "s"}</span> : null}
        </span>
      </span>
    </button>
  );
}

/** La unidad del catalogo, el auto del cliente o el que deja en consignacion. */
function SubjectCard({ request, onSaved }: { request: ClientRequest; onSaved: () => void }) {
  if (request.tipo === "consignacion" && request.datos) return <ConsignmentPanel request={request} onSaved={onSaved} />;
  if (request.unit) {
    const u = request.unit;
    const cash = u.cash_price ?? null;
    const list = u.list_price ?? null;
    return (
      <div className="flex gap-3">
        <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100">
          {u.photo_url ? <img src={u.photo_url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-slate-300"><Store className="h-6 w-6" /></div>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Le interesa</p>
          <p className="truncate text-base font-bold text-slate-950">{u.brand} {u.unit}</p>
          <p className="text-sm text-slate-600">
            {u.year_label ? `${u.year_label} · ` : ""}
            {cash ? <span className="font-semibold text-slate-900">{formatCurrency(cash, u.currency)} contado</span> : null}
            {cash && list && list !== cash ? <span className="text-slate-500"> · {formatCurrency(list, u.currency)} lista</span> : null}
            {!cash && list ? <span className="font-semibold text-slate-900">{formatCurrency(list, u.currency)}</span> : null}
          </p>
          <Link to={`/lista-precios?unidad=${u.id}`} className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-700 underline">
            Ver en la lista de precios<ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>
    );
  }
  if (request.vehicle) {
    const v = request.vehicle;
    return (
      <div className="flex items-center gap-3">
        <TypeTile tipo={request.tipo} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Su auto</p>
          <p className="truncate text-base font-bold text-slate-950">{[v.brand, v.model, v.year].filter(Boolean).join(" ")}</p>
          <p className="text-sm text-slate-600">
            {v.license_plate ? <span className="font-mono font-semibold uppercase">{v.license_plate}</span> : null}
            {request.kilometros != null ? `${v.license_plate ? " · " : ""}${request.kilometros.toLocaleString("es-AR")} km` : ""}
          </p>
        </div>
        <Link to={`/autos/${v.id}`} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-slate-700 underline">
          Ficha<ExternalLink className="h-3 w-3" />
        </Link>
      </div>
    );
  }
  return null;
}

function Label({ children }: { children: ReactNode }) {
  return <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{children}</p>;
}

function RequestDetail({
  request,
  replies,
  onSaved,
  onBack,
}: {
  request: ClientRequest;
  replies: MiJdQuickReply[];
  onSaved: () => void;
  onBack?: () => void;
}) {
  const [estado, setEstado] = useState<ClientRequestState>(request.estado);
  const [respuesta, setRespuesta] = useState(request.respuesta ?? "");
  const [notas, setNotas] = useState(request.notas_internas ?? "");
  const [asignado, setAsignado] = useState(request.asignado_a ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const meta = REQUEST_META[request.tipo];
  const phone = request.client?.celular || request.client?.telefono || "";
  const answerChanged = respuesta.trim() !== (request.respuesta ?? "").trim();
  const dirty = estado !== request.estado || answerChanged || notas !== (request.notas_internas ?? "") || asignado !== (request.asignado_a ?? "");
  const suggestions = replies.filter((r) => !r.tipo || r.tipo === request.tipo);
  const subject = requestSubject(request).split(" · ")[0];

  async function save(override?: ClientRequestState) {
    setSaving(true);
    setError("");
    try {
      const next = override ?? (answerChanged && estado === "nueva" ? "en_curso" : estado);
      await updateClientRequest(request.id, {
        estado: next,
        respuesta: answerChanged ? respuesta.trim() || null : undefined,
        notas_internas: notas.trim() || null,
        asignado_a: asignado.trim() || null,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
      setSaving(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-3 border-b border-slate-200 p-4 md:p-5">
        {onBack ? (
          <button type="button" onClick={onBack} className="-ml-1 mt-2 rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Volver">
            <ArrowLeft className="h-5 w-5" />
          </button>
        ) : null}
        <TypeTile tipo={request.tipo} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-950">{meta.label}</h3>
            <StateBadge estado={request.estado} />
          </div>
          <p className="truncate text-sm text-slate-600">{subject || "Sin unidad asociada"}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {formatDateTime(request.created_at)} · {timeAgo(request.created_at)}
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-5 p-4 md:p-5">
        {/* Cliente */}
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 p-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-900 text-sm font-bold text-white">
            {request.client ? initials(request.client.nombre) : <UserRound className="h-5 w-5" />}
          </span>
          <div className="min-w-44 flex-1">
            {request.client ? (
              <Link to={`/ventas/clientes/${request.client.id}`} className="block truncate font-semibold text-slate-950 hover:underline">
                {request.client.nombre}
              </Link>
            ) : (
              <p className="font-semibold text-slate-950">Cliente</p>
            )}
            <p className="text-xs text-slate-500">
              {request.client?.dni ? `DNI ${request.client.dni}` : ""}
              {phone ? `${request.client?.dni ? " · " : ""}${phone}` : ""}
            </p>
          </div>
          {phone ? (
            <div className="flex gap-2">
              <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">
                <Phone className="h-4 w-4" />Llamar
              </a>
              <a
                href={buildWhatsAppUrl(phone, whatsappText(request, respuesta))}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                <MessageCircle className="h-4 w-4" />WhatsApp
              </a>
            </div>
          ) : null}
        </div>

        {/* De que habla */}
        {request.unit || request.vehicle || (request.tipo === "consignacion" && request.datos) ? (
          <div className="rounded-2xl border border-slate-200 p-3">
            <SubjectCard request={request} onSaved={onSaved} />
          </div>
        ) : null}

        {/* Conversacion */}
        <div className="space-y-3">
          <Label>Conversación</Label>
          <div className="flex gap-2">
            <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600">
              {request.client ? initials(request.client.nombre) : "?"}
            </span>
            <div className="max-w-[85%] space-y-2">
              <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800">
                {request.mensaje ? <p className="whitespace-pre-wrap">{request.mensaje}</p> : <p className="italic text-slate-500">Mandó la solicitud sin mensaje.</p>}
                {request.kilometros != null && !request.vehicle ? <p className="mt-1 text-xs text-slate-500">Kilómetros: {request.kilometros.toLocaleString("es-AR")}</p> : null}
                {problemDevice(request) ? <p className="mt-1 text-xs text-slate-500">{problemDevice(request)}</p> : null}
              </div>
              {request.fotos?.length ? (
                <div className="flex flex-wrap gap-2">
                  {request.fotos.map((path) => (
                    <a key={path} href={requestPhotoUrl(path)} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl ring-1 ring-slate-200 transition hover:ring-slate-400">
                      <img src={requestPhotoUrl(path)} alt="Foto del cliente" className="h-24 w-24 object-cover" />
                    </a>
                  ))}
                </div>
              ) : null}
              <p className="text-[11px] text-slate-400">{timeAgo(request.created_at)} desde la app</p>
            </div>
          </div>
          {requestThread(request).map((message, i) =>
            message.de === "cliente" ? (
              <div key={`${message.at}-${i}`} className="max-w-[85%] pl-9">
                <div className="rounded-2xl rounded-tl-sm bg-slate-100 px-3.5 py-2.5 text-sm text-slate-800">
                  <p className="whitespace-pre-wrap">{message.texto}</p>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{timeAgo(message.at)} desde la app</p>
              </div>
            ) : (
              <div key={`${message.at}-${i}`} className="flex justify-end">
                <div className="max-w-[85%]">
                  <div className="rounded-2xl rounded-tr-sm bg-slate-900 px-3.5 py-2.5 text-sm text-white">
                    <p className="whitespace-pre-wrap">{message.texto}</p>
                  </div>
                  <p className="mt-1 text-right text-[11px] text-slate-400">
                    Respuesta de la agencia{request.asignado_a ? ` · ${request.asignado_a}` : ""} · {timeAgo(message.at)}
                  </p>
                </div>
              </div>
            ),
          )}
        </div>

        {/* Responder */}
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <Label>{request.respuesta ? "Editar respuesta" : "Responder"}</Label>
            <span className="text-[11px] text-slate-400">Le llega al cliente en la app, con aviso</span>
          </div>
          {suggestions.length ? (
            <div className="flex flex-wrap gap-1.5">
              <Sparkles className="mt-1 h-3.5 w-3.5 text-slate-400" />
              {suggestions.map((r) => (
                <button
                  key={r.titulo}
                  type="button"
                  title={fillReply(r.texto, request)}
                  onClick={() => setRespuesta(fillReply(r.texto, request))}
                  className="rounded-full bg-white px-2.5 py-1 text-xs! font-semibold! text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-900 hover:text-white hover:ring-slate-900"
                >
                  {r.titulo}
                </button>
              ))}
            </div>
          ) : null}
          <Textarea value={respuesta} onChange={(e) => setRespuesta(e.target.value)} placeholder="Escribí la respuesta o elegí una rápida…" className="min-h-24 bg-white" />
        </div>

        {/* Gestion interna */}
        <div className="space-y-3">
          <Label>Estado</Label>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {STATES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setEstado(s)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs! font-semibold! ring-1 ring-inset transition",
                  estado === s ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-400",
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", estado === s ? "bg-white" : STATE_META[s].dot)} />
                {STATE_META[s].label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
            <div className="space-y-1">
              <Label>Atiende</Label>
              <Input value={asignado} onChange={(e) => setAsignado(e.target.value)} placeholder="Nombre del vendedor" />
            </div>
            <div className="space-y-1">
              <Label>Notas internas</Label>
              <Input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="No las ve el cliente" />
            </div>
          </div>
        </div>
        {error ? <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:px-5">
        {request.estado !== "resuelta" ? (
          <Button variant="outline" disabled={saving} onClick={() => void save("resuelta")}>
            <CheckCircle2 className="mr-2 h-4 w-4 text-emerald-600" />Marcar resuelta
          </Button>
        ) : null}
        <Button disabled={!dirty || saving} onClick={() => void save()} className={answerChanged ? "bg-[#ff0a8a] hover:bg-[#e00079]" : undefined}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : answerChanged ? <Send className="mr-2 h-4 w-4" /> : null}
          {answerChanged ? "Enviar respuesta" : "Guardar cambios"}
        </Button>
      </div>
    </div>
  );
}

/** Mi JD > Solicitudes: bandeja de lo que mandan los clientes desde la app. La respuesta le llega al cliente. */
export function SolicitudesTab({ onChange }: { onChange?: () => void }) {
  const wide = useWide();
  const [requests, setRequests] = useState<ClientRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tipo, setTipo] = useState<"" | ClientRequestType>("");
  const [estado, setEstado] = useState<StateFilter>("pendientes");
  const [query, setQuery] = useState("");
  const [params] = useSearchParams();
  // ?id= abre una solicitud puntual (p. ej. desde la actividad de un cliente).
  const [selectedId, setSelectedId] = useState<string | null>(() => params.get("id"));
  const [replies, setReplies] = useState<MiJdQuickReply[]>(DEFAULT_QUICK_REPLIES);

  const fetchRequests = useCallback(
    () =>
      listClientRequests()
        .then((rows) => {
          setRequests(rows);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudieron cargar las solicitudes."))
        .finally(() => setLoading(false)),
    [],
  );

  const load = useCallback(() => {
    setLoading(true);
    onChange?.();
    return fetchRequests();
  }, [fetchRequests, onChange]);

  useEffect(() => {
    void fetchRequests();
    getMiJdConfig()
      .then(({ config }) => {
        if (config.respuestas.length) setReplies(config.respuestas);
      })
      .catch(() => undefined);
  }, [fetchRequests]);

  // Primero lo último que escribieron: una consulta vieja con una contestación nueva sube.
  const byState = useMemo(
    () =>
      requests
        .filter((r) => matchesState(r, estado) && matchesSearch(r, query.trim()))
        .sort((a, b) => Date.parse(lastClientMessage(b).at) - Date.parse(lastClientMessage(a).at)),
    [requests, estado, query],
  );
  const visible = useMemo(() => byState.filter((r) => !tipo || r.tipo === tipo), [byState, tipo]);
  const stateCount = (f: StateFilter) => requests.filter((r) => matchesState(r, f)).length;
  const typeCount = (t: ClientRequestType) => byState.filter((r) => r.tipo === t).length;

  const explicit = requests.find((r) => r.id === selectedId);
  const current = explicit ?? (wide ? visible[0] : undefined);
  const showList = wide || !explicit;
  const showDetail = wide || Boolean(explicit);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-2xl bg-slate-100 p-1">
          {STATE_FILTERS.map((f) => {
            const count = f.id === "todas" ? requests.length : stateCount(f.id);
            const active = estado === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setEstado(f.id);
                  setSelectedId(null);
                }}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm! font-semibold! transition",
                  active ? "bg-white text-slate-950 shadow-sm" : "text-slate-500 hover:text-slate-800",
                )}
              >
                {f.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] font-bold",
                    f.id === "nueva" && count ? "bg-[#ff0a8a] text-white" : active ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600",
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <Button variant="ghost" className="ml-auto" onClick={() => void load()}>
          <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />Actualizar
        </Button>
      </div>

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(320px,400px)_1fr]">
        {showList ? (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm lg:sticky lg:top-4">
            <div className="space-y-2.5 border-b border-slate-200 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cliente, DNI, auto o mensaje" className="h-10 pl-9" />
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setTipo("")}
                  className={cn("rounded-full px-2.5 py-1 text-xs! font-semibold! ring-1 ring-inset transition", !tipo ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-600 ring-slate-200 hover:ring-slate-400")}
                >
                  Todo · {byState.length}
                </button>
                {TYPES.map((t) => {
                  const meta = REQUEST_META[t];
                  const Icon = meta.icon;
                  const count = typeCount(t);
                  if (!count && tipo !== t) return null;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTipo(tipo === t ? "" : t)}
                      className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs! font-semibold! ring-1 ring-inset transition", tipo === t ? "bg-slate-900 text-white ring-slate-900" : meta.chip)}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {meta.label} · {count}
                    </button>
                  );
                })}
              </div>
            </div>
            {loading && !requests.length ? (
              <p className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
            ) : visible.length ? (
              <div className="max-h-[70vh] divide-y divide-slate-100 overflow-y-auto">
                {visible.map((r) => (
                  <RequestRow key={r.id} request={r} active={current?.id === r.id} onSelect={() => setSelectedId(r.id)} />
                ))}
              </div>
            ) : (
              <div className="grid place-items-center gap-2 p-10 text-center">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Inbox className="h-6 w-6" /></span>
                <p className="text-sm font-semibold text-slate-700">{estado === "pendientes" && !query && !tipo ? "Todo al día" : "Nada con esos filtros"}</p>
                <p className="text-xs text-slate-500">{estado === "pendientes" && !query && !tipo ? "No hay solicitudes pendientes de los clientes." : "Probá con otro estado o tipo."}</p>
              </div>
            )}
          </div>
        ) : null}

        {showDetail ? (
          <div className="min-h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {current ? (
              <RequestDetail
                key={`${current.id}-${current.updated_at}`}
                request={current}
                replies={replies}
                onBack={wide ? undefined : () => setSelectedId(null)}
                onSaved={() => void load()}
              />
            ) : (
              <div className="grid h-full min-h-[420px] place-items-center p-10 text-center">
                <div className="space-y-2">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400"><Inbox className="h-7 w-7" /></span>
                  <p className="text-sm font-semibold text-slate-700">Elegí una solicitud</p>
                  <p className="text-xs text-slate-500">Acá ves el detalle, respondés y la gestionás.</p>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

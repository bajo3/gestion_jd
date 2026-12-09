import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { listClientRequests, REQUEST_STATE_LABELS, requestPhotoUrl, updateClientRequest } from "@/services/miJdService";
import { CLIENT_REQUEST_LABELS, type ClientRequest, type ClientRequestState, type ClientRequestType } from "@/types/miJd";

const STATE_STYLES: Record<ClientRequestState, string> = {
  nueva: "border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700",
  en_curso: "border-amber-200 bg-amber-50 text-amber-700",
  resuelta: "border-emerald-200 bg-emerald-50 text-emerald-700",
  descartada: "border-slate-200 bg-slate-100 text-slate-600",
};

function subject(request: ClientRequest) {
  if (request.unit) {
    const price = request.unit.cash_price ?? request.unit.list_price;
    return `${request.unit.brand} ${request.unit.unit}${request.unit.year_label ? ` ${request.unit.year_label}` : ""}${price ? ` · ${formatCurrency(price, request.unit.currency)}` : ""}`;
  }
  if (request.vehicle) {
    return [request.vehicle.brand, request.vehicle.model, request.vehicle.year, request.vehicle.license_plate].filter(Boolean).join(" ");
  }
  return "";
}

function whatsappText(request: ClientRequest) {
  const name = request.client?.nombre?.split(/\s+/)[0] || "";
  const about = subject(request);
  return `¡Hola${name ? ` ${name}` : ""}! Te escribimos de Jesús Díaz Automotores por tu ${CLIENT_REQUEST_LABELS[request.tipo].toLowerCase()}${about ? ` (${about})` : ""} desde Mi JD.`;
}

function RequestCard({ request, onSaved }: { request: ClientRequest; onSaved: () => void }) {
  const [estado, setEstado] = useState<ClientRequestState>(request.estado);
  const [respuesta, setRespuesta] = useState(request.respuesta ?? "");
  const [notas, setNotas] = useState(request.notas_internas ?? "");
  const [asignado, setAsignado] = useState(request.asignado_a ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const phone = request.client?.celular || request.client?.telefono || "";
  const dirty =
    estado !== request.estado ||
    respuesta !== (request.respuesta ?? "") ||
    notas !== (request.notas_internas ?? "") ||
    asignado !== (request.asignado_a ?? "");

  async function save() {
    setSaving(true);
    setError("");
    try {
      const answerChanged = respuesta.trim() !== (request.respuesta ?? "").trim();
      await updateClientRequest(request.id, {
        estado: answerChanged && estado === "nueva" ? "en_curso" : estado,
        respuesta: answerChanged ? respuesta.trim() || null : undefined,
        notas_internas: notas.trim() || null,
        asignado_a: asignado.trim() || null,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className={STATE_STYLES[request.estado]}>{REQUEST_STATE_LABELS[request.estado]}</Badge>
              <span className="font-semibold text-slate-950">{CLIENT_REQUEST_LABELS[request.tipo]}</span>
              <span className="text-sm text-slate-500">{formatDateTime(request.created_at)}</span>
            </div>
            <p className="mt-1 text-sm text-slate-700">
              {request.client ? <Link className="font-semibold underline" to={`/ventas/clientes/${request.client.id}`}>{request.client.nombre}</Link> : "Cliente"}
              {request.client?.dni ? ` · DNI ${request.client.dni}` : ""}
              {subject(request) ? ` · ${subject(request)}` : ""}
            </p>
          </div>
          {phone ? (
            <a href={buildWhatsAppUrl(phone, whatsappText(request))} target="_blank" rel="noreferrer">
              <Button variant="outline"><MessageCircle className="mr-2 h-4 w-4" />WhatsApp</Button>
            </a>
          ) : null}
        </div>

        {request.mensaje ? <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-sm text-slate-800">{request.mensaje}</p> : null}
        {request.kilometros !== null ? <p className="text-sm text-slate-600">Kilómetros: {request.kilometros.toLocaleString("es-AR")}</p> : null}
        {request.fotos?.length ? (
          <div className="flex flex-wrap gap-2">
            {request.fotos.map((path) => (
              <a key={path} href={requestPhotoUrl(path)} target="_blank" rel="noreferrer">
                <img src={requestPhotoUrl(path)} alt="Foto del cliente" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
              </a>
            ))}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-[1fr_200px]">
          <div className="space-y-1">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Respuesta (la ve el cliente)</label>
            <Textarea value={respuesta} onChange={(e) => setRespuesta(e.target.value)} placeholder="Ej: Tu auto vale aproximadamente $ … Te esperamos para verlo." />
          </div>
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Estado</label>
              <Select value={estado} onChange={(e) => setEstado(e.target.value as ClientRequestState)}>
                {Object.entries(REQUEST_STATE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Atiende</label>
              <Input value={asignado} onChange={(e) => setAsignado(e.target.value)} placeholder="Nombre" />
            </div>
          </div>
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Notas internas</label>
          <Input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="No las ve el cliente" />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <div className="flex justify-end">
          <Button disabled={!dirty || saving} onClick={() => void save()}>{saving ? "Guardando…" : "Guardar"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function SolicitudesPage() {
  const [requests, setRequests] = useState<ClientRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tipo, setTipo] = useState<"" | ClientRequestType>("");
  const [estado, setEstado] = useState<"abiertas" | "" | ClientRequestState>("abiertas");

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
    return fetchRequests();
  }, [fetchRequests]);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  const visible = useMemo(
    () =>
      requests.filter(
        (r) =>
          (!tipo || r.tipo === tipo) &&
          (estado === "" || (estado === "abiertas" ? r.estado === "nueva" || r.estado === "en_curso" : r.estado === estado)),
      ),
    [requests, tipo, estado],
  );
  const nuevas = requests.filter((r) => r.estado === "nueva").length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Mi JD"
        title="Solicitudes"
        description="Consultas, reclamos, tasaciones e interés por unidades que mandan los clientes desde la app. La respuesta le llega al cliente en Mi JD."
        actions={<Button variant="outline" onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Actualizar</Button>}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Select className="w-auto" value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
          <option value="abiertas">Abiertas</option>
          <option value="">Todas</option>
          {Object.entries(REQUEST_STATE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select className="w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
          <option value="">Todos los tipos</option>
          {Object.entries(CLIENT_REQUEST_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        {nuevas ? <Badge className={STATE_STYLES.nueva}>{nuevas} nueva{nuevas === 1 ? "" : "s"}</Badge> : null}
      </div>
      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
      ) : visible.length ? (
        <div className="space-y-4">{visible.map((r) => <RequestCard key={`${r.id}-${r.updated_at}`} request={r} onSaved={() => void load()} />)}</div>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No hay solicitudes con esos filtros.</p>
      )}
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { BookOpen, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FormField } from "@/components/shared/FormField";
import { formatCurrency, formatDate } from "@/lib/utils";
import { addServiceRecord, deleteServiceRecord, listServiceRecords, requestPhotoUrl } from "@/services/miJdService";
import { SERVICE_RECORD_LABELS, type ServiceRecord, type ServiceRecordType } from "@/types/miJd";

function todayIso() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const emptyForm = { fecha: todayIso(), tipo: "service" as ServiceRecordType, kilometros: "", descripcion: "", taller: "", costo: "", vencimiento: "" };

/** Libreta del auto: services, reparaciones y km. La ve el cliente en Mi JD. */
export function VehicleServiceBook({ vehicleId }: { vehicleId: string }) {
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      listServiceRecords(vehicleId)
        .then((rows) => {
          setRecords(rows);
          setError("");
        })
        .catch((err: unknown) => setError(err instanceof Error ? err.message : "No se pudo cargar la libreta."))
        .finally(() => setLoading(false)),
    [vehicleId],
  );

  useEffect(() => {
    let active = true;
    listServiceRecords(vehicleId)
      .then((rows) => active && setRecords(rows))
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "No se pudo cargar la libreta."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [vehicleId]);

  async function save() {
    const km = form.kilometros.replace(/\D/g, "");
    if (form.tipo === "km" && !km) {
      setError("Indicá los kilómetros.");
      return;
    }
    if (form.tipo === "vtv" && !form.vencimiento) {
      setError("Indicá el vencimiento de la VTV.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await addServiceRecord({
        vehicle_id: vehicleId,
        fecha: form.fecha || todayIso(),
        tipo: form.tipo,
        kilometros: km ? Number(km) : null,
        descripcion: form.descripcion.trim() || null,
        taller: form.taller.trim() || null,
        costo: form.costo.replace(/\D/g, "") ? Number(form.costo.replace(/\D/g, "")) : null,
        vencimiento: form.vencimiento || null,
      });
      setForm({ ...emptyForm, fecha: todayIso() });
      setOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(record: ServiceRecord) {
    if (!window.confirm("¿Borrar este registro de la libreta? El cliente también deja de verlo.")) return;
    try {
      await deleteServiceRecord(record.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo borrar.");
    }
  }

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-fuchsia-600" />
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Libreta</h2>
              <p className="text-xs text-slate-500">Services, reparaciones y km. El cliente la ve en Mi JD.</p>
            </div>
          </div>
          <Button variant="outline" className="shrink-0" onClick={() => setOpen((v) => !v)}>
            <Plus className="mr-2 h-4 w-4" />Cargar
          </Button>
        </div>

        {open ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Tipo">
                <Select value={form.tipo} onChange={(e) => set("tipo", e.target.value)}>
                  {Object.entries(SERVICE_RECORD_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </Select>
              </FormField>
              <FormField label="Fecha"><Input type="date" value={form.fecha} onChange={(e) => set("fecha", e.target.value)} /></FormField>
              <FormField label="Kilómetros"><Input inputMode="numeric" value={form.kilometros} onChange={(e) => set("kilometros", e.target.value)} /></FormField>
              {form.tipo === "vtv" ? (
                <FormField label="Vence"><Input type="date" value={form.vencimiento} onChange={(e) => set("vencimiento", e.target.value)} /></FormField>
              ) : (
                <FormField label="Taller"><Input value={form.taller} onChange={(e) => set("taller", e.target.value)} placeholder="Opcional" /></FormField>
              )}
              <FormField label="Detalle" className="sm:col-span-2"><Input value={form.descripcion} onChange={(e) => set("descripcion", e.target.value)} placeholder="Ej: cambio de aceite y filtros" /></FormField>
              <FormField label="Costo"><Input inputMode="numeric" value={form.costo} onChange={(e) => set("costo", e.target.value)} placeholder="Opcional" /></FormField>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button disabled={saving} onClick={() => void save()}>{saving ? "Guardando…" : "Guardar"}</Button>
            </div>
          </div>
        ) : null}

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        {loading ? (
          <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>
        ) : records.length ? (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {records.map((record) => (
              <li key={record.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{SERVICE_RECORD_LABELS[record.tipo] ?? record.tipo}</span>
                    <span className="text-slate-500">{formatDate(record.fecha)}</span>
                    {record.kilometros !== null ? <span className="text-slate-500">· {record.kilometros.toLocaleString("es-AR")} km</span> : null}
                    {record.source === "cliente" ? <Badge className="border-blue-200 bg-blue-50 text-blue-700">Cargó el cliente</Badge> : null}
                  </div>
                  {record.descripcion ? <p className="text-slate-700">{record.descripcion}</p> : null}
                  <p className="text-xs text-slate-500">
                    {[record.taller, record.vencimiento ? `Vence ${formatDate(record.vencimiento)}` : "", record.costo ? formatCurrency(record.costo) : ""].filter(Boolean).join(" · ")}
                  </p>
                  {record.storage_path ? <a className="text-xs font-semibold text-fuchsia-700 underline" href={requestPhotoUrl(record.storage_path)} target="_blank" rel="noreferrer">Ver comprobante</a> : null}
                </div>
                <Button variant="ghost" className="h-8 px-2 py-0" aria-label="Borrar" onClick={() => void remove(record)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-sm text-slate-500">Sin registros todavía.</p>
        )}
      </CardContent>
    </Card>
  );
}

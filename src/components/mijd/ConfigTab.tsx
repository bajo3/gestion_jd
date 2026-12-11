import { useEffect, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ExternalLink, Loader2, MapPin, MessageSquareText, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/utils";
import { MI_JD_ANDROID_PACKAGE, miJdActivationUrl } from "@/lib/miJd";
import { getMiJdConfig, saveMiJdConfig } from "@/services/miJdService";
import { CLIENT_REQUEST_LABELS, DEFAULT_MI_JD_CONFIG, DEFAULT_QUICK_REPLIES, type MiJdCatalogPrice, type MiJdConfig, type MiJdQuickReply } from "@/types/miJd";
import { REQUEST_META } from "./requestMeta";

/** Sucursal en el formulario: horarios y telefonos como texto, uno por linea. */
type SucursalForm = { nombre: string; direccion: string; mapa: string; horarios: string; telefonos: string };

type Form = {
  whatsapp: string;
  sucursales: SucursalForm[];
  service_km: string;
  service_meses: string;
  precio_catalogo: MiJdCatalogPrice;
  apk_url: string;
  apk_version: string;
  respuestas: MiJdQuickReply[];
};

const EMPTY_SUCURSAL: SucursalForm = { nombre: "", direccion: "", mapa: "", horarios: "", telefonos: "" };

function toForm(config: MiJdConfig): Form {
  return {
    whatsapp: config.whatsapp,
    sucursales: config.sucursales.map((s) => ({ ...s, horarios: s.horarios.join("\n"), telefonos: s.telefonos.join("\n") })),
    service_km: String(config.service_km),
    service_meses: String(config.service_meses),
    precio_catalogo: config.precio_catalogo,
    apk_url: config.apk_url,
    apk_version: config.apk_version,
    respuestas: config.respuestas.map((r) => ({ ...r })),
  };
}

const splitLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

function fromForm(form: Form): MiJdConfig {
  return {
    whatsapp: form.whatsapp.replace(/\D/g, ""),
    sucursales: form.sucursales.map((s) => ({
      nombre: s.nombre.trim(),
      direccion: s.direccion.trim(),
      mapa: s.mapa.trim(),
      horarios: splitLines(s.horarios),
      telefonos: splitLines(s.telefonos),
    })),
    service_km: Number(form.service_km.replace(/\D/g, "")) || DEFAULT_MI_JD_CONFIG.service_km,
    service_meses: Number(form.service_meses.replace(/\D/g, "")) || DEFAULT_MI_JD_CONFIG.service_meses,
    precio_catalogo: form.precio_catalogo,
    apk_url: form.apk_url.trim(),
    apk_version: form.apk_version.trim(),
    respuestas: form.respuestas
      .map((r) => ({ titulo: r.titulo.trim(), texto: r.texto.trim(), tipo: r.tipo }))
      .filter((r) => r.titulo && r.texto),
  };
}

function badMapLink(value: string) {
  const link = value.trim();
  return Boolean(link) && !/^https:\/\//i.test(link);
}

/** Mismo formato que acepta la API: 0.2, 0.2.0, 1.10.3. */
function badVersion(value: string) {
  const v = value.trim();
  return Boolean(v) && !/^\d{1,3}(\.\d{1,3}){0,2}$/.test(v);
}

/** Argentina: 549 + caracteristica sin 0 + numero sin 15 (12 o 13 digitos en total). */
function whatsappProblem(value: string) {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (!digits.startsWith("549")) return "Tiene que empezar con 549 (país + celular).";
  if (digits.length < 12 || digits.length > 13) return "Revisá el número: 549 + característica sin 0 + número sin 15.";
  return "";
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-slate-100 py-3 last:border-0 sm:grid-cols-[200px_1fr] sm:gap-4">
      <div className="text-sm font-medium text-slate-700">{label}</div>
      <div className="min-w-0 text-sm text-slate-600">{children}</div>
    </div>
  );
}

/** Lo que no se edita: como se instala la app y como funciona. */
function AppInfo() {
  return (
    <Card>
      <CardContent>
        <h2 className="text-lg font-semibold text-slate-950">La app</h2>
        <InfoRow label="App para Android">
          <a className="inline-flex items-center gap-1 text-slate-900 underline-offset-2 hover:underline" href="https://expo.dev/accounts/bajo31/projects/mi-jd/builds" target="_blank" rel="noreferrer">
            Descargas del APK (Expo) <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <div className="text-xs text-slate-500">Paquete {MI_JD_ANDROID_PACKAGE}. Para iPhone hace falta publicarla con una cuenta de Apple.</div>
        </InfoRow>
        <InfoRow label="Link de activación">
          <code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-xs">{miJdActivationUrl("30123456", "123456")}</code>
          <div className="text-xs text-slate-500">Va en el QR y en el WhatsApp de bienvenida: abre la app con el DNI y el código cargados.</div>
        </InfoRow>
        <InfoRow label="Acceso de clientes">
          DNI y código de 6 números que vence en 30 días; con el código el cliente crea su contraseña. Un código nuevo cierra su sesión. Puede entrar con huella o Face ID si lo activa.
        </InfoRow>
        <InfoRow label="Avisos al cliente">Notificación al celular cuando se responde una solicitud suya y cuando se publica su auto en consignación.</InfoRow>
      </CardContent>
    </Card>
  );
}

/** Respuestas rapidas de Solicitudes. Vacias: se usan las de fabrica. */
function QuickRepliesCard({ value, onChange }: { value: MiJdQuickReply[]; onChange: (next: MiJdQuickReply[]) => void }) {
  const custom = value.length > 0;
  const update = (index: number, patch: Partial<MiJdQuickReply>) => onChange(value.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-950"><MessageSquareText className="h-5 w-5 text-slate-400" />Respuestas rápidas</h2>
            <p className="text-sm text-slate-500">
              Aparecen en Solicitudes para responder con un clic. <code className="rounded bg-slate-100 px-1 text-xs">{"{nombre}"}</code> y{" "}
              <code className="rounded bg-slate-100 px-1 text-xs">{"{auto}"}</code> se completan solos.
            </p>
          </div>
          {custom ? (
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => onChange([])}><RotateCcw className="mr-2 h-4 w-4" />Volver a las de fábrica</Button>
              <Button variant="outline" onClick={() => onChange([...value, { titulo: "", texto: "", tipo: "" }])}><Plus className="mr-2 h-4 w-4" />Agregar</Button>
            </div>
          ) : (
            <Button variant="outline" onClick={() => onChange(DEFAULT_QUICK_REPLIES.map((r) => ({ ...r })))}>Personalizar</Button>
          )}
        </div>
        {custom ? (
          <div className="space-y-2">
            {value.map((r, index) => (
              <div key={index} className="grid items-start gap-2 rounded-xl border border-slate-200 p-3 md:grid-cols-[180px_180px_1fr_auto]">
                <Input value={r.titulo} onChange={(e) => update(index, { titulo: e.target.value })} placeholder="Título del botón" />
                <Select value={r.tipo} onChange={(e) => update(index, { tipo: e.target.value as MiJdQuickReply["tipo"] })}>
                  <option value="">Para todas</option>
                  {Object.entries(CLIENT_REQUEST_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </Select>
                <Textarea rows={2} className="min-h-0" value={r.texto} onChange={(e) => update(index, { texto: e.target.value })} placeholder="Hola {nombre}, …" />
                <Button variant="ghost" className="px-2 text-red-600" title="Quitar" onClick={() => onChange(value.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {DEFAULT_QUICK_REPLIES.map((r) => {
              const meta = r.tipo ? REQUEST_META[r.tipo] : null;
              return (
                <div key={r.titulo} className="rounded-xl bg-slate-50 p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    {r.titulo}
                    <span className={meta ? `rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.chip}` : "rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-500 ring-1 ring-inset ring-slate-200"}>
                      {meta ? meta.label : "Todas"}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{r.texto}</p>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Mi JD > Configuracion: datos de la agencia y reglas que usa la app. */
export function ConfigTab() {
  const [form, setForm] = useState<Form>(() => toForm(DEFAULT_MI_JD_CONFIG));
  const [saved, setSaved] = useState<string>(JSON.stringify(fromForm(toForm(DEFAULT_MI_JD_CONFIG))));
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    getMiJdConfig()
      .then((result) => {
        if (!active) return;
        setForm(toForm(result.config));
        setSaved(JSON.stringify(result.config));
        setUpdatedAt(result.updatedAt);
        setMissingTable(result.missingTable);
      })
      .catch((err: unknown) => active && setError(err instanceof Error ? err.message : "No se pudo cargar la configuración."))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setSucursal = (index: number, patch: Partial<SucursalForm>) =>
    setForm((f) => ({ ...f, sucursales: f.sucursales.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));
  const moveSucursal = (index: number, delta: number) =>
    setForm((f) => {
      const next = [...f.sucursales];
      const target = index + delta;
      if (target < 0 || target >= next.length) return f;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...f, sucursales: next };
    });

  const current = fromForm(form);
  const dirty = JSON.stringify(current) !== saved;
  const waProblem = whatsappProblem(form.whatsapp);
  const invalid = Boolean(waProblem) || form.sucursales.some((s) => badMapLink(s.mapa)) || badMapLink(form.apk_url) || badVersion(form.apk_version);

  async function save() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const clean = await saveMiJdConfig(current);
      setForm(toForm(clean));
      setSaved(JSON.stringify(clean));
      setUpdatedAt(new Date().toISOString());
      setNotice("Guardado. Los clientes lo ven la próxima vez que abren la app.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" />Cargando…</p>;
  }

  return (
    <div className="space-y-4">
      {missingTable ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Para guardar falta aplicar en la base la migración 20261209d_mi_jd_config.sql. Mientras tanto la app usa estos valores por defecto.
        </p>
      ) : null}

      <Card>
        <CardContent className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Contacto</h2>
            <p className="text-sm text-slate-500">El botón de WhatsApp de la app (consultas, unidades, sucursales) escribe a este número.</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <FormField className="w-full max-w-xs" label="WhatsApp de la agencia">
              <Input inputMode="numeric" value={form.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} placeholder="5492494123456" />
            </FormField>
            {form.whatsapp && !waProblem ? (
              <a href={`https://wa.me/${form.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">
                <Button variant="outline">Probar</Button>
              </a>
            ) : null}
          </div>
          <p className={waProblem ? "text-xs text-red-600" : "text-xs text-slate-500"}>
            {waProblem || "Con 549 + característica sin 0 + número sin 15. Ej: 5492494123456. Vacío: la app no muestra los botones de WhatsApp."}
          </p>
          <FormField className="w-full" label="Link de descarga para Android" hint='Va en el botón "Descargar" del link de activación que reciben los clientes. Pegá el link del APK (Expo) o de Google Play.'>
            <Input value={form.apk_url} onChange={(e) => set("apk_url", e.target.value)} placeholder="https://expo.dev/artifacts/eas/….apk" />
            {badMapLink(form.apk_url) ? <span className="text-xs font-normal text-red-600">Tiene que empezar con https://</span> : null}
          </FormField>
          <FormField className="w-full sm:w-64" label="Versión de esa APK" hint='Ej: 0.2.0. Quien tenga una más vieja ve "Hay una versión nueva" con el botón para bajarla.'>
            <Input value={form.apk_version} onChange={(e) => set("apk_version", e.target.value)} placeholder="0.2.0" />
            {badVersion(form.apk_version) ? <span className="text-xs font-normal text-red-600">Usá números con puntos, como 0.2.0</span> : null}
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Sucursales</h2>
              <p className="text-sm text-slate-500">Aparecen en "Sucursales y horarios" y en cada unidad del catálogo ("Vení a verla").</p>
            </div>
            <Button variant="outline" onClick={() => set("sucursales", [...form.sucursales, { ...EMPTY_SUCURSAL }])}>
              <Plus className="mr-2 h-4 w-4" />Agregar sucursal
            </Button>
          </div>
          {form.sucursales.length ? (
            form.sucursales.map((s, index) => (
              <div key={index} className="space-y-3 rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800"><MapPin className="h-4 w-4 text-fuchsia-600" />{s.nombre || `Sucursal ${index + 1}`}</p>
                  <div className="flex gap-1">
                    <Button variant="ghost" className="px-2" title="Subir" disabled={index === 0} onClick={() => moveSucursal(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
                    <Button variant="ghost" className="px-2" title="Bajar" disabled={index === form.sucursales.length - 1} onClick={() => moveSucursal(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
                    <Button variant="ghost" className="px-2 text-red-600" title="Quitar" onClick={() => set("sucursales", form.sucursales.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
                <div className="grid items-start gap-3 md:grid-cols-2">
                  <FormField label="Nombre"><Input value={s.nombre} onChange={(e) => setSucursal(index, { nombre: e.target.value })} placeholder="Casa central" /></FormField>
                  <FormField label="Dirección"><Input value={s.direccion} onChange={(e) => setSucursal(index, { direccion: e.target.value })} placeholder="Av. Colón 1234, Tandil" /></FormField>
                  <FormField label="Link de Google Maps" hint='Para el botón "Cómo llegar". En Maps: Compartir > Copiar vínculo.'>
                    <Input value={s.mapa} onChange={(e) => setSucursal(index, { mapa: e.target.value })} placeholder="https://maps.app.goo.gl/…" />
                    {badMapLink(s.mapa) ? <span className="text-xs font-normal text-red-600">Tiene que empezar con https://</span> : null}
                  </FormField>
                  <FormField label="Teléfonos" hint="Uno por línea. El primero es el del botón Llamar.">
                    <Textarea rows={2} value={s.telefonos} onChange={(e) => setSucursal(index, { telefonos: e.target.value })} placeholder="2494 123456" />
                  </FormField>
                  <FormField label="Horarios" hint="Uno por línea, tal cual se muestran.">
                    <Textarea rows={3} value={s.horarios} onChange={(e) => setSucursal(index, { horarios: e.target.value })} placeholder={"Lunes a viernes de 9 a 13 y de 16 a 20\nSábados de 9 a 13"} />
                  </FormField>
                </div>
              </div>
            ))
          ) : (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">Sin sucursales: la app muestra "Pronto vas a ver las sucursales acá".</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Reglas de la app</h2>
            <p className="text-sm text-slate-500">El service se avisa al cliente (y como seguimiento en el CRM) por lo que llegue primero: los km o los meses desde el último service.</p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <FormField label="Service cada (km)">
              <Input inputMode="numeric" value={form.service_km} onChange={(e) => set("service_km", e.target.value)} />
            </FormField>
            <FormField label="o cada (meses)">
              <Input inputMode="numeric" value={form.service_meses} onChange={(e) => set("service_meses", e.target.value)} />
            </FormField>
            <FormField label="Precio en el catálogo">
              <Select value={form.precio_catalogo} onChange={(e) => set("precio_catalogo", e.target.value as MiJdCatalogPrice)}>
                <option value="ambos">Contado y de lista</option>
                <option value="contado">Solo contado</option>
                <option value="lista">Solo de lista</option>
              </Select>
            </FormField>
          </div>
        </CardContent>
      </Card>

      <QuickRepliesCard value={form.respuestas} onChange={(next) => set("respuestas", next)} />

      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {notice ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {updatedAt ? <span className="text-xs text-slate-500">Última modificación: {formatDateTime(updatedAt)}</span> : null}
        <Button disabled={!dirty || saving || missingTable || invalid} onClick={() => void save()}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          {saving ? "Guardando…" : "Guardar configuración"}
        </Button>
      </div>

      <AppInfo />
    </div>
  );
}

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, Loader2, MessageCircle, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/utils";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { miJdActivationUrl, miJdWelcomeMessage } from "@/lib/miJd";
import { getMiJdStatus, issueMiJdCode, type MiJdAccountStatus } from "@/services/miJdService";

type Props = {
  clientId: string;
  clientName: string;
  dni: string;
  phone: string;
  /** En Operacion finalizada: texto del paso de entrega. */
  variant?: "entrega" | "ficha";
  /** Se llama despues de generar un codigo (p. ej. para refrescar una lista). */
  onIssued?: () => void;
};

export function MiJdAccessCard({ clientId, clientName, dni, phone, variant = "ficha", onIssued }: Props) {
  const [status, setStatus] = useState<MiJdAccountStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [issued, setIssued] = useState<{ code: string; expiresAt: string; qr: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    getMiJdStatus([clientId])
      .then((map) => active && setStatus(map[clientId] ?? null))
      .catch(() => active && setStatus(null))
      .finally(() => active && setLoadingStatus(false));
    return () => {
      active = false;
    };
  }, [clientId]);

  async function issue() {
    if (status?.activatedAt && !window.confirm("El cliente ya tiene la app activa. Un código nuevo cierra su sesión y le pide crear otra contraseña. ¿Seguir?")) return;
    setBusy(true);
    setError("");
    try {
      const result = await issueMiJdCode(clientId);
      const qr = await QRCode.toDataURL(miJdActivationUrl(dni, result.code), { margin: 1, width: 240 });
      setIssued({ ...result, qr });
      setStatus((current) => ({
        clientId,
        activatedAt: current?.activatedAt ?? null,
        lastLoginAt: current?.lastLoginAt ?? null,
        activationExpiresAt: result.expiresAt,
        codePending: true,
      }));
      onIssued?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el código.");
    } finally {
      setBusy(false);
    }
  }

  const message = issued ? miJdWelcomeMessage(clientName, dni, issued.code) : "";
  const hasDni = dni.replace(/\D/g, "").length >= 6;

  let badge = <Badge className="border-slate-200 bg-slate-50 text-slate-600">Sin código</Badge>;
  if (status?.activatedAt) badge = <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700">Activa desde {formatDate(status.activatedAt)}</Badge>;
  else if (status?.codePending) badge = <Badge className="border-amber-200 bg-amber-50 text-amber-700">Código pendiente</Badge>;

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-fuchsia-600" />
            <h2 className="text-lg font-semibold text-slate-950">{variant === "entrega" ? "Entregar Mi JD" : "Mi JD"}</h2>
          </div>
          {loadingStatus ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : badge}
        </div>

        {variant === "entrega" ? (
          <p className="text-sm text-slate-600">
            Mostrale el QR al cliente para que instale la app, o mandale el link por WhatsApp. Si no la quiere instalar, seguí con la entrega igual.
          </p>
        ) : status?.lastLoginAt ? (
          <p className="text-sm text-slate-600">Último ingreso: {formatDateTime(status.lastLoginAt)}.</p>
        ) : null}

        {!hasDni ? <p className="text-sm text-amber-700">Falta el DNI del cliente: lo necesita para ingresar a la app.</p> : null}

        {issued ? (
          <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center">
            <img src={issued.qr} alt="QR para instalar Mi JD" className="h-40 w-40 self-center rounded-lg border border-slate-200" />
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Código</p>
                <p className="font-mono text-3xl font-bold tracking-[0.3em] text-slate-950">{issued.code}</p>
                <p className="text-xs text-slate-500">Vence el {formatDate(issued.expiresAt)}. DNI: {dni}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {phone ? (
                  <a href={buildWhatsAppUrl(phone, message)} target="_blank" rel="noreferrer">
                    <Button><MessageCircle className="mr-2 h-4 w-4" />Mandar por WhatsApp</Button>
                  </a>
                ) : null}
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(message).then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" />{copied ? "Copiado" : "Copiar mensaje"}
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <Button variant={issued ? "ghost" : "default"} disabled={busy || !hasDni} onClick={() => void issue()}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          {issued || status?.codePending || status?.activatedAt ? "Generar código nuevo" : "Generar código de acceso"}
        </Button>
        {status?.activatedAt && !issued ? (
          <p className="text-xs text-slate-500">Si el cliente se olvidó la contraseña, generá un código nuevo y mandáselo.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}

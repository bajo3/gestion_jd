import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Columns3,
  ListChecks,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_SALE_STEPS, daysBetween, saleProgress, slugStepKey } from "@/lib/saleProcess";
import { vehicleTitle } from "@/lib/vehicleLabels";
import { cn, formatDate } from "@/lib/utils";
import { listClients } from "@/services/clientsService";
import { getSaleTemplate, listSaleProcesses, saveSaleTemplate } from "@/services/saleProcessService";
import { listVehicles } from "@/services/vehiclesService";
import type { Client } from "@/types/clients";
import type { SaleProcess, SaleStepTemplate } from "@/types/saleProcess";
import type { Vehicle } from "@/types/vehicles";

const TABS = [
  { id: "tablero", label: "Tablero", icon: Columns3 },
  { id: "cerradas", label: "Cerradas", icon: CheckCircle2 },
  { id: "canceladas", label: "Canceladas", icon: XCircle },
  { id: "pasos", label: "Pasos de la venta", icon: Settings2 },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

type Row = { process: SaleProcess; vehicle?: Vehicle; client?: Client };

function buyerOf(row: Row) {
  return row.client?.nombre || row.vehicle?.buyerName || "Comprador sin cargar";
}

/** Una venta que no avanza hace más de esta cantidad de días se marca en rojo. */
const STALE_DAYS = 7;

function SaleCard({ row }: { row: Row }) {
  const progress = saleProgress(row.process);
  const idleDays = daysBetween(row.process.updatedAt);
  const stale = row.process.status === "en_curso" && idleDays >= STALE_DAYS;
  return (
    <Link
      to={`/autos/${row.process.vehicleId}`}
      className={cn(
        "block rounded-2xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
        stale ? "border-red-200" : "border-slate-200",
      )}
    >
      <p className="text-sm font-semibold text-slate-950">{row.vehicle ? vehicleTitle(row.vehicle) : "Auto"}</p>
      <p className="text-xs text-slate-500">
        {[row.vehicle?.licensePlate, row.vehicle?.year].filter(Boolean).join(" · ") || "Sin patente"}
      </p>
      <p className="mt-2 text-sm text-slate-700">{buyerOf(row)}</p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn("h-full rounded-full", row.process.status === "completada" ? "bg-emerald-500" : "bg-blue-600")}
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
        <span>
          {progress.done}/{progress.total} pasos
        </span>
        <span className={stale ? "font-semibold text-red-600" : undefined}>
          {row.process.status === "en_curso"
            ? stale
              ? `Sin movimiento hace ${idleDays} días`
              : `${daysBetween(row.process.startedAt)} días`
            : row.process.completedAt
              ? formatDate(row.process.completedAt)
              : ""}
        </span>
      </div>
    </Link>
  );
}

function Board({ rows, template }: { rows: Row[]; template: SaleStepTemplate[] }) {
  // Columnas = pasos de la plantilla; cada venta va en la columna de su próximo paso pendiente.
  const columns = useMemo(() => {
    const byKey = new Map<string, Row[]>();
    const ready: Row[] = [];
    const other: Row[] = [];
    for (const row of rows) {
      const next = saleProgress(row.process).nextStep;
      if (!next) ready.push(row);
      else if (template.some((step) => step.key === next.key)) byKey.set(next.key, [...(byKey.get(next.key) ?? []), row]);
      else other.push(row);
    }
    const cols = template.map((step) => ({ key: step.key, label: step.label, rows: byKey.get(step.key) ?? [] }));
    if (other.length) cols.push({ key: "_otros", label: "Otros pasos", rows: other });
    cols.push({ key: "_listas", label: "Listas para cerrar", rows: ready });
    return cols;
  }, [rows, template]);

  if (!rows.length) {
    return (
      <Card>
        <CardContent className="text-sm text-slate-500">
          No hay ventas en curso. Se abren solas cuando reservás o vendés un auto, o desde la ficha del auto con
          "Iniciar venta guiada".
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="-mx-2 flex gap-3 overflow-x-auto px-2 pb-4">
      {columns.map((column) => (
        <div key={column.key} className="w-64 shrink-0 space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-500">{column.label}</p>
            <Badge className="border-slate-200 bg-white text-slate-600">{column.rows.length}</Badge>
          </div>
          <div className="min-h-24 space-y-3 rounded-2xl bg-slate-100/70 p-2">
            {column.rows.map((row) => (
              <SaleCard key={row.process.id} row={row} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ListView({ rows, empty }: { rows: Row[]; empty: string }) {
  if (!rows.length) {
    return (
      <Card>
        <CardContent className="text-sm text-slate-500">{empty}</CardContent>
      </Card>
    );
  }
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => (
        <SaleCard key={row.process.id} row={row} />
      ))}
    </div>
  );
}

function TemplateEditor() {
  const [steps, setSteps] = useState<SaleStepTemplate[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getSaleTemplate().then(setSteps);
  }, []);

  if (!steps) return <Loader2 className="h-5 w-5 animate-spin text-slate-400" />;

  const update = (index: number, change: Partial<SaleStepTemplate>) =>
    setSteps(steps.map((step, stepIndex) => (stepIndex === index ? { ...step, ...change } : step)));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    [next[index], next[target]] = [next[target], next[index]];
    setSteps(next);
  };

  const save = async () => {
    setSaving(true);
    const result = await saveSaleTemplate(steps);
    setSaving(false);
    setSteps(result.template);
    setMessage(
      result.persisted
        ? "Pasos guardados. Se usan en las ventas que empiecen desde ahora."
        : "Guardado solo en este equipo: falta la tabla en la base (migración 20261211_venta_guiada).",
    );
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Estos son los pasos que se copian a cada venta nueva. Las ventas que ya empezaron mantienen sus pasos.
      </p>
      {steps.map((step, index) => (
        <Card key={step.key}>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-2">
              <span className="mt-3 w-6 text-sm font-bold text-slate-400">{index + 1}.</span>
              <div className="flex-1 space-y-2">
                <Input value={step.label} onChange={(event) => update(index, { label: event.target.value })} placeholder="Nombre del paso" />
                <Input
                  value={step.description}
                  onChange={(event) => update(index, { description: event.target.value })}
                  placeholder="Para qué es (se muestra abajo del nombre)"
                />
                <Textarea
                  rows={3}
                  value={step.checklist.join("\n")}
                  onChange={(event) => update(index, { checklist: event.target.value.split("\n") })}
                  placeholder={"Tareas del paso, una por línea"}
                />
                <label className="flex items-center gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300"
                    checked={step.required}
                    onChange={(event) => update(index, { required: event.target.checked })}
                  />
                  Obligatorio para cerrar la venta
                </label>
              </div>
              <div className="flex flex-col gap-1">
                <Button variant="ghost" className="px-2!" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Subir">
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="px-2!"
                  onClick={() => move(index, 1)}
                  disabled={index === steps.length - 1}
                  aria-label="Bajar"
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  className="px-2! text-red-600"
                  onClick={() => setSteps(steps.filter((_, stepIndex) => stepIndex !== index))}
                  aria-label="Borrar paso"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          onClick={() =>
            setSteps([
              ...steps,
              { key: slugStepKey("paso nuevo", steps.map((step) => step.key)), label: "", description: "", required: true, checklist: [] },
            ])
          }
        >
          <Plus className="mr-2 h-4 w-4" />
          Agregar paso
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            if (window.confirm("¿Volver a los pasos por defecto? Se pierden los cambios sin guardar.")) setSteps(DEFAULT_SALE_STEPS);
          }}
        >
          <RotateCcw className="mr-2 h-4 w-4" />
          Pasos por defecto
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Guardar pasos
        </Button>
        {message ? <span className="text-sm text-slate-600">{message}</span> : null}
      </div>
    </div>
  );
}

export function VentasEnCursoPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = isTab(raw) ? raw : "tablero";
  const [rows, setRows] = useState<Row[] | null>(null);
  const [template, setTemplate] = useState<SaleStepTemplate[]>(DEFAULT_SALE_STEPS);

  const refresh = useCallback(() => {
    Promise.all([listSaleProcesses(), listVehicles(), listClients(), getSaleTemplate()]).then(
      ([processes, vehicles, clients, nextTemplate]) => {
        const vehiclesById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
        const clientsById = new Map(clients.map((client) => [client.id, client]));
        setTemplate(nextTemplate);
        setRows(
          processes.map((process) => ({
            process,
            vehicle: vehiclesById.get(process.vehicleId),
            client: process.clientId ? clientsById.get(process.clientId) : undefined,
          })),
        );
      },
    );
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const byStatus = (status: SaleProcess["status"]) => (rows ?? []).filter((row) => row.process.status === status);
  const open = byStatus("en_curso");
  const stale = open.filter((row) => daysBetween(row.process.updatedAt) >= STALE_DAYS).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Ventas"
        title="Ventas en curso"
        description="Cada auto reservado o vendido sigue los pasos de la venta hasta la entrega. Tocá una venta para seguir con el próximo paso."
        actions={
          <div className="flex gap-2">
            <Badge className="border-blue-200 bg-blue-50 text-blue-700">
              <ListChecks className="mr-1 h-3.5 w-3.5" />
              {open.length} en curso
            </Badge>
            {stale ? <Badge className="border-red-200 bg-red-50 text-red-700">{stale} sin movimiento</Badge> : null}
          </div>
        }
      />
      <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 px-1">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setParams(id === "tablero" ? {} : { tab: id })}
            className={cn(
              "flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition",
              tab === id ? "border-[#ff0a8a] text-slate-950" : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {rows === null && tab !== "pasos" ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : null}
      {rows !== null && tab === "tablero" ? <Board rows={open} template={template} /> : null}
      {rows !== null && tab === "cerradas" ? <ListView rows={byStatus("completada")} empty="Todavía no hay ventas cerradas con la venta guiada." /> : null}
      {rows !== null && tab === "canceladas" ? <ListView rows={byStatus("cancelada")} empty="No hay ventas canceladas." /> : null}
      {tab === "pasos" ? <TemplateEditor /> : null}
    </div>
  );
}

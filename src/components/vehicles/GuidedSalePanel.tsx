import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDashed,
  Flag,
  Lightbulb,
  Loader2,
  PlayCircle,
  RotateCcw,
  SkipForward,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  daysBetween,
  isStepResolved,
  saleProgress,
  saleStepHints,
  setStepDone,
  setStepSkipped,
  toggleChecklistItem,
} from "@/lib/saleProcess";
import { cn, formatDate } from "@/lib/utils";
import { getSaleProcessForVehicle, saveSaleProcess, startSaleProcess } from "@/services/saleProcessService";
import type { SaleProcess, SaleStepState } from "@/types/saleProcess";
import type { Vehicle } from "@/types/vehicles";

type GuidedSalePanelProps = {
  vehicle: Vehicle;
  /** Avisa si hay proceso, para que la ficha esconda el checklist viejo. */
  onProcessChange?: (process: SaleProcess | null) => void;
};

function StepIcon({ step, active }: { step: SaleStepState; active: boolean }) {
  if (step.done) return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  if (step.skipped) return <SkipForward className="h-5 w-5 text-slate-400" />;
  if (active) return <CircleDashed className="h-5 w-5 text-blue-600" />;
  return <Circle className="h-5 w-5 text-slate-300" />;
}

export function GuidedSalePanel({ vehicle, onProcessChange }: GuidedSalePanelProps) {
  const [process, setProcess] = useState<SaleProcess | null | undefined>(undefined);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let alive = true;
    getSaleProcessForVehicle(vehicle.id).then((found) => {
      if (!alive) return;
      setProcess(found);
      onProcessChange?.(found);
    });
    return () => {
      alive = false;
    };
    // onProcessChange cambia en cada render del padre; solo importa el auto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle.id]);

  const progress = useMemo(() => (process ? saleProgress(process) : null), [process]);
  const hints = useMemo(() => saleStepHints(vehicle), [vehicle]);
  const activeKey = progress?.nextStep?.key ?? null;
  const expandedKey = openKey ?? activeKey;

  const persist = useCallback(
    async (next: SaleProcess) => {
      setProcess(next);
      setSaving(true);
      const result = await saveSaleProcess(next);
      setSaving(false);
      setOffline(!result.persisted);
      setProcess(result.process);
      onProcessChange?.(result.process);
    },
    [onProcessChange],
  );

  const updateStep = (key: string, change: (step: SaleStepState) => SaleStepState) => {
    if (!process) return;
    void persist({ ...process, steps: process.steps.map((step) => (step.key === key ? change(step) : step)) });
  };

  const start = async () => {
    setSaving(true);
    const created = await startSaleProcess({ vehicleId: vehicle.id });
    setSaving(false);
    setProcess(created);
    onProcessChange?.(created);
  };

  if (process === undefined) {
    return <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white/70" />;
  }

  if (!process || process.status === "cancelada") {
    const canStart = vehicle.status !== "egresado" && vehicle.status !== "archivado";
    return (
      <Card>
        <CardContent className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">Venta guiada</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-950">
              {process?.status === "cancelada" ? "La última venta se canceló" : "Sin venta en curso"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Se abre sola al reservar o vender el auto. También la podés arrancar a mano cuando el cliente señe.
            </p>
          </div>
          {canStart ? (
            <Button onClick={start} disabled={saving} className="shrink-0">
              {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlayCircle className="mr-2 h-4 w-4" />}
              Iniciar venta guiada
            </Button>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  const completed = process.status === "completada";

  return (
    <Card className={cn(completed ? "border-emerald-200" : "border-blue-200")}>
      <CardContent className="space-y-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-700">Venta guiada</p>
            <h3 className="mt-1 text-lg font-semibold text-slate-950">
              {completed
                ? "Venta cerrada"
                : progress?.nextStep
                  ? `Próximo paso: ${progress.nextStep.label}`
                  : "Todo listo para cerrar"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Empezó el {formatDate(process.startedAt)} · {daysBetween(process.startedAt)} días
              {completed && process.completedAt ? ` · cerrada el ${formatDate(process.completedAt)}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {saving ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : null}
            {offline ? (
              <Badge className="border-amber-200 bg-amber-50 text-amber-700">Guardado solo en este equipo</Badge>
            ) : null}
            <Badge
              className={cn(
                "w-fit",
                completed ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-blue-200 bg-blue-50 text-blue-700",
              )}
            >
              {progress?.done}/{progress?.total} pasos
            </Badge>
          </div>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className={cn("h-full rounded-full transition-all", completed ? "bg-emerald-500" : "bg-blue-600")}
            style={{ width: `${progress?.percent ?? 0}%` }}
          />
        </div>

        <ol className="space-y-2">
          {process.steps.map((step, index) => {
            const open = expandedKey === step.key;
            const active = step.key === activeKey && !completed;
            const stepHints = hints[step.key] ?? [];
            return (
              <li
                key={step.key}
                className={cn(
                  "rounded-2xl border transition",
                  active ? "border-blue-300 bg-blue-50/40" : "border-slate-200 bg-white",
                  isStepResolved(step) && !open && "bg-slate-50",
                )}
              >
                <button
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => setOpenKey(open ? "" : step.key)}
                >
                  <StepIcon step={step} active={active} />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-sm font-semibold!",
                        isStepResolved(step) ? "text-slate-500" : "text-slate-950",
                        step.skipped && "line-through",
                      )}
                    >
                      {index + 1}. {step.label}
                      {!step.required ? <span className="ml-2 text-xs! font-normal! text-slate-400">opcional</span> : null}
                    </span>
                    {step.done && step.doneAt ? (
                      <span className="block text-xs! text-slate-400">Hecho el {formatDate(step.doneAt)}</span>
                    ) : step.checklist.length ? (
                      <span className="block text-xs! text-slate-400">
                        {step.checklist.filter((item) => item.done).length}/{step.checklist.length} tareas
                      </span>
                    ) : null}
                  </span>
                  {stepHints.length && !isStepResolved(step) ? (
                    <Lightbulb className="h-4 w-4 shrink-0 text-amber-500" />
                  ) : null}
                  <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition", open && "rotate-180")} />
                </button>

                {open ? (
                  <div className="space-y-4 border-t border-slate-100 px-4 py-4">
                    {step.description ? <p className="text-sm text-slate-600">{step.description}</p> : null}

                    {stepHints.length && !isStepResolved(step) ? (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        <p className="font-semibold">Ya hay cosas cargadas:</p>
                        <ul className="mt-1 list-disc pl-4">
                          {stepHints.map((hint) => (
                            <li key={hint}>{hint}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {step.checklist.length ? (
                      <div className="space-y-1">
                        {step.checklist.map((item, itemIndex) => (
                          <label
                            key={item.label}
                            className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"
                          >
                            <input
                              type="checkbox"
                              className="h-4 w-4 rounded border-slate-300"
                              checked={item.done}
                              disabled={completed}
                              onChange={() => updateStep(step.key, (current) => toggleChecklistItem(current, itemIndex))}
                            />
                            <span className={item.done ? "text-slate-400 line-through" : "text-slate-800"}>{item.label}</span>
                          </label>
                        ))}
                      </div>
                    ) : null}

                    <Textarea
                      placeholder="Nota del paso (montos, a quién se le dejó, qué falta...)"
                      defaultValue={step.note ?? ""}
                      disabled={completed}
                      rows={2}
                      onBlur={(event) => {
                        const note = event.target.value.trim();
                        if (note !== (step.note ?? "")) updateStep(step.key, (current) => ({ ...current, note }));
                      }}
                    />

                    <div className="flex flex-wrap gap-2">
                      {step.link ? (
                        <Link to={`${step.link}?vehicleId=${encodeURIComponent(vehicle.id)}`}>
                          <Button variant="outline">
                            Abrir pantalla
                            <ArrowRight className="ml-2 h-4 w-4" />
                          </Button>
                        </Link>
                      ) : null}
                      {!completed && !step.done ? (
                        <Button onClick={() => updateStep(step.key, (current) => setStepDone(current, true))}>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Marcar hecho
                        </Button>
                      ) : null}
                      {!completed && step.done ? (
                        <Button variant="outline" onClick={() => updateStep(step.key, (current) => setStepDone(current, false))}>
                          <RotateCcw className="mr-2 h-4 w-4" />
                          Desmarcar
                        </Button>
                      ) : null}
                      {!completed && !step.done ? (
                        <Button
                          variant="ghost"
                          onClick={() => updateStep(step.key, (current) => setStepSkipped(current, !current.skipped))}
                        >
                          <SkipForward className="mr-2 h-4 w-4" />
                          {step.skipped ? "No saltear" : "No aplica"}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ol>

        {!completed ? (
          <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 md:flex-row md:items-center md:justify-between">
            <p className="text-sm text-slate-500">
              {progress?.canComplete
                ? "Están todos los pasos obligatorios. Ya podés cerrar la venta."
                : `Faltan ${progress?.requiredPending.length} pasos obligatorios para cerrar la venta.`}
            </p>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button
                variant="ghost"
                className="text-red-600"
                onClick={() => {
                  if (!window.confirm("¿Cancelar esta venta? (por ejemplo, se cayó la reserva)")) return;
                  void persist({ ...process, status: "cancelada", completedAt: new Date().toISOString() });
                }}
              >
                <Ban className="mr-2 h-4 w-4" />
                Cancelar venta
              </Button>
              <Button
                disabled={!progress?.canComplete}
                onClick={() => void persist({ ...process, status: "completada", completedAt: new Date().toISOString() })}
              >
                <Flag className="mr-2 h-4 w-4" />
                Cerrar venta
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end border-t border-slate-100 pt-4">
            <Button variant="outline" onClick={() => void persist({ ...process, status: "en_curso", completedAt: null })}>
              <RotateCcw className="mr-2 h-4 w-4" />
              Reabrir
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

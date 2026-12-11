import { useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlarmClock,
  CalendarClock,
  CheckCircle2,
  Circle,
  Columns3,
  ExternalLink,
  KanbanSquare,
  ListTodo,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  addDays,
  daysInStage,
  isOpenStage,
  localToday,
  LOST_REASONS,
  mergePipeline,
  nextTaskFor,
  OPEN_STAGES,
  STAGE_LABELS,
  STAGE_TONES,
  TASK_KIND_LABELS,
  taskBucket,
  type TaskBucket,
} from "@/lib/pipeline";
import { vehicleTitle } from "@/lib/vehicleLabels";
import { toVehicleInput } from "@/lib/vehicleInput";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import {
  completeCrmTask,
  deleteCrmTask,
  listCrmTasks,
  listOpportunities,
  moveOpportunity,
  newOpportunity,
  newTask,
  saveCrmTask,
  saveOpportunity,
} from "@/services/crmService";
import { listAssistantLeads } from "@/services/leadsService";
import { ensureSaleProcess } from "@/services/saleProcessService";
import { listVehicles, updateVehicle } from "@/services/vehiclesService";
import { OPPORTUNITY_STAGES, TASK_KINDS, type CrmTask, type Opportunity, type OpportunityStage, type TaskKind } from "@/types/crm";
import type { Vehicle } from "@/types/vehicles";

const TABS = [
  { id: "tablero", label: "Tablero", icon: Columns3 },
  { id: "tareas", label: "Tareas", icon: ListTodo },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Vendidos y perdidos se muestran en el tablero solo si se cerraron hace poco. */
const CLOSED_VISIBLE_DAYS = 30;
/** Una oportunidad abierta que no cambia de etapa en estos días se marca como frenada. */
const STALE_DAYS = 10;

const SOURCE_LABELS: Record<string, string> = {
  mercadolibre: "MercadoLibre",
  meli: "MercadoLibre",
  manual: "Carga manual",
  local: "Vino a la agencia",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  mi_jd: "Mi JD",
  referido: "Referido",
  web: "Web",
};
const SOURCE_OPTIONS = ["local", "whatsapp", "instagram", "facebook", "mercadolibre", "mi_jd", "referido", "web", "manual"];

function sourceLabel(source: string) {
  return SOURCE_LABELS[source] ?? (source || "Sin origen");
}

const BUCKET_LABELS: Record<Exclude<TaskBucket, "hecha">, string> = {
  vencida: "Vencidas",
  hoy: "Para hoy",
  proxima: "Próximas",
  sin_fecha: "Sin fecha",
};

function dueLabel(task: CrmTask) {
  const bucket = taskBucket(task);
  if (bucket === "hoy") return "Hoy";
  if (bucket === "vencida") return `Venció ${formatDate(task.dueDate)}`;
  if (task.dueDate === addDays(localToday(), 1)) return "Mañana";
  return task.dueDate ? formatDate(task.dueDate) : "Sin fecha";
}

type Data = {
  opportunities: Opportunity[];
  tasks: CrmTask[];
  vehicles: Vehicle[];
  remote: boolean;
  /** Momento de la carga: referencia para "cerradas hace poco" y el cierre de 90 días. */
  loadedAt: number;
};

async function loadData(): Promise<Data> {
  const [opps, tasks, leads, vehicles] = await Promise.all([
    listOpportunities(),
    listCrmTasks(),
    listAssistantLeads(),
    listVehicles(),
  ]);
  return {
    opportunities: mergePipeline(opps.items, leads),
    tasks: tasks.items,
    vehicles,
    remote: opps.remote && tasks.remote,
    loadedAt: Date.now(),
  };
}

export function OportunidadesPage() {
  const [params, setParams] = useSearchParams();
  const tab: TabId = params.get("tab") === "tareas" ? "tareas" : "tablero";
  const [data, setData] = useState<Data | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Opportunity | null>(null);
  const [lostFor, setLostFor] = useState<Opportunity | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<OpportunityStage | null>(null);

  const refresh = useCallback(() => {
    void loadData().then(setData);
  }, []);

  useEffect(() => {
    let alive = true;
    void loadData().then((next) => {
      if (alive) setData(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const vehiclesById = useMemo(() => new Map((data?.vehicles ?? []).map((vehicle) => [vehicle.id, vehicle])), [data]);

  const visible = useMemo(() => {
    if (!data) return [];
    const text = query.trim().toLowerCase();
    const now = data.loadedAt;
    return data.opportunities.filter((item) => {
      if (!isOpenStage(item.stage)) {
        const closed = new Date(item.closedAt || item.stageChangedAt).getTime();
        if (Number.isNaN(closed) || now - closed > CLOSED_VISIBLE_DAYS * 86_400_000) return false;
      }
      if (!text) return true;
      const vehicle = item.vehicleId ? vehiclesById.get(item.vehicleId) : undefined;
      return [item.name, item.phone, item.interest, vehicle ? vehicleTitle(vehicle) : "", vehicle?.licensePlate ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(text);
    });
  }, [data, query, vehiclesById]);

  const metrics = useMemo(() => {
    const opps = data?.opportunities ?? [];
    const open = opps.filter((item) => isOpenStage(item.stage));
    const tasks = data?.tasks ?? [];
    const overdue = tasks.filter((task) => taskBucket(task) === "vencida").length;
    const today = tasks.filter((task) => taskBucket(task) === "hoy").length;
    const withoutNext = open.filter((item) => item.virtual || !nextTaskFor(item.id, tasks)).length;
    const since = (data?.loadedAt ?? 0) - 90 * 86_400_000;
    const closed90 = opps.filter((item) => !isOpenStage(item.stage) && new Date(item.closedAt || item.stageChangedAt).getTime() >= since);
    const won90 = closed90.filter((item) => item.stage === "ganado").length;
    return {
      open: open.length,
      overdue,
      today,
      withoutNext,
      winRate: closed90.length ? Math.round((won90 / closed90.length) * 100) : null,
      won90,
    };
  }, [data]);

  const selected = useMemo(() => {
    if (draft) return draft;
    return data?.opportunities.find((item) => item.id === selectedId) ?? null;
  }, [data, draft, selectedId]);

  /** Reemplaza la oportunidad en pantalla (una virtual pasa a tener id propio al guardarse). */
  const replaceOpportunity = (previousId: string, next: Opportunity) => {
    setData((current) =>
      current
        ? {
            ...current,
            opportunities: [next, ...current.opportunities.filter((item) => item.id !== previousId && item.id !== next.id)],
          }
        : current,
    );
    if (selectedId === previousId) setSelectedId(next.id);
  };

  const move = async (item: Opportunity, stage: OpportunityStage, extra: Partial<Opportunity> = {}) => {
    if (stage === item.stage && !Object.keys(extra).length) return item;
    const optimistic = { ...item, ...extra, stage };
    replaceOpportunity(item.id, optimistic);
    const result = await moveOpportunity(item, stage, extra);
    replaceOpportunity(optimistic.id, result.item);
    return result.item;
  };

  const onDrop = async (event: DragEvent, stage: OpportunityStage) => {
    event.preventDefault();
    setOverStage(null);
    const id = event.dataTransfer.getData("text/plain") || dragId;
    setDragId(null);
    const item = data?.opportunities.find((opp) => opp.id === id);
    if (!item || item.stage === stage) return;
    if (stage === "perdido") {
      setLostFor(item);
      return;
    }
    const saved = await move(item, stage);
    // En reserva hace falta el auto: se abre la ficha para elegirlo.
    if (stage === "reserva" && !saved.vehicleId) setSelectedId(saved.id);
  };

  const columns: OpportunityStage[] = [...OPEN_STAGES, "ganado", "perdido"];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CRM"
        title="Oportunidades"
        description="Cada cliente interesado, desde el primer mensaje hasta la venta. Arrastrá la tarjeta a la etapa en la que está y dejale siempre una próxima acción con fecha."
        actions={
          <Button
            onClick={() => {
              setSelectedId(null);
              setDraft(newOpportunity({}));
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            Nueva oportunidad
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric icon={KanbanSquare} label="Abiertas" value={metrics.open} />
        <Metric icon={AlarmClock} label="Tareas vencidas" value={metrics.overdue} tone={metrics.overdue ? "red" : undefined} onClick={() => setParams({ tab: "tareas" })} />
        <Metric icon={CalendarClock} label="Tareas para hoy" value={metrics.today} onClick={() => setParams({ tab: "tareas" })} />
        <Metric icon={Circle} label="Sin próxima acción" value={metrics.withoutNext} tone={metrics.withoutNext ? "amber" : undefined} />
        <Metric
          icon={Trophy}
          label="Cierre (90 días)"
          value={metrics.winRate === null ? "—" : `${metrics.winRate}%`}
          hint={`${metrics.won90} vendidas`}
        />
      </div>

      <div className="flex flex-col gap-3 border-b border-slate-200 md:flex-row md:items-end md:justify-between">
        <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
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
        {tab === "tablero" ? (
          <div className="relative mb-2 md:w-72">
            <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
            <Input className="pl-9" placeholder="Buscar nombre, teléfono o auto" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
        ) : null}
      </div>

      {data && !data.remote ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Las oportunidades y tareas se están guardando solo en este navegador: falta aplicar la migración 20261211b en la base.
        </p>
      ) : null}

      {!data ? <Loader2 className="h-5 w-5 animate-spin text-slate-400" /> : null}

      {data && tab === "tablero" ? (
        <div className="-mx-2 flex gap-3 overflow-x-auto px-2 pb-4">
          {columns.map((stage) => {
            const items = visible
              .filter((item) => item.stage === stage)
              .sort((a, b) => b.stageChangedAt.localeCompare(a.stageChangedAt));
            return (
              <div
                key={stage}
                className="w-64 shrink-0 space-y-3"
                onDragOver={(event) => {
                  event.preventDefault();
                  setOverStage(stage);
                }}
                onDragLeave={() => setOverStage((current) => (current === stage ? null : current))}
                onDrop={(event) => void onDrop(event, stage)}
              >
                <div className="flex items-center justify-between px-1">
                  <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-bold", STAGE_TONES[stage])}>{STAGE_LABELS[stage]}</span>
                  <Badge className="border-slate-200 bg-white text-slate-600">{items.length}</Badge>
                </div>
                <div
                  className={cn(
                    "min-h-32 space-y-2 rounded-2xl p-2 transition",
                    overStage === stage ? "bg-blue-100/70 ring-2 ring-blue-300" : "bg-slate-100/70",
                  )}
                >
                  {items.map((item) => (
                    <OpportunityCard
                      key={item.id}
                      item={item}
                      vehicle={item.vehicleId ? vehiclesById.get(item.vehicleId) : undefined}
                      nextTask={nextTaskFor(item.id, data.tasks)}
                      onOpen={() => {
                        setDraft(null);
                        setSelectedId(item.id);
                      }}
                      onDragStart={(event) => {
                        event.dataTransfer.setData("text/plain", item.id);
                        setDragId(item.id);
                      }}
                    />
                  ))}
                  {!items.length ? <p className="px-2 py-6 text-center text-xs text-slate-400">Arrastrá acá</p> : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {data && tab === "tareas" ? (
        <TasksView
          tasks={data.tasks}
          opportunities={data.opportunities}
          onOpenOpportunity={(id) => {
            setDraft(null);
            setSelectedId(id);
          }}
          onChange={(task) =>
            setData((current) => (current ? { ...current, tasks: [task, ...current.tasks.filter((item) => item.id !== task.id)] } : current))
          }
        />
      ) : null}

      {selected && data ? (
        <OpportunityDrawer
          key={selected.id}
          item={selected}
          isNew={Boolean(draft) && selected.id === draft?.id}
          vehicles={data.vehicles}
          tasks={data.tasks.filter((task) => task.opportunityId === selected.id)}
          onClose={() => {
            setSelectedId(null);
            setDraft(null);
          }}
          onSaved={(previousId, next) => {
            setDraft(null);
            replaceOpportunity(previousId, next);
            setSelectedId(next.id);
          }}
          onMove={async (stage) => {
            if (stage === "perdido") {
              setLostFor(selected);
              return;
            }
            const saved = await move(selected, stage);
            setSelectedId(saved.id);
          }}
          onTasksChange={(tasks) =>
            setData((current) =>
              current
                ? { ...current, tasks: [...tasks, ...current.tasks.filter((task) => !tasks.some((item) => item.id === task.id))] }
                : current,
            )
          }
          onTaskDeleted={(id) =>
            setData((current) => (current ? { ...current, tasks: current.tasks.filter((task) => task.id !== id) } : current))
          }
          onVehiclesChange={refresh}
        />
      ) : null}

      {lostFor ? (
        <LostDialog
          item={lostFor}
          onCancel={() => setLostFor(null)}
          onConfirm={async (reason) => {
            const target = lostFor;
            setLostFor(null);
            await move(target, "perdido", { lostReason: reason });
          }}
        />
      ) : null}
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  onClick,
}: {
  icon: typeof Trophy;
  label: string;
  value: number | string;
  hint?: string;
  tone?: "red" | "amber";
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition disabled:cursor-default",
        onClick && "hover:-translate-y-0.5 hover:shadow-md",
        tone === "red" ? "border-red-200" : tone === "amber" ? "border-amber-200" : "border-slate-200",
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-xl",
          tone === "red" ? "bg-red-50 text-red-600" : tone === "amber" ? "bg-amber-50 text-amber-600" : "bg-[#fff0f8] text-[#ff0a8a]",
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span>
        <span className="block text-2xl font-bold! text-slate-950">{value}</span>
        <span className="block text-xs! text-slate-500">
          {label}
          {hint ? ` · ${hint}` : ""}
        </span>
      </span>
    </button>
  );
}

function OpportunityCard({
  item,
  vehicle,
  nextTask,
  onOpen,
  onDragStart,
}: {
  item: Opportunity;
  vehicle?: Vehicle;
  nextTask: CrmTask | null;
  onOpen: () => void;
  onDragStart: (event: DragEvent) => void;
}) {
  const open = isOpenStage(item.stage);
  const days = daysInStage(item);
  const bucket = nextTask ? taskBucket(nextTask) : null;
  return (
    <div
      draggable
      onDragStart={onDragStart}
      onClick={onOpen}
      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:shadow-md active:cursor-grabbing"
    >
      <p className="truncate text-sm font-semibold text-slate-950">{item.name || item.phone || "Sin nombre"}</p>
      <p className="truncate text-xs text-slate-500">{vehicle ? `${vehicleTitle(vehicle)} ${vehicle.licensePlate}` : item.interest || "Sin auto definido"}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{sourceLabel(item.source)}</span>
        {item.value ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">{formatCurrency(item.value)}</span> : null}
        {open && days >= STALE_DAYS ? (
          <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-600">{days} días quieta</span>
        ) : null}
      </div>
      {open ? (
        nextTask ? (
          <p
            className={cn(
              "mt-2 flex items-center gap-1.5 text-xs",
              bucket === "vencida" ? "font-semibold text-red-600" : bucket === "hoy" ? "font-semibold text-blue-700" : "text-slate-500",
            )}
          >
            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {dueLabel(nextTask)}: {nextTask.title}
            </span>
          </p>
        ) : (
          <p className="mt-2 text-xs font-medium text-amber-600">Sin próxima acción</p>
        )
      ) : item.stage === "perdido" && item.lostReason ? (
        <p className="mt-2 text-xs text-slate-500">{item.lostReason}</p>
      ) : null}
    </div>
  );
}

function QuickDates({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const today = localToday();
  const options = [
    { label: "Hoy", value: today },
    { label: "Mañana", value: addDays(today, 1) },
    { label: "En 3 días", value: addDays(today, 3) },
    { label: "En 1 semana", value: addDays(today, 7) },
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-full border px-2.5 py-1 text-xs! font-medium!",
            value === option.value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
          )}
        >
          {option.label}
        </button>
      ))}
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
      />
    </div>
  );
}

function TaskForm({ onAdd, compact }: { onAdd: (input: { title: string; kind: TaskKind; dueDate: string }) => Promise<void>; compact?: boolean }) {
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<TaskKind>("whatsapp");
  const [dueDate, setDueDate] = useState(localToday());
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={cn("space-y-2 rounded-xl border border-dashed border-slate-300 p-3", compact && "bg-slate-50")}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!title.trim()) return;
        setBusy(true);
        await onAdd({ title: title.trim(), kind, dueDate });
        setBusy(false);
        setTitle("");
      }}
    >
      <div className="flex gap-2">
        <Select className="h-10 w-36 shrink-0" value={kind} onChange={(event) => setKind(event.target.value as TaskKind)}>
          {TASK_KINDS.map((option) => (
            <option key={option} value={option}>
              {TASK_KIND_LABELS[option]}
            </option>
          ))}
        </Select>
        <Input className="h-10" placeholder="Próxima acción (ej: mandarle fotos de la Amarok)" value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <QuickDates value={dueDate} onChange={setDueDate} />
        <Button type="submit" disabled={busy || !title.trim()} className="py-2">
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
          Agregar
        </Button>
      </div>
    </form>
  );
}

function TaskRow({
  task,
  onToggle,
  onDelete,
  context,
}: {
  task: CrmTask;
  onToggle: () => void;
  onDelete?: () => void;
  context?: ReactNode;
}) {
  const bucket = taskBucket(task);
  return (
    <div className="flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
      <button type="button" onClick={onToggle} className="mt-0.5" aria-label={task.doneAt ? "Marcar pendiente" : "Marcar hecha"}>
        {task.doneAt ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-slate-300 hover:text-slate-500" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm", task.doneAt ? "text-slate-400 line-through" : "text-slate-900")}>{task.title}</p>
        <p className="text-xs text-slate-500">
          <span className="font-medium">{TASK_KIND_LABELS[task.kind]}</span>
          {" · "}
          <span className={cn(bucket === "vencida" && "font-semibold text-red-600", bucket === "hoy" && "font-semibold text-blue-700")}>
            {task.doneAt ? `Hecha ${formatDate(task.doneAt)}` : dueLabel(task)}
          </span>
          {context ? <> · {context}</> : null}
        </p>
      </div>
      {onDelete ? (
        <button type="button" onClick={onDelete} className="text-slate-300 hover:text-red-500" aria-label="Borrar tarea">
          <Trash2 className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

function OpportunityDrawer({
  item,
  isNew,
  vehicles,
  tasks,
  onClose,
  onSaved,
  onMove,
  onTasksChange,
  onTaskDeleted,
  onVehiclesChange,
}: {
  item: Opportunity;
  /** Todavía no se guardó (botón "Nueva oportunidad"). */
  isNew: boolean;
  vehicles: Vehicle[];
  tasks: CrmTask[];
  onClose: () => void;
  onSaved: (previousId: string, next: Opportunity) => void;
  onMove: (stage: OpportunityStage) => Promise<void>;
  onTasksChange: (tasks: CrmTask[]) => void;
  onTaskDeleted: (id: string) => void;
  onVehiclesChange: () => void;
}) {
  const [form, setForm] = useState(item);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const dirty = JSON.stringify(form) !== JSON.stringify(item);
  const vehicle = vehicles.find((candidate) => candidate.id === form.vehicleId);
  const stockVehicles = vehicles.filter(
    (candidate) => ["ingresado", "en_preparacion", "publicado", "reservado"].includes(candidate.status) || candidate.id === form.vehicleId,
  );
  const openTasks = tasks.filter((task) => !task.doneAt).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999"));
  const doneTasks = tasks.filter((task) => task.doneAt).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || ""));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const set = <K extends keyof Opportunity>(key: K, value: Opportunity[K]) => setForm((current) => ({ ...current, [key]: value }));

  /** Guarda lo que haya cambiado y devuelve la oportunidad con id definitivo. */
  const persist = async () => {
    if (!dirty && !item.virtual) return item;
    setSaving(true);
    const result = await saveOpportunity(form);
    setSaving(false);
    onSaved(item.id, result.item);
    return result.item;
  };

  const reserveVehicle = async () => {
    if (!vehicle) return;
    const saved = await persist();
    if (["ingresado", "en_preparacion", "publicado"].includes(vehicle.status)) {
      // Reservar el auto ya abre la venta guiada (vehiclesService).
      // Se carga el comprador de la oportunidad si el auto no tiene uno.
      await updateVehicle(vehicle.id, {
        ...toVehicleInput(vehicle),
        status: "reservado",
        buyerName: vehicle.buyerName || saved.name,
        buyerPhone: vehicle.buyerPhone || saved.phone,
      });
    } else {
      await ensureSaleProcess({ vehicleId: vehicle.id, clientId: saved.clientId });
    }
    if (saved.stage !== "reserva") await onMove("reserva");
    onVehiclesChange();
    setNotice("Auto reservado. La venta guiada quedó abierta en la ficha del auto.");
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/30" onClick={onClose}>
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-bold", STAGE_TONES[form.stage])}>{STAGE_LABELS[form.stage]}</span>
            <h2 className="mt-2 truncate text-xl font-bold text-slate-950">{form.name || "Nueva oportunidad"}</h2>
            <p className="text-xs text-slate-500">
              {sourceLabel(form.source)}
              {item.createdAt && !isNew ? ` · desde ${formatDate(item.createdAt)}` : ""}
              {isOpenStage(item.stage) && !isNew ? ` · ${daysInStage(item)} días en esta etapa` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {notice ? <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p> : null}

          {!isNew ? (
            <section className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Etapa</p>
              <div className="flex flex-wrap gap-1.5">
                {OPPORTUNITY_STAGES.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => void onMove(stage)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs! font-semibold! transition",
                      item.stage === stage ? STAGE_TONES[stage] : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50",
                    )}
                  >
                    {STAGE_LABELS[stage]}
                  </button>
                ))}
              </div>
              {item.stage === "perdido" && item.lostReason ? <p className="text-sm text-slate-600">Motivo: {item.lostReason}</p> : null}
            </section>
          ) : null}

          <section className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Cliente</p>
            <Input placeholder="Nombre" value={form.name} onChange={(event) => set("name", event.target.value)} />
            <div className="flex gap-2">
              <Input placeholder="Teléfono" value={form.phone} onChange={(event) => set("phone", event.target.value)} />
              {form.phone ? (
                <>
                  <a href={buildWhatsAppUrl(form.phone, `Hola ${form.name.split(" ")[0] || ""}! Te escribo de Jesús Díaz Automotores.`)} target="_blank" rel="noreferrer">
                    <Button variant="outline" className="h-11 px-3!" aria-label="WhatsApp">
                      <MessageCircle className="h-4 w-4 text-emerald-600" />
                    </Button>
                  </a>
                  <a href={`tel:${form.phone}`}>
                    <Button variant="outline" className="h-11 px-3!" aria-label="Llamar">
                      <Phone className="h-4 w-4" />
                    </Button>
                  </a>
                </>
              ) : null}
            </div>
            <Select value={SOURCE_OPTIONS.includes(form.source) ? form.source : ""} onChange={(event) => set("source", event.target.value)}>
              {!SOURCE_OPTIONS.includes(form.source) ? <option value="">{sourceLabel(form.source)}</option> : null}
              {SOURCE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {SOURCE_LABELS[option]}
                </option>
              ))}
            </Select>
            {item.leadKey ? (
              <Link to="/leads" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline">
                Viene de Leads <ExternalLink className="h-3 w-3" />
              </Link>
            ) : null}
          </section>

          <section className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Auto</p>
            <Input placeholder="Qué busca (ej: Hilux 4x4 2018 en adelante)" value={form.interest} onChange={(event) => set("interest", event.target.value)} />
            <Select value={form.vehicleId ?? ""} onChange={(event) => set("vehicleId", event.target.value || null)}>
              <option value="">Sin auto del stock elegido</option>
              {stockVehicles.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {vehicleTitle(candidate)} {candidate.year ?? ""} {candidate.licensePlate} {candidate.status === "reservado" ? "(reservado)" : ""}
                </option>
              ))}
            </Select>
            <Input
              inputMode="numeric"
              placeholder="Valor de la operación"
              value={form.value ? String(form.value) : ""}
              onChange={(event) => {
                const digits = event.target.value.replace(/\D/g, "");
                set("value", digits ? Number(digits) : null);
              }}
            />
            {vehicle ? (
              <div className="flex flex-wrap gap-2">
                <Link to={`/autos/${vehicle.id}`}>
                  <Button variant="outline" className="py-2">
                    Ver ficha del auto
                  </Button>
                </Link>
                {isOpenStage(item.stage) && !isNew && vehicle.status !== "vendido" ? (
                  <Button className="py-2" onClick={() => void reserveVehicle()}>
                    {vehicle.status === "reservado" ? "Abrir venta guiada" : "Reservar y abrir venta guiada"}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Notas</p>
            <Textarea rows={3} placeholder="Lo que charlaron, qué entrega, cómo paga..." value={form.notes} onChange={(event) => set("notes", event.target.value)} />
          </section>

          <section className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Próximas acciones</p>
              {isOpenStage(item.stage) && !openTasks.length ? (
                <p className="text-sm text-amber-700">No tiene próxima acción. Agendá la próxima para que no se enfríe.</p>
              ) : null}
              {openTasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  onToggle={async () => onTasksChange([(await completeCrmTask(task, true)).item])}
                  onDelete={async () => {
                    await deleteCrmTask(task.id);
                    onTaskDeleted(task.id);
                  }}
                />
              ))}
              <TaskForm
                compact
                onAdd={async (input) => {
                  if (!form.name.trim() && !form.phone.trim()) {
                    setNotice("Cargá al menos el nombre o el teléfono antes de agendar.");
                    return;
                  }
                  const saved = await persist();
                  const result = await saveCrmTask(newTask({ ...input, opportunityId: saved.id, clientId: saved.clientId, vehicleId: saved.vehicleId }));
                  onTasksChange([result.item]);
                }}
              />
              {doneTasks.length ? (
                <details className="pt-1">
                  <summary className="cursor-pointer text-xs font-medium text-slate-500">Hechas ({doneTasks.length})</summary>
                  {doneTasks.map((task) => (
                    <TaskRow key={task.id} task={task} onToggle={async () => onTasksChange([(await completeCrmTask(task, false)).item])} />
                  ))}
                </details>
              ) : null}
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <Button variant="ghost" onClick={onClose}>
            Cerrar
          </Button>
          <Button
            disabled={saving || (!dirty && !item.virtual) || (!form.name.trim() && !form.phone.trim())}
            onClick={async () => {
              await persist();
              setNotice("Guardado.");
            }}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Guardar
          </Button>
        </div>
      </div>
    </div>
  );
}

function LostDialog({ item, onCancel, onConfirm }: { item: Opportunity; onCancel: () => void; onConfirm: (reason: string) => void }) {
  const [other, setOther] = useState("");
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/40 p-4" onClick={onCancel}>
      <Card className="w-full max-w-md" onClick={(event) => event.stopPropagation()}>
        <CardContent className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-950">¿Por qué se perdió?</h3>
            <p className="text-sm text-slate-500">{item.name || item.phone}. El motivo sirve para ver después en qué se caen las ventas.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LOST_REASONS.filter((reason) => reason !== "Otro").map((reason) => (
              <Button key={reason} variant="outline" className="py-2" onClick={() => onConfirm(reason)}>
                {reason}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input placeholder="Otro motivo" value={other} onChange={(event) => setOther(event.target.value)} />
            <Button disabled={!other.trim()} onClick={() => onConfirm(other.trim())}>
              Listo
            </Button>
          </div>
          <div className="flex justify-end">
            <Button variant="ghost" onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function TasksView({
  tasks,
  opportunities,
  onOpenOpportunity,
  onChange,
}: {
  tasks: CrmTask[];
  opportunities: Opportunity[];
  onOpenOpportunity: (id: string) => void;
  onChange: (task: CrmTask) => void;
}) {
  const byId = useMemo(() => new Map(opportunities.map((item) => [item.id, item])), [opportunities]);
  const [showDone, setShowDone] = useState(false);
  const groups = (["vencida", "hoy", "proxima", "sin_fecha"] as const).map((bucket) => ({
    bucket,
    items: tasks
      .filter((task) => taskBucket(task) === bucket)
      .sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999")),
  }));
  const done = tasks.filter((task) => task.doneAt).sort((a, b) => (b.doneAt || "").localeCompare(a.doneAt || "")).slice(0, 30);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-4">
        {groups.map(({ bucket, items }) =>
          items.length ? (
            <Card key={bucket} className={bucket === "vencida" ? "border-red-200" : undefined}>
              <CardContent className="space-y-1">
                <p className={cn("text-xs font-bold uppercase tracking-[0.16em]", bucket === "vencida" ? "text-red-600" : "text-slate-400")}>
                  {BUCKET_LABELS[bucket]} ({items.length})
                </p>
                {items.map((task) => {
                  const opportunity = task.opportunityId ? byId.get(task.opportunityId) : undefined;
                  return (
                    <TaskRow
                      key={task.id}
                      task={task}
                      onToggle={async () => onChange((await completeCrmTask(task, true)).item)}
                      context={
                        opportunity ? (
                          <button type="button" className="font-medium text-blue-700 hover:underline" onClick={() => onOpenOpportunity(opportunity.id)}>
                            {opportunity.name || opportunity.phone}
                          </button>
                        ) : undefined
                      }
                    />
                  );
                })}
              </CardContent>
            </Card>
          ) : null,
        )}
        {!groups.some((group) => group.items.length) ? (
          <Card>
            <CardContent className="text-sm text-slate-500">No hay tareas pendientes. Agendá la próxima acción desde cada oportunidad o acá al costado.</CardContent>
          </Card>
        ) : null}
        {done.length ? (
          <div>
            <button type="button" className="text-sm font-medium text-slate-500 hover:text-slate-800" onClick={() => setShowDone((value) => !value)}>
              {showDone ? "Ocultar hechas" : `Ver hechas (${done.length})`}
            </button>
            {showDone ? (
              <Card className="mt-2">
                <CardContent className="space-y-1">
                  {done.map((task) => (
                    <TaskRow key={task.id} task={task} onToggle={async () => onChange((await completeCrmTask(task, false)).item)} />
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Tarea suelta</p>
        <TaskForm onAdd={async (input) => onChange((await saveCrmTask(newTask(input))).item)} />
      </div>
    </div>
  );
}

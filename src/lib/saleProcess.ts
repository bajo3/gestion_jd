import type { SaleProcess, SaleStepState, SaleStepTemplate } from "@/types/saleProcess";
import type { Vehicle } from "@/types/vehicles";

/**
 * Pasos por defecto de una venta en la agencia. Se pueden cambiar desde el CRM; cada venta
 * guarda su propia copia al empezar.
 */
export const DEFAULT_SALE_STEPS: SaleStepTemplate[] = [
  {
    key: "sena",
    label: "Reserva / seña",
    description: "Cobrar la seña, dejar el auto reservado y darle el recibo al cliente.",
    required: true,
    checklist: ["Monto y fecha de la seña", "Recibo de seña entregado", "Auto marcado como reservado"],
    link: "/recibo",
  },
  {
    key: "comprador",
    label: "Datos del comprador",
    description: "Datero completo y fotos del DNI.",
    required: true,
    checklist: ["Datero completo", "DNI frente y dorso", "CUIL y estado civil", "Datos del cónyuge si corresponde"],
    link: "/datero",
  },
  {
    key: "pago",
    label: "Forma de pago",
    description: "Definir contado, crédito o permuta y dejar todo aprobado.",
    required: true,
    checklist: ["Contado / crédito / permuta definido", "Crédito aprobado (si hay)", "Usado tasado y con papeles (si hay permuta)"],
  },
  {
    key: "documentacion",
    label: "Documentación del auto",
    description: "Papeles del auto listos para transferir.",
    required: true,
    checklist: ["Título", "Cédula", "Informe de dominio", "Verificación policial", "Libre deuda de patentes", "Libre deuda de infracciones"],
  },
  {
    key: "boleto",
    label: "Boleto de compra-venta",
    description: "Boleto generado y firmado por las dos partes.",
    required: true,
    checklist: ["Boleto generado", "Boleto firmado"],
    link: "/compra-venta",
  },
  {
    key: "08",
    label: "08 firmado y certificado",
    description: "Formulario 08 firmado, firmas certificadas y turno en el registro.",
    required: true,
    checklist: ["08 firmado", "Firmas certificadas", "Turno en el registro"],
  },
  {
    key: "cobro",
    label: "Cobro total",
    description: "Saldo cobrado y recibo final entregado.",
    required: true,
    checklist: ["Saldo cobrado", "Recibo final entregado"],
    link: "/recibo",
  },
  {
    key: "transferencia",
    label: "Transferencia",
    description: "Trámite presentado e inscripto a nombre del comprador.",
    required: true,
    checklist: ["Presentada en el registro", "Inscripta / cédula nueva"],
  },
  {
    key: "entrega",
    label: "Entrega del auto",
    description: "Auto preparado y entregado al cliente.",
    required: true,
    checklist: ["Auto lavado y con nafta", "Llaves, cédula y manuales entregados", "Foto de entrega con el cliente", "Alta en Mi JD"],
    link: "/operacion-finalizada",
  },
  {
    key: "postventa",
    label: "Postventa",
    description: "Llamados de seguimiento después de la entrega.",
    required: false,
    checklist: ["Llamado a los 7 días", "Llamado a los 30 días"],
  },
];

export function slugStepKey(label: string, taken: string[] = []) {
  const base =
    label
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 40) || "paso";
  let key = base;
  let index = 2;
  while (taken.includes(key)) key = `${base}_${index++}`;
  return key;
}

/** Limpia una plantilla que viene de la base (puede estar a medio cargar). */
export function normalizeTemplate(value: unknown): SaleStepTemplate[] {
  if (!Array.isArray(value)) return DEFAULT_SALE_STEPS;
  const keys: string[] = [];
  const steps = value
    .map((raw) => {
      if (!raw || typeof raw !== "object") return null;
      const item = raw as Record<string, unknown>;
      const label = typeof item.label === "string" ? item.label.trim() : "";
      if (!label) return null;
      const rawKey = typeof item.key === "string" && item.key.trim() ? item.key.trim() : slugStepKey(label);
      const key = keys.includes(rawKey) ? slugStepKey(label, keys) : rawKey;
      keys.push(key);
      const checklist = Array.isArray(item.checklist)
        ? item.checklist.filter((line): line is string => typeof line === "string" && line.trim() !== "").map((line) => line.trim())
        : [];
      const step: SaleStepTemplate = {
        key,
        label,
        description: typeof item.description === "string" ? item.description.trim() : "",
        required: item.required !== false,
        checklist,
      };
      if (typeof item.link === "string" && item.link.startsWith("/")) step.link = item.link;
      return step;
    })
    .filter((step): step is SaleStepTemplate => step !== null);
  return steps.length ? steps : DEFAULT_SALE_STEPS;
}

export function stepsFromTemplate(template: SaleStepTemplate[]): SaleStepState[] {
  return template.map((step) => ({
    key: step.key,
    label: step.label,
    description: step.description,
    required: step.required,
    link: step.link,
    checklist: step.checklist.map((label) => ({ label, done: false })),
    done: false,
    doneAt: null,
    skipped: false,
    note: "",
  }));
}

export function isStepResolved(step: SaleStepState) {
  return step.done || Boolean(step.skipped);
}

export function saleProgress(process: Pick<SaleProcess, "steps">) {
  const total = process.steps.length;
  const done = process.steps.filter(isStepResolved).length;
  const nextStep = process.steps.find((step) => !isStepResolved(step)) ?? null;
  const requiredPending = process.steps.filter((step) => step.required && !isStepResolved(step));
  return {
    total,
    done,
    percent: total ? Math.round((done / total) * 100) : 0,
    nextStep,
    requiredPending,
    canComplete: requiredPending.length === 0,
  };
}

/** Marca o desmarca un ítem del checklist; si quedan todos tildados, el paso queda hecho. */
export function toggleChecklistItem(step: SaleStepState, index: number, now = new Date().toISOString()): SaleStepState {
  const checklist = step.checklist.map((item, itemIndex) => (itemIndex === index ? { ...item, done: !item.done } : item));
  const allDone = checklist.length > 0 && checklist.every((item) => item.done);
  if (allDone && !step.done) return { ...step, checklist, done: true, doneAt: now, skipped: false };
  if (!allDone && step.done) return { ...step, checklist, done: false, doneAt: null };
  return { ...step, checklist };
}

export function setStepDone(step: SaleStepState, done: boolean, now = new Date().toISOString()): SaleStepState {
  return {
    ...step,
    done,
    doneAt: done ? now : null,
    skipped: false,
    checklist: done ? step.checklist.map((item) => ({ ...item, done: true })) : step.checklist,
  };
}

export function setStepSkipped(step: SaleStepState, skipped: boolean, now = new Date().toISOString()): SaleStepState {
  return { ...step, skipped, done: false, doneAt: skipped ? now : null };
}

/**
 * Pistas a partir de lo que ya está cargado en el auto (adjuntos y datos de venta), para
 * sugerir que un paso o ítem ya está hecho. No tilda nada solo.
 */
export function saleStepHints(vehicle: Pick<Vehicle, "buyerName" | "buyerPhone" | "status" | "files" | "exitDate">) {
  const categories = new Set(vehicle.files.map((file) => file.category));
  const hints: Record<string, string[]> = {};
  const add = (key: string, text: string) => {
    hints[key] = [...(hints[key] ?? []), text];
  };
  if (vehicle.status === "reservado" || vehicle.status === "vendido") add("sena", "El auto ya figura como " + vehicle.status);
  if (vehicle.buyerName) add("comprador", `Comprador cargado: ${vehicle.buyerName}`);
  if (categories.has("dni")) add("comprador", "DNI adjunto");
  if (categories.has("titulo")) add("documentacion", "Título adjunto");
  if (categories.has("cedula")) add("documentacion", "Cédula adjunta");
  if (categories.has("informe_de_dominio")) add("documentacion", "Informe de dominio adjunto");
  if (categories.has("verificacion_policial")) add("documentacion", "Verificación policial adjunta");
  if (categories.has("boleto")) add("boleto", "Boleto adjunto");
  if (categories.has("08")) add("08", "08 adjunto");
  if (categories.has("recibo")) add("cobro", "Hay recibos adjuntos");
  if (vehicle.status === "vendido" && vehicle.exitDate) add("entrega", `Egreso cargado el ${vehicle.exitDate}`);
  return hints;
}

export function daysBetween(fromIso: string, to = new Date()) {
  const from = new Date(fromIso);
  if (Number.isNaN(from.getTime())) return 0;
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / 86_400_000));
}

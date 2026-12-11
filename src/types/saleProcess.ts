/** Un paso de la plantilla de venta guiada (se edita en Ventas en curso > Pasos de la venta). */
export type SaleStepTemplate = {
  key: string;
  label: string;
  description: string;
  /** La venta no se puede cerrar sin este paso. */
  required: boolean;
  /** Tareas chicas dentro del paso (por ejemplo "Título", "Cédula", "Informe de dominio"). */
  checklist: string[];
  /** Pantalla del CRM que ayuda a hacer el paso (se abre con ?vehicleId=). */
  link?: string;
};

export type SaleStepChecklistItem = { label: string; done: boolean };

export type SaleStepState = {
  key: string;
  label: string;
  description: string;
  required: boolean;
  link?: string;
  checklist: SaleStepChecklistItem[];
  done: boolean;
  doneAt?: string | null;
  /** Cuando el paso se salteo a proposito (por ejemplo, venta sin permuta). */
  skipped?: boolean;
  note?: string;
};

export type SaleProcessStatus = "en_curso" | "completada" | "cancelada";

export type SaleProcess = {
  id: string;
  vehicleId: string;
  clientId?: string | null;
  operationId?: string | null;
  status: SaleProcessStatus;
  steps: SaleStepState[];
  notes: string;
  startedAt: string;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

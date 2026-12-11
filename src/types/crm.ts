export const OPPORTUNITY_STAGES = [
  "nuevo",
  "contactado",
  "interesado",
  "test_drive",
  "negociacion",
  "reserva",
  "ganado",
  "perdido",
] as const;

export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];

export type Opportunity = {
  id: string;
  leadKey?: string | null;
  clientId?: string | null;
  vehicleId?: string | null;
  name: string;
  phone: string;
  /** Auto que le interesa, como lo escribió el cliente o el vendedor. */
  interest: string;
  source: string;
  stage: OpportunityStage;
  value?: number | null;
  lostReason?: string | null;
  notes: string;
  stageChangedAt: string;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  /** true = armada al vuelo desde un lead; todavía no se guardó como oportunidad. */
  virtual?: boolean;
};

export const TASK_KINDS = ["llamar", "whatsapp", "visita", "test_drive", "otro"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export type CrmTask = {
  id: string;
  title: string;
  kind: TaskKind;
  /** yyyy-mm-dd */
  dueDate?: string | null;
  doneAt?: string | null;
  opportunityId?: string | null;
  clientId?: string | null;
  vehicleId?: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
};

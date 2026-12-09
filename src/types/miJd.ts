export type ServiceRecordType = "service" | "reparacion" | "cubiertas" | "bateria" | "vtv" | "km" | "otro";

export type ServiceRecord = {
  id: string;
  vehicle_id: string;
  client_id: string | null;
  fecha: string;
  kilometros: number | null;
  tipo: ServiceRecordType;
  descripcion: string | null;
  taller: string | null;
  costo: number | null;
  storage_path: string | null;
  vencimiento: string | null;
  source: "agencia" | "cliente";
  created_at: string;
};

export const SERVICE_RECORD_LABELS: Record<ServiceRecordType, string> = {
  service: "Service",
  reparacion: "Reparación",
  cubiertas: "Cubiertas",
  bateria: "Batería",
  vtv: "VTV",
  km: "Kilometraje",
  otro: "Otro",
};

export type ClientRequestType = "postventa" | "reclamo" | "tasacion" | "consulta_unidad" | "consignacion";

/** Lo que carga el cliente en Mi JD para dejar su auto en consignacion. */
export type ConsignmentData = {
  marca: string;
  modelo: string;
  version: string | null;
  anio: number;
  km: number;
  color: string | null;
  combustible: string | null;
  caja: string | null;
  precio: number;
  moneda: "USD" | "ARS";
};
export type ClientRequestState = "nueva" | "en_curso" | "resuelta" | "descartada";

export const CLIENT_REQUEST_LABELS: Record<ClientRequestType, string> = {
  postventa: "Postventa",
  reclamo: "Reclamo",
  tasacion: "Tasación",
  consulta_unidad: "Consulta por unidad",
  consignacion: "Consignación",
};

export type ClientRequest = {
  id: string;
  client_id: string;
  vehicle_id: string | null;
  price_list_id: string | null;
  tipo: ClientRequestType;
  estado: ClientRequestState;
  mensaje: string | null;
  kilometros: number | null;
  fotos: string[];
  datos?: ConsignmentData | null;
  respuesta: string | null;
  notas_internas: string | null;
  asignado_a: string | null;
  created_at: string;
  updated_at: string;
  client?: { id: string; nombre: string; dni: string; celular: string | null; telefono: string | null } | null;
  vehicle?: { id: string; brand: string | null; model: string | null; license_plate: string | null; year: number | null } | null;
  unit?: { id: string; brand: string; unit: string; year_label: string | null; cash_price: number | null; list_price: number | null; currency: string } | null;
};

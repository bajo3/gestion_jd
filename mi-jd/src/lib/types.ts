export type ServiceRecord = {
  id: string;
  vehicle_id: string;
  fecha: string;
  kilometros: number | null;
  tipo: RecordType;
  descripcion: string | null;
  taller: string | null;
  costo: number | null;
  vencimiento: string | null;
  source: "agencia" | "cliente";
  photo_url: string | null;
  created_at: string;
};

export type RecordType = "service" | "reparacion" | "cubiertas" | "bateria" | "vtv" | "km" | "otro";

export type VehicleDocument = {
  id: string;
  file_name: string;
  file_type: string | null;
  file_url: string | null;
  category: string | null;
  created_at: string;
};

export type Vehicle = {
  id: string;
  brand: string | null;
  model: string | null;
  license_plate: string | null;
  year: number | null;
  vin: string | null;
  color: string | null;
  kilometers: number | null;
  exit_date: string | null;
  delivered_at: string | null;
  has_credit: boolean | null;
  credit_start_date: string | null;
  credit_total_installments: number | null;
  credit_due_day: number | null;
  credit_installments_text: string | null;
  /** Foto que le puso el cliente (link que vence) y una clave que cambia con cada foto nueva. */
  photo_url?: string | null;
  photo_key?: string | null;
  records: ServiceRecord[];
  documents: VehicleDocument[];
};

export type RequestType = "postventa" | "reclamo" | "tasacion" | "consulta_unidad" | "consignacion" | "problema";

/** Lo que carga el cliente para dejar su auto en consignacion. */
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

/** Mensaje anterior de una consulta. La última respuesta de la agencia va en `respuesta`. */
export type RequestMessage = { de: "agencia" | "cliente"; texto: string; at: string };
export type RequestState = "nueva" | "en_curso" | "resuelta" | "descartada";

export type ClientRequest = {
  id: string;
  tipo: RequestType;
  estado: RequestState;
  mensaje: string | null;
  kilometros: number | null;
  respuesta: string | null;
  vehicle_id: string | null;
  price_list_id: string | null;
  datos?: (ConsignmentData & { hilo?: RequestMessage[] }) | null;
  created_at: string;
  updated_at: string;
};

export type Favorite = { price_list_id: string; precio_al_guardar: number | null; created_at: string };

/** "Avisame cuando entre una Hilux". */
export type SavedSearch = { id: string; texto: string; marca: string; avisos: number; created_at: string };

export type Sucursal = { nombre: string; direccion: string; mapa?: string; horarios: string[]; telefonos: string[] };

/** Lo que la agencia edita en el CRM (MI-JD > Configuración). */
export type AgencyConfig = {
  whatsapp: string;
  sucursales: Sucursal[];
  service_km: number;
  service_meses: number;
  precio_catalogo: "contado" | "lista" | "ambos";
  /** Link de la última APK y su versión (CRM > Configuración). */
  apk_url?: string;
  apk_version?: string;
};

export type Me = {
  client: { id: string; nombre: string; dni: string; email: string | null; celular: string | null; telefono: string | null } | null;
  vehicles: Vehicle[];
  requests: ClientRequest[];
  favorites: Favorite[];
  /** Falta si la API es anterior a las búsquedas guardadas. */
  busquedas?: SavedSearch[];
  /** Falta si la API es anterior a la configuracion desde el CRM. */
  config?: AgencyConfig;
};

export type CatalogItem = {
  id: string;
  brand: string;
  unit: string;
  year_label: string | null;
  km_label: string | null;
  version: string | null;
  color: string | null;
  fuel: string | null;
  gearbox: string | null;
  cash_price: number | null;
  list_price: number | null;
  currency: string;
  photo_url: string | null;
  sort_order: number;
  /** Fotos en orden (la primera es la portada). Puede faltar si la base no tiene la migracion de fotos. */
  photos?: string[] | null;
  traction?: string | null;
  displacement?: string | null;
  created_at?: string | null;
};

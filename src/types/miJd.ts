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

export type ClientRequestType = "postventa" | "reclamo" | "tasacion" | "consulta_unidad" | "consignacion" | "problema";

/** Lo que manda la app sola con un reporte de problema (boton "Reportar un problema", beta). */
export type ProblemData = {
  seccion: string | null;
  plataforma: "ios" | "android" | "web" | null;
  sistema: string | null;
  modelo: string | null;
  version_app: string | null;
  build: string | null;
};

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

/** Un mensaje anterior de la conversación. La última respuesta de la agencia va en `respuesta`. */
export type RequestMessage = { de: "agencia" | "cliente"; texto: string; at: string };
export type ClientRequestState = "nueva" | "en_curso" | "resuelta" | "descartada";

export const CLIENT_REQUEST_LABELS: Record<ClientRequestType, string> = {
  postventa: "Postventa",
  reclamo: "Reclamo",
  tasacion: "Tasación",
  consulta_unidad: "Consulta por unidad",
  consignacion: "Consignación",
  problema: "Problema con la app",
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
  datos?: (ConsignmentData & { hilo?: RequestMessage[] }) | null;
  respuesta: string | null;
  notas_internas: string | null;
  asignado_a: string | null;
  created_at: string;
  updated_at: string;
  client?: { id: string; nombre: string; dni: string; celular: string | null; telefono: string | null } | null;
  vehicle?: { id: string; brand: string | null; model: string | null; license_plate: string | null; year: number | null } | null;
  unit?: { id: string; brand: string; unit: string; year_label: string | null; cash_price: number | null; list_price: number | null; currency: string; photo_url?: string | null } | null;
};

// Configuracion de la app (Mi JD > Configuración) -----------------------------------------------

export type MiJdSucursal = {
  nombre: string;
  direccion: string;
  /** Link de Google Maps para "Cómo llegar". */
  mapa: string;
  horarios: string[];
  telefonos: string[];
};

export type MiJdCatalogPrice = "contado" | "lista" | "ambos";

/** Respuesta rapida para las solicitudes. {nombre} y {auto} se reemplazan al usarla. */
export type MiJdQuickReply = { titulo: string; texto: string; tipo: "" | ClientRequestType };

/** Lo que edita la agencia. Va en gestion_jd_mi_config.data y la app lo recibe en /api/mi/me. */
export type MiJdConfig = {
  /** Con código de país, sin + ni espacios: 5492494XXXXXX. */
  whatsapp: string;
  sucursales: MiJdSucursal[];
  /** Service cada tantos km o tantos meses, lo que llegue primero. */
  service_km: number;
  service_meses: number;
  precio_catalogo: MiJdCatalogPrice;
  /** Link https del APK para Android. Lo usa la pagina de activacion (boton "Descargar"). */
  apk_url: string;
  /** Versión de esa APK (ej. 0.2.0). Si la app instalada es más vieja, muestra "Hay una versión nueva". */
  apk_version: string;
  /** Solo para el CRM (la API no la manda a la app). Vacia: se usan las de DEFAULT_QUICK_REPLIES. */
  respuestas: MiJdQuickReply[];
};

/** Mismos valores por defecto que api/_mi/lib.js (DEFAULT_CONFIG). */
export const DEFAULT_MI_JD_CONFIG: MiJdConfig = {
  whatsapp: "",
  sucursales: [],
  service_km: 10000,
  service_meses: 12,
  precio_catalogo: "ambos",
  apk_url: "",
  apk_version: "",
  respuestas: [],
};

export const DEFAULT_QUICK_REPLIES: MiJdQuickReply[] = [
  { titulo: "Recibido", tipo: "", texto: "¡Hola {nombre}! Recibimos tu mensaje y ya lo estamos viendo. Te escribimos en breve." },
  { titulo: "Te llamamos", tipo: "", texto: "Hola {nombre}, gracias por escribirnos. Te vamos a llamar para coordinarlo personalmente." },
  { titulo: "Turno de taller", tipo: "postventa", texto: "Hola {nombre}, para revisarlo te damos un turno en el taller. ¿Qué día te queda cómodo esta semana?" },
  { titulo: "Lo vemos en la agencia", tipo: "reclamo", texto: "Hola {nombre}, lamentamos el inconveniente. Traelo a la agencia y lo revisamos sin cargo. ¿Cuándo podés pasar?" },
  { titulo: "Pasá a tasarlo", tipo: "tasacion", texto: "Hola {nombre}, con las fotos ya tenemos una idea. Para darte un valor firme necesitamos verlo: ¿cuándo podés traerlo?" },
  { titulo: "Está disponible", tipo: "consulta_unidad", texto: "¡Hola {nombre}! El {auto} sigue disponible. ¿Querés venir a verlo o hacer un test drive? Decinos día y horario." },
  { titulo: "Financiación", tipo: "consulta_unidad", texto: "Hola {nombre}, el {auto} se puede financiar y tomamos tu usado. ¿Te armamos una propuesta?" },
  { titulo: "Revisamos tu auto", tipo: "consignacion", texto: "¡Gracias {nombre}! Para publicarlo necesitamos verlo en la agencia y revisar la documentación. ¿Cuándo podés traerlo?" },
];

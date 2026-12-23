// GET /api/mi/me -> todo lo que la app necesita del cliente de la sesion.
import { agencyConfig, carPhotos, clientVehicleIds, db, enc, handler, requireClient, signPaths } from "./lib.js";
import { carLabels } from "./unidades.js";

const VEHICLE_FIELDS = [
  "id", "brand", "model", "license_plate", "year", "vin", "color", "kilometers", "exit_date",
  "has_credit", "credit_start_date", "credit_total_installments", "credit_due_day", "credit_installments_text",
].join(",");

const REQUEST_FIELDS = "id,tipo,estado,mensaje,kilometros,respuesta,vehicle_id,price_list_id,created_at,updated_at";

/** Solicitudes del cliente. Si la base todavia no tiene la columna datos (consignacion), van sin ella. */
async function clientRequests(clientId) {
  const path = (fields) => `gestion_jd_client_requests?client_id=eq.${enc(clientId)}&select=${fields}&order=created_at.desc&limit=50`;
  try {
    return await db(path(`${REQUEST_FIELDS},datos`));
  } catch {
    return db(path(REQUEST_FIELDS));
  }
}

/** Busquedas guardadas ("avisame cuando entre"). Sin la migracion 20261210c, ninguna. */
async function savedSearches(clientId) {
  try {
    return await db(`gestion_jd_saved_searches?client_id=eq.${enc(clientId)}&select=id,texto,marca,avisos,created_at&order=created_at.desc`);
  } catch {
    return [];
  }
}

export default handler(["GET"], async (request) => {
  const { clientId } = await requireClient(request);
  const [clients, vehicleIds, requests, favorites, config, busquedas, autoFotos] = await Promise.all([
    db(`gestion_jd_clients?id=eq.${enc(clientId)}&select=id,nombre,dni,email,celular,telefono,fecha_nacimiento`),
    clientVehicleIds(clientId),
    clientRequests(clientId),
    db(`gestion_jd_favorites?client_id=eq.${enc(clientId)}&select=price_list_id,precio_al_guardar,created_at`),
    agencyConfig(),
    savedSearches(clientId),
    carPhotos(clientId),
  ]);

  let vehicles = [];
  let records = [];
  let documents = [];
  if (vehicleIds.length) {
    const inList = `in.(${vehicleIds.map(enc).join(",")})`;
    [vehicles, records, documents] = await Promise.all([
      db(`gestion_jd_vehicles?id=${inList}&select=${VEHICLE_FIELDS}`),
      db(`gestion_jd_service_records?vehicle_id=${inList}&select=id,vehicle_id,fecha,kilometros,tipo,descripcion,taller,costo,storage_path,vencimiento,source,created_at&order=fecha.desc,created_at.desc`),
      db(`vehicle_documents?vehicle_id=${inList}&visible_cliente=is.true&select=id,vehicle_id,file_name,file_type,file_url,category,created_at&order=created_at.desc`),
    ]);
  }

  const signed = await signPaths([...(records || []).map((r) => r.storage_path), ...vehicleIds.map((id) => autoFotos[id]?.path)]);
  const operationsByVehicle = new Map();
  if (vehicleIds.length) {
    const ops = await db(`gestion_jd_operations?client_id=eq.${enc(clientId)}&status=eq.finalizada&select=vehicle_id,fecha,data`);
    for (const op of ops || []) operationsByVehicle.set(op.vehicle_id, op.data?.ventaFinalizada?.fecha || op.fecha || null);
  }

  return {
    client: clients?.[0] ?? null,
    vehicles: (vehicles || []).map((vehicle) => ({
      ...vehicle,
      ...carLabels(vehicle),
      delivered_at: operationsByVehicle.get(vehicle.id) || vehicle.exit_date || null,
      photo_url: signed[autoFotos[vehicle.id]?.path] || null,
      photo_key: autoFotos[vehicle.id]?.key || null,
      records: (records || [])
        .filter((r) => r.vehicle_id === vehicle.id)
        .map(({ storage_path, ...r }) => ({ ...r, photo_url: storage_path ? signed[storage_path] || null : null })),
      documents: (documents || []).filter((d) => d.vehicle_id === vehicle.id),
    })),
    requests: requests || [],
    favorites: favorites || [],
    busquedas: busquedas || [],
    // WhatsApp, sucursales y reglas que la agencia edita en el CRM.
    config,
  };
});

// POST /api/mi/libreta { vehicle_id, fecha, kilometros, tipo, descripcion, taller, costo, vencimiento, foto }
import { HttpError, assertOwnsVehicle, body, db, handler, int, requireClient, text, uploadPhoto } from "./lib.js";

const TIPOS = ["service", "reparacion", "cubiertas", "bateria", "vtv", "km", "otro"];

export default handler(["POST"], async (request) => {
  const { clientId } = await requireClient(request);
  const input = body(request);
  const vehicleId = text(input.vehicle_id, 60);
  if (!vehicleId) throw new HttpError(400, "Elegi el auto.");
  await assertOwnsVehicle(clientId, vehicleId);

  const tipo = TIPOS.includes(input.tipo) ? input.tipo : "otro";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(text(input.fecha)) ? text(input.fecha) : new Date().toISOString().slice(0, 10);
  const vencimiento = /^\d{4}-\d{2}-\d{2}$/.test(text(input.vencimiento)) ? text(input.vencimiento) : null;
  const kilometros = int(input.kilometros);
  if (kilometros !== null && (kilometros < 0 || kilometros > 2000000)) throw new HttpError(400, "Revisa los kilometros.");
  if (tipo === "km" && kilometros === null) throw new HttpError(400, "Indica los kilometros.");
  const costo = int(input.costo);

  const storagePath = input.foto ? await uploadPhoto(clientId, input.foto) : null;
  const rows = await db("gestion_jd_service_records", {
    method: "POST",
    prefer: "return=representation",
    body: {
      vehicle_id: vehicleId,
      client_id: clientId,
      fecha,
      kilometros,
      tipo,
      descripcion: text(input.descripcion, 1000) || null,
      taller: text(input.taller, 200) || null,
      costo,
      vencimiento,
      storage_path: storagePath,
      source: "cliente",
    },
  });

  if (kilometros !== null) {
    // El km del auto en la ficha queda siempre en el mayor informado.
    const vehicles = await db(`gestion_jd_vehicles?id=eq.${encodeURIComponent(vehicleId)}&select=kilometers`);
    if ((vehicles?.[0]?.kilometers ?? 0) < kilometros) {
      await db(`gestion_jd_vehicles?id=eq.${encodeURIComponent(vehicleId)}`, { method: "PATCH", body: { kilometers: kilometros } });
    }
  }
  return { record: rows?.[0] ?? null };
});

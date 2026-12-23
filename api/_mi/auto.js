// POST /api/mi/auto { vehicle_id, foto } -> foto del auto del cliente (Inicio y Mi auto).
// foto: data URL para ponerla o cambiarla, null para sacarla.
import { HttpError, assertOwnsVehicle, body, carPhotoName, handler, removePhotos, requireClient, text, uploadPhoto } from "./lib.js";

export default handler(["POST"], async (request) => {
  const { clientId } = await requireClient(request);
  const input = body(request);
  const vehicleId = text(input.vehicle_id, 60);
  if (!vehicleId) throw new HttpError(400, "Falta el auto.");
  await assertOwnsVehicle(clientId, vehicleId);
  if (input.foto) await uploadPhoto(clientId, input.foto, { name: carPhotoName(vehicleId) });
  else await removePhotos([`mi-jd/${clientId}/${carPhotoName(vehicleId)}`]);
  return {};
});

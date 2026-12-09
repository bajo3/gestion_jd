import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { AGENCIA } from "./config";
import { currentKm } from "./reminders";
import { date, km, money, RECORD_LABELS, vehicleName } from "./format";
import type { Vehicle } from "./types";

function esc(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Libreta del auto en PDF para compartir (por ejemplo, al venderlo). */
export async function shareServiceBookPdf(vehicle: Vehicle, owner: string) {
  const rows = vehicle.records
    .map(
      (r) => `<tr>
        <td>${esc(date(r.fecha))}</td>
        <td>${esc(RECORD_LABELS[r.tipo] ?? r.tipo)}</td>
        <td>${esc(r.kilometros !== null ? km(r.kilometros) : "")}</td>
        <td>${esc([r.descripcion, r.taller, r.vencimiento ? `Vence ${date(r.vencimiento)}` : ""].filter(Boolean).join(" · "))}</td>
        <td style="text-align:right">${esc(r.costo ? money(r.costo) : "")}</td>
        <td>${r.source === "agencia" ? "Agencia" : "Propietario"}</td>
      </tr>`,
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"/>
  <style>
    body { font-family: Helvetica, Arial, sans-serif; color: #111; padding: 24px; }
    h1 { margin: 0 0 4px; font-size: 22px; } h2 { font-size: 15px; margin: 20px 0 8px; }
    .muted { color: #666; font-size: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #ddd; padding: 6px 4px; text-align: left; vertical-align: top; }
    th { background: #f2f2f2; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; font-size: 13px; }
  </style></head><body>
    <h1>Libreta del auto</h1>
    <div class="muted">${esc(AGENCIA.nombre)} · Generado el ${esc(new Date().toLocaleDateString("es-AR"))}</div>
    <h2>${esc(vehicleName(vehicle))}</h2>
    <div class="grid">
      <div><b>Patente:</b> ${esc(vehicle.license_plate)}</div>
      <div><b>Kilometraje:</b> ${esc(km(currentKm(vehicle)))}</div>
      <div><b>Chasis:</b> ${esc(vehicle.vin)}</div>
      <div><b>Entrega:</b> ${esc(date(vehicle.delivered_at))}</div>
      <div><b>Propietario:</b> ${esc(owner)}</div>
    </div>
    <h2>Historial</h2>
    ${rows ? `<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Km</th><th>Detalle</th><th>Costo</th><th>Cargó</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">Sin registros.</p>'}
  </body></html>`;

  const { uri } = await Print.printToFileAsync({ html });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Este celular no permite compartir archivos.");
  await Sharing.shareAsync(uri, { mimeType: "application/pdf", dialogTitle: "Libreta del auto", UTI: "com.adobe.pdf" });
}

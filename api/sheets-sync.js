import { createSign } from "node:crypto";
import { requireCrmSession } from "./_crm/session.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

// La planilla usa las columnas A..L: unidad, anio, km, version, color, combustible,
// traccion, caja, cilindrada, precio contado, precio lista y la marca de control.
const FIRST_COLUMN = "A";
const LAST_COLUMN = "L";
const COLUMN_COUNT = 12;

let cachedToken = null;

function getConfig() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || "";
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  const spreadsheetId = process.env.GOOGLE_SHEET_ID || "";
  const sheetName = process.env.GOOGLE_SHEET_NAME || "";

  return { email, privateKey, spreadsheetId, sheetName };
}

export function isSheetsSyncConfigured() {
  const { email, privateKey, spreadsheetId } = getConfig();
  return Boolean(email && privateKey && spreadsheetId);
}

function base64Url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Firma un JWT RS256 y lo canjea por un access token de Google. */
async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }

  const { email, privateKey } = getConfig();
  const issuedAt = Math.floor(Date.now() / 1000);
  const claims = {
    iss: email,
    scope: SHEETS_SCOPE,
    aud: TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600,
  };

  const unsigned = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(
    JSON.stringify(claims),
  )}`;

  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = signer.sign(privateKey, "base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || "Google rechazo las credenciales.");
  }

  cachedToken = {
    value: payload.access_token,
    expiresAt: Date.now() + Number(payload.expires_in || 3600) * 1000,
  };

  return cachedToken.value;
}

/** Prefija el nombre de hoja solo si esta configurado; si no, Google usa la primera. */
function buildRange(sheetName, cells) {
  if (!sheetName) return cells;
  return `'${sheetName.replace(/'/g, "''")}'!${cells}`;
}

function rowRange(sheetName, row) {
  return buildRange(sheetName, `${FIRST_COLUMN}${row}:${LAST_COLUMN}${row}`);
}

function cleanString(value) {
  return typeof value === "string" ? value.trim() : "";
}

/** El cliente arma la fila (columnas A..L); aca solo se valida el largo. */
function toSheetRow(values) {
  const source = Array.isArray(values) ? values : [];
  return Array.from({ length: COLUMN_COUNT }, (_, index) => cleanString(source[index]));
}

async function callSheets(path, { method = "GET", body, token }) {
  const { spreadsheetId } = getConfig();
  const response = await fetch(`${SHEETS_API}/${spreadsheetId}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload?.error?.message || `Google respondio ${response.status}.`);
  }

  return payload;
}

/** Amarillo de resaltado: el mismo que deja Google Sheets con el balde amarillo. */
const HIGHLIGHT_COLOR = { red: 1, green: 1, blue: 0 };

/** Un fondo "amarillo" a ojo: mucho rojo y verde, poco azul (cubre el amarillo pleno y los claros). */
function isYellow(color) {
  if (!color) return false;
  const red = color.red ?? 0;
  const green = color.green ?? 0;
  const blue = color.blue ?? 0;
  return red >= 0.9 && green >= 0.8 && blue <= 0.65;
}

/** La hoja con la que se trabaja: la configurada por nombre o, si no, la primera. */
async function getSheet(token, sheetName, { withColors = false } = {}) {
  const fields = withColors
    ? "sheets(properties(sheetId,title),data(rowData(values(effectiveFormat(backgroundColor)))))"
    : "sheets(properties(sheetId,title))";
  const ranges = withColors ? `&ranges=${encodeURIComponent(buildRange(sheetName, `${FIRST_COLUMN}:${FIRST_COLUMN}`))}` : "";
  const result = await callSheets(`?fields=${encodeURIComponent(fields)}${ranges}`, { token });
  const sheets = Array.isArray(result?.sheets) ? result.sheets : [];
  return (sheetName && sheets.find((sheet) => sheet?.properties?.title === sheetName)) || sheets[0] || null;
}

/** Filas (1 = primera) pintadas de amarillo en la columna A. */
async function readHighlightedRows(token, sheetName) {
  const sheet = await getSheet(token, sheetName, { withColors: true });
  const rowData = sheet?.data?.[0]?.rowData ?? [];
  const rows = [];
  rowData.forEach((row, index) => {
    if (isYellow(row?.values?.[0]?.effectiveFormat?.backgroundColor)) rows.push(index + 1);
  });
  return rows;
}

/** "'Hoja 1'!A61:L61" -> 61 */
function parseUpdatedRow(updatedRange) {
  const match = /![A-Z]+(\d+)/.exec(updatedRange || "");
  return match ? Number(match[1]) : null;
}

/**
 * Puente con la planilla de Google. El formato de las filas vive en el cliente
 * (`src/lib/priceList.ts`), asi que aca solo se lee y se escribe.
 *
 * - read:   devuelve la planilla entera (columnas A..L).
 * - update: reescribe la fila `sheetRow` con los `values` recibidos.
 * - append: agrega una fila al final y devuelve su numero.
 * - clear:  vacia la fila sin borrarla, para no correr las filas de abajo
 *   (eso invalidaria el sheetRow guardado del resto de los vehiculos).
 * - highlight: pinta de amarillo (o despinta) la fila `sheetRow`. No toca los valores.
 */
export async function syncPriceListToSheet(payload) {
  if (!isSheetsSyncConfigured()) {
    return { ok: false, skipped: true, error: "Sincronizacion con Google Sheets no configurada." };
  }

  const body = payload && typeof payload === "object" ? payload : {};
  const action = cleanString(body.action) || "update";
  const sheetRow = Number(body.sheetRow);
  const { sheetName } = getConfig();
  const token = await getAccessToken();

  if (action === "read") {
    const result = await callSheets(
      `/values/${encodeURIComponent(buildRange(sheetName, `${FIRST_COLUMN}:${LAST_COLUMN}`))}` +
        `?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`,
      { token },
    );

    // El amarillo es informacion extra: si no se puede leer, la lista funciona igual.
    let highlightedRows = [];
    try {
      highlightedRows = await readHighlightedRows(token, sheetName);
    } catch {
      highlightedRows = [];
    }

    // Google recorta las filas y celdas vacias del final: se devuelven tal cual
    // y el cliente normaliza, que es donde vive el formato de la planilla.
    return { ok: true, action, rows: Array.isArray(result?.values) ? result.values : [], highlightedRows };
  }

  if (action === "append") {
    const result = await callSheets(
      `/values/${encodeURIComponent(buildRange(sheetName, `${FIRST_COLUMN}:${LAST_COLUMN}`))}:append` +
        `?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: "POST", token, body: { values: [toSheetRow(body.values)] } },
    );

    return { ok: true, action, sheetRow: parseUpdatedRow(result?.updates?.updatedRange) };
  }

  if (!Number.isInteger(sheetRow) || sheetRow < 1) {
    return { ok: false, error: "Falta la fila de la planilla para este vehiculo." };
  }

  if (action === "clear") {
    await callSheets(`/values/${encodeURIComponent(rowRange(sheetName, sheetRow))}:clear`, {
      method: "POST",
      token,
      body: {},
    });

    return { ok: true, action, sheetRow };
  }

  if (action === "highlight") {
    const sheet = await getSheet(token, sheetName);
    const sheetId = sheet?.properties?.sheetId;
    if (sheetId === undefined || sheetId === null) {
      return { ok: false, error: "No se encontro la hoja de la planilla." };
    }

    const on = body.on !== false;
    await callSheets(":batchUpdate", {
      method: "POST",
      token,
      body: {
        requests: [
          {
            repeatCell: {
              range: {
                sheetId,
                startRowIndex: sheetRow - 1,
                endRowIndex: sheetRow,
                startColumnIndex: 0,
                endColumnIndex: COLUMN_COUNT,
              },
              // Despintar es dejar el fondo sin definir, no pintarlo de blanco.
              cell: { userEnteredFormat: on ? { backgroundColor: HIGHLIGHT_COLOR } : {} },
              fields: "userEnteredFormat.backgroundColor",
            },
          },
        ],
      },
    });

    return { ok: true, action, sheetRow, on };
  }

  if (action !== "update") {
    return { ok: false, error: `Accion no soportada: ${action}` };
  }

  await callSheets(
    `/values/${encodeURIComponent(rowRange(sheetName, sheetRow))}?valueInputOption=RAW`,
    { method: "PUT", token, body: { values: [toSheetRow(body.values)] } },
  );

  return { ok: true, action, sheetRow };
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).json({ ok: false, error: "Metodo no permitido." });
    return;
  }
  if (!requireCrmSession(request, response)) return;

  try {
    const result = await syncPriceListToSheet(request.body ?? {});
    response.status(result.ok || result.skipped ? 200 : 400).json(result);
  } catch (error) {
    response.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : "Error inesperado.",
    });
  }
}

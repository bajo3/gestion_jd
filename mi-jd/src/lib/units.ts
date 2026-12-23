// Lleva a algo presentable lo que viene de la lista de precios, que se escribe a mano en una
// planilla: "kia soul", "125,000", "fac abierta", "at", "nafta/hev". Solo cambia lo que se
// muestra: la base y las búsquedas guardadas siguen usando el texto original.
import { km } from "./format.ts";
import type { CatalogItem } from "./types.ts";

type Raw = string | null | undefined;

const clean = (v: Raw) => String(v ?? "").trim().replace(/\s+/g, " ");
const plain = (v: Raw) => clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const squash = (v: Raw) => plain(v).replace(/[^a-z0-9]/g, "");

/** "VOLKSWAGEN" o "volkswagen" -> "Volkswagen", "MERCEDES-BENZ" -> "Mercedes-Benz"; siglas cortas (BMW, DS) en mayúsculas. */
export function brandLabel(brand: Raw) {
  const b = clean(brand);
  if (b.length <= 3) return b === b.toLowerCase() ? b.toUpperCase() : b;
  if (b !== b.toUpperCase() && b !== b.toLowerCase()) return b;
  return b.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** Palabras que no siguen la regla general de mayúsculas, y errores de tipeo que ya aparecieron. */
const WORDS: Record<string, string> = {
  ka: "Ka", fe: "Fe", gol: "Gol", fox: "Fox", uno: "Uno", pro: "Pro", top: "Top", eco: "Eco", con: "con", de: "de", y: "y",
  dolfhin: "Dolphin", wagoon: "Wagon", atrative: "Attractive", hibrida: "Híbrida", hibrido: "Híbrido",
  electrico: "Eléctrico", crv: "CR-V", hrv: "HR-V",
};

function word(w: string) {
  const known = WORDS[plain(w)];
  if (known) return known;
  if (/\d/.test(w)) return /^\d+(v|cv|hp)$/i.test(w) ? w.toLowerCase() : w.toUpperCase();
  if (w.length <= 3) return w.length <= 2 || w === w.toLowerCase() || w === w.toUpperCase() ? w.toUpperCase() : w;
  if (w !== w.toLowerCase() && w !== w.toUpperCase()) return w;
  return w[0].toUpperCase() + w.slice(1).toLowerCase();
}

/** Modelo o versión con mayúsculas parejas: "gol trend" -> "Gol Trend", "xei hev" -> "XEI HEV". */
export function tidyName(value: Raw) {
  return clean(value)
    .replace(/\bt\s+cross\b/gi, "T-Cross")
    .replace(/\beco\s+sport\b/gi, "EcoSport")
    .replace(/\b([24])\s*[x*]\s*([24])\b/gi, "$1x$2")
    .replace(/\b([3-5])\s*p\b/gi, "$1 puertas")
    .replace(/\b([257])\s*a\b/gi, "$1 asientos")
    .replace(/\//g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (/^([24]x[24]|puertas|asientos|T-Cross|EcoSport)$/.test(w) ? w : word(w)))
    .join(" ");
}

export function unitTitle(item: Pick<CatalogItem, "brand" | "unit">) {
  const brand = brandLabel(item.brand);
  const unit = clean(item.unit);
  const b = squash(brand);
  const u = squash(unit);
  if (!u || b === u) return brand || tidyName(unit);
  // "CASA RODANTES" + "CASA RODANTE": es lo mismo escrito dos veces.
  if (b.startsWith(u)) return tidyName(unit);
  // "KIA" + "kia soul": la marca ya está en el modelo.
  const rest = plain(unit).startsWith(`${plain(brand)} `) ? unit.slice(brand.length).trim() : unit;
  return [brand, tidyName(rest)].filter(Boolean).join(" ");
}

/** Notas de stock que a veces ocupan el lugar de la versión o del año. */
const STOCK_NOTE = /^(0\s*km.*|f\s*y\s*f|fac(tura)?\s+abierta|a\s+llegar|patentad[ao]|stock|a\s+definir|consignacion)$/;

export function versionLabel(item: Pick<CatalogItem, "unit" | "version">) {
  const raw = clean(item.version);
  if (!raw || STOCK_NOTE.test(plain(raw)) || squash(raw) === squash(item.unit)) return "";
  const unit = plain(item.unit);
  return tidyName(unit && plain(raw).startsWith(`${unit} `) ? raw.slice(clean(item.unit).length) : raw);
}

export function yearValue(item: Pick<CatalogItem, "year_label">) {
  const match = clean(item.year_label).match(/^(19|20)\d{2}$/);
  return match ? Number(match[0]) : null;
}

/** Km como número: "125,000", "28.000 km" y "180000" valen; "consignacion" no. "0km salon" es 0. */
export function kmValue(item: Pick<CatalogItem, "km_label">) {
  const v = plain(item.km_label);
  if (/^0\s*(km|$)/.test(v)) return 0;
  const match = v.match(/^\d{1,3}([.,]\d{3})+|^\d+/);
  return match ? Number(match[0].replace(/[.,]/g, "")) : null;
}

export function isZeroKm(item: Pick<CatalogItem, "km_label" | "year_label">) {
  const value = kmValue(item);
  if (value !== null) return value === 0;
  return /^(0\s*km|fac(tura)?\s+abierta|f\s*y\s*f|a\s+llegar)/.test(plain(item.year_label));
}

export function isArriving(item: Pick<CatalogItem, "year_label">) {
  return /^a\s+llegar/.test(plain(item.year_label));
}

export function kmText(item: Pick<CatalogItem, "km_label" | "year_label">) {
  if (isZeroKm(item)) return "0 km";
  const value = kmValue(item);
  return value === null ? "" : km(value);
}

/** Situación de papeles o entrega que la agencia anota en el año o en los km de los 0 km. */
export function paperwork(item: Pick<CatalogItem, "km_label" | "year_label">) {
  const v = `${plain(item.year_label)} ${plain(item.km_label)}`;
  if (/a llegar/.test(v)) return "Por llegar";
  if (/patentad/.test(v)) return "Patentado";
  if (/fac(tura)? abierta/.test(v)) return "Factura abierta";
  if (/f\s*y\s*f/.test(v)) return "F y F";
  if (/\bstock\b/.test(v)) return "En stock";
  return "";
}

export type FuelKey = "nafta" | "diesel" | "gnc" | "hibrido" | "electrico";
export const FUEL_LABELS: Record<FuelKey, string> = { nafta: "Nafta", diesel: "Diésel", gnc: "GNC", hibrido: "Híbrido", electrico: "Eléctrico" };

export function fuelKey(value: Raw): FuelKey | null {
  const v = plain(value);
  if (/hibrid|hev/.test(v)) return "hibrido";
  if (/electric/.test(v)) return "electrico";
  if (/gas(?!oil)|gnc/.test(v)) return "gnc";
  if (/diesel|gasoil/.test(v)) return "diesel";
  if (/nafta/.test(v)) return "nafta";
  return null;
}

export function fuelText(value: Raw) {
  const key = fuelKey(value);
  if (!key) return tidyName(value);
  if (key === "hibrido" && /enchufable/.test(plain(value))) return "Híbrido enchufable";
  if (key === "gnc" && /nafta/.test(plain(value))) return "Nafta y GNC";
  return FUEL_LABELS[key];
}

export type GearboxKey = "automatica" | "manual";
export function gearboxKey(value: Raw): GearboxKey | null {
  const v = plain(value);
  if (/^at\b|cvt|autom/.test(v)) return "automatica";
  if (/^mt\b|manual/.test(v)) return "manual";
  return null;
}

export function gearboxText(value: Raw) {
  const key = gearboxKey(value);
  if (!key) return tidyName(value);
  if (key === "manual") return "Manual";
  return /cvt/.test(plain(value)) ? "Automática CVT" : "Automática";
}

export function is4x4(item: Pick<CatalogItem, "traction" | "version">) {
  return /4\s*[x*]\s*4/.test(`${plain(item.traction)} ${plain(item.version)}`);
}

export function tractionText(item: Pick<CatalogItem, "traction" | "version">) {
  const v = plain(item.traction);
  if (is4x4(item)) return "4x4";
  if (/4\s*[x*]\s*2/.test(v)) return "4x2";
  if (/delanter/.test(v)) return "Delantera";
  if (/traser/.test(v)) return "Trasera";
  return tidyName(item.traction);
}

const COLORS: Record<string, string> = { blanca: "Blanco", roja: "Rojo", negra: "Negro", amarilla: "Amarillo", bordo: "Bordó" };
export function colorText(value: Raw) {
  const v = clean(value);
  if (!v || plain(v) === "a definir") return "";
  return COLORS[plain(v)] ?? v[0].toUpperCase() + v.slice(1).toLowerCase();
}

/** "1.3T" -> "1.3 Turbo", "3.0 v 6" -> "3.0 V6". En los eléctricos el dato repite el combustible. */
export function engineText(value: Raw) {
  const v = clean(value);
  if (/electric/.test(plain(v))) return "";
  return v
    .replace(/(\d)\s*t(urbo)?$/i, "$1 Turbo")
    .replace(/\bturbo\b/i, "Turbo")
    .replace(/\s*\bv\s*(\d)\b/i, " V$1")
    .replace(/(\d\.\d)([a-z]{2,})/i, (_, n: string, s: string) => `${n} ${s.toUpperCase()}`);
}

/** Año, km y caja, lo que se lee de un vistazo. En un 0 km el año solo suma si está cargado. */
export function specParts(item: CatalogItem) {
  const year = yearValue(item);
  return [year ? String(year) : "", kmText(item), gearboxText(item.gearbox)].filter(Boolean);
}

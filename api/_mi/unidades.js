// Lleva a algo presentable lo que la planilla trae escrito a mano ("kia soul", "125,000", "fac
// abierta", "at"), para los avisos y el link compartido. Es lo mismo que mi-jd/src/lib/units.ts,
// que hace esto en la app: si cambia una, cambia la otra (tests/mi-jd-unidades.test.js las compara).

const clean = (v) => String(v ?? "").trim().replace(/\s+/g, " ");
const plain = (v) => clean(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const squash = (v) => plain(v).replace(/[^a-z0-9]/g, "");

/** "VOLKSWAGEN" o "volkswagen" -> "Volkswagen", "MERCEDES-BENZ" -> "Mercedes-Benz"; siglas cortas (BMW, DS) en mayúsculas. */
function brandLabel(brand) {
  const b = clean(brand);
  if (b.length <= 3) return b === b.toLowerCase() ? b.toUpperCase() : b;
  if (b !== b.toUpperCase() && b !== b.toLowerCase()) return b;
  return b.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

/** Palabras que no siguen la regla general de mayúsculas, y errores de tipeo que ya aparecieron. */
const WORDS = {
  ka: "Ka", fe: "Fe", gol: "Gol", fox: "Fox", uno: "Uno", pro: "Pro", top: "Top", eco: "Eco", con: "con", de: "de", y: "y",
  dolfhin: "Dolphin", wagoon: "Wagon", atrative: "Attractive", hibrida: "Híbrida", hibrido: "Híbrido",
  electrico: "Eléctrico", crv: "CR-V", hrv: "HR-V",
};

function word(w) {
  const known = WORDS[plain(w)];
  if (known) return known;
  if (/\d/.test(w)) return /^\d+(v|cv|hp)$/i.test(w) ? w.toLowerCase() : w.toUpperCase();
  if (w.length <= 3) return w.length <= 2 || w === w.toLowerCase() || w === w.toUpperCase() ? w.toUpperCase() : w;
  if (w !== w.toLowerCase() && w !== w.toUpperCase()) return w;
  return w[0].toUpperCase() + w.slice(1).toLowerCase();
}

/** Modelo o versión con mayúsculas parejas: "gol trend" -> "Gol Trend", "xei hev" -> "XEI HEV". */
function tidyName(value) {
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

export function unitTitle(item) {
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

function versionLabel(item) {
  const raw = clean(item.version);
  if (!raw || STOCK_NOTE.test(plain(raw)) || squash(raw) === squash(item.unit)) return "";
  const unit = plain(item.unit);
  return tidyName(unit && plain(raw).startsWith(`${unit} `) ? raw.slice(clean(item.unit).length) : raw);
}

function yearValue(item) {
  const match = clean(item.year_label).match(/^(19|20)\d{2}$/);
  return match ? Number(match[0]) : null;
}

/** Km como número: "125,000", "28.000 km" y "180000" valen; "consignacion" no. "0km salon" es 0. */
function kmValue(item) {
  const v = plain(item.km_label);
  if (/^0\s*(km|$)/.test(v)) return 0;
  const match = v.match(/^\d{1,3}([.,]\d{3})+|^\d+/);
  return match ? Number(match[0].replace(/[.,]/g, "")) : null;
}

function isZeroKm(item) {
  const value = kmValue(item);
  if (value !== null) return value === 0;
  return /^(0\s*km|fac(tura)?\s+abierta|f\s*y\s*f|a\s+llegar)/.test(plain(item.year_label));
}

function kmText(item) {
  if (isZeroKm(item)) return "0 km";
  const value = kmValue(item);
  return value === null ? "" : `${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} km`;
}

const FUEL_LABELS = { nafta: "Nafta", diesel: "Diésel", gnc: "GNC", hibrido: "Híbrido", electrico: "Eléctrico" };

function fuelKey(value) {
  const v = plain(value);
  if (/hibrid|hev/.test(v)) return "hibrido";
  if (/electric/.test(v)) return "electrico";
  if (/gas(?!oil)|gnc/.test(v)) return "gnc";
  if (/diesel|gasoil/.test(v)) return "diesel";
  if (/nafta/.test(v)) return "nafta";
  return null;
}

function fuelText(value) {
  const key = fuelKey(value);
  if (!key) return tidyName(value);
  if (key === "hibrido" && /enchufable/.test(plain(value))) return "Híbrido enchufable";
  if (key === "gnc" && /nafta/.test(plain(value))) return "Nafta y GNC";
  return FUEL_LABELS[key];
}

function gearboxKey(value) {
  const v = plain(value);
  if (/^at\b|cvt|autom/.test(v)) return "automatica";
  if (/^mt\b|manual/.test(v)) return "manual";
  return null;
}

function gearboxText(value) {
  const key = gearboxKey(value);
  if (!key) return tidyName(value);
  if (key === "manual") return "Manual";
  return /cvt/.test(plain(value)) ? "Automática CVT" : "Automática";
}

const COLORS = { blanca: "Blanco", roja: "Rojo", negra: "Negro", amarilla: "Amarillo", bordo: "Bordó" };
function colorText(value) {
  const v = clean(value);
  if (!v || plain(v) === "a definir") return "";
  return COLORS[plain(v)] ?? v[0].toUpperCase() + v.slice(1).toLowerCase();
}

/** Marca y modelo del auto de un cliente, que en el CRM tambien se cargan a mano: "nissan" + "sentra" -> "Nissan" + "Sentra". */
export function carLabels(vehicle) {
  const brand = brandLabel(vehicle.brand);
  const model = clean(vehicle.model);
  // La marca a veces viene repetida en el modelo.
  const repeated = brand && plain(model).startsWith(`${plain(brand)} `);
  return { brand: brand || null, model: tidyName(repeated ? model.slice(brand.length) : model) || null };
}

/** "Volkswagen Gol Trend 2019" */
export function itemTitle(item) {
  return [unitTitle(item), yearValue(item)].filter(Boolean).join(" ");
}

/** Version, km, caja, combustible y color, lo que este cargado. */
export function specs(item) {
  return [versionLabel(item), kmText(item), gearboxText(item.gearbox), fuelText(item.fuel), colorText(item.color)].filter(Boolean);
}

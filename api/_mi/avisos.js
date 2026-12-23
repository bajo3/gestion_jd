// Avisos push de Mi JD que manda la rutina diaria (api/daily.js):
//   1. Bajó el precio de un auto que el cliente guardó en favoritos.
//   2. Entró una unidad que coincide con una búsqueda guardada ("avisame cuando entre una Hilux").
// Sin la migracion 20261210c no hace nada.
import { db, enc, isMissingSchema, sendPush, soldUnitIds } from "./lib.js";

/** Igual que el buscador del catálogo de la app (mi-jd/src/app/(tabs)/catalogo.tsx). */
export function normalize(value) {
  return String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function matchesSearch(item, search) {
  if (search.marca && item.brand !== search.marca) return false;
  const words = normalize(search.texto).split(/\s+/).filter(Boolean);
  const haystack = normalize(`${item.brand} ${item.unit} ${item.version ?? ""} ${item.year_label ?? ""} ${item.color ?? ""} ${item.gearbox ?? ""} ${item.fuel ?? ""}`);
  return words.every((w) => haystack.includes(w));
}

export const price = (item) => item.cash_price ?? item.list_price ?? null;

export function miles(n) {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function money(value, currency) {
  return `${currency === "USD" ? "US$" : "$"} ${miles(value)}`;
}

/** "Volkswagen Gol Trend 2019" */
export function itemTitle(item) {
  const brand = String(item.brand ?? "").trim();
  // "TOYOTA" -> "Toyota", "MERCEDES-BENZ" -> "Mercedes-Benz"; las siglas (BMW, VW) quedan igual.
  const name = brand.length <= 3 ? brand : brand.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
  return [name, item.unit, item.year_label].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Que avisar por favoritos. Devuelve los avisos (uno por cliente) y los precios a guardar.
 * Referencia = el último precio avisado, o el del día que lo guardó. Si el precio subió, se
 * toma el nuevo como referencia sin avisar, así una baja posterior vuelve a avisar.
 */
export function priceDropNotices(favorites, items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const byClient = new Map();
  const updates = [];
  for (const fav of favorites) {
    const item = byId.get(fav.price_list_id);
    const now = item ? price(item) : null;
    if (!item || !now) continue;
    const ref = fav.precio_avisado ?? fav.precio_al_guardar;
    if (!ref) continue;
    if (now < ref) {
      updates.push({ client_id: fav.client_id, price_list_id: fav.price_list_id, precio_avisado: now });
      const list = byClient.get(fav.client_id) ?? [];
      list.push({ item, before: ref, now });
      byClient.set(fav.client_id, list);
    } else if (fav.precio_avisado != null && now > fav.precio_avisado) {
      updates.push({ client_id: fav.client_id, price_list_id: fav.price_list_id, precio_avisado: now });
    }
  }
  const notices = [...byClient.entries()].map(([clientId, drops]) => {
    if (drops.length === 1) {
      const { item, before, now } = drops[0];
      return {
        clientId,
        title: `Bajó de precio: ${itemTitle(item)}`,
        body: `Ahora ${money(now, item.currency)} (antes ${money(before, item.currency)}).`,
        data: { unit: item.id },
      };
    }
    return {
      clientId,
      title: `Bajaron ${drops.length} autos que guardaste`,
      body: drops.map((d) => `${itemTitle(d.item)}: ${money(d.now, d.item.currency)}`).join(" · "),
      data: { screen: "favoritos" },
    };
  });
  return { notices, updates };
}

/** Que avisar por búsquedas guardadas: unidades publicadas después de la última revisión. */
export function searchNotices(searches, items) {
  const notices = [];
  for (const search of searches) {
    const since = Date.parse(search.avisado_hasta);
    const found = items.filter((item) => Date.parse(item.created_at) > since && matchesSearch(item, search));
    if (!found.length) continue;
    const label = [search.marca && search.marca.charAt(0) + search.marca.slice(1).toLowerCase(), search.texto].filter(Boolean).join(" ");
    notices.push({
      search,
      clientId: search.client_id,
      count: found.length,
      title: found.length === 1 ? `Entró: ${itemTitle(found[0])}` : `Entraron ${found.length} autos de "${label}"`,
      body: found.length === 1 ? `Coincide con tu búsqueda "${label}". ${price(found[0]) ? money(price(found[0]), found[0].currency) : "Consultá el precio"}.` : found.slice(0, 3).map(itemTitle).join(" · "),
      data: found.length === 1 ? { unit: found[0].id } : { screen: "catalogo", q: search.texto, marca: search.marca },
    });
  }
  return notices;
}

export async function runMiJdNotices({ dryRun = false } = {}) {
  const result = { priceDrops: 0, searches: 0, skipped: false };
  let favorites;
  let searches;
  try {
    [favorites, searches] = await Promise.all([
      db("gestion_jd_favorites?select=client_id,price_list_id,precio_al_guardar,precio_avisado"),
      db("gestion_jd_saved_searches?select=id,client_id,texto,marca,avisado_hasta,avisos"),
    ]);
  } catch (err) {
    if (isMissingSchema(err)) return { ...result, skipped: true };
    throw err;
  }
  if (!favorites?.length && !searches?.length) return result;

  const [items, sold] = await Promise.all([
    db("gestion_jd_catalogo?select=id,brand,unit,version,year_label,color,gearbox,fuel,cash_price,list_price,currency,created_at"),
    soldUnitIds(),
  ]);
  const live = (items || []).filter((item) => !sold.has(item.id));

  const drops = priceDropNotices(favorites || [], live);
  const found = searchNotices(searches || [], live);
  if (dryRun) return { ...result, priceDrops: drops.notices.length, searches: found.length, dryRun: true };

  for (const notice of drops.notices) {
    await sendPush(notice.clientId, notice).catch(() => 0);
    result.priceDrops += 1;
  }
  for (const u of drops.updates) {
    await db(`gestion_jd_favorites?client_id=eq.${enc(u.client_id)}&price_list_id=eq.${enc(u.price_list_id)}`, {
      method: "PATCH",
      body: { precio_avisado: u.precio_avisado },
    });
  }

  const now = new Date().toISOString();
  for (const notice of found) {
    await sendPush(notice.clientId, notice).catch(() => 0);
    result.searches += 1;
  }
  // Todas las búsquedas quedan revisadas hasta ahora (avisaran solo lo que entre después).
  for (const search of searches || []) {
    const hit = found.find((n) => n.search.id === search.id);
    await db(`gestion_jd_saved_searches?id=eq.${enc(search.id)}`, {
      method: "PATCH",
      body: { avisado_hasta: now, ...(hit ? { avisos: (search.avisos || 0) + hit.count } : {}) },
    });
  }
  return result;
}

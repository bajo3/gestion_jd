// GET /u/<id> (vercel.json la manda a /api/mi/ver?id=<id>) -> pagina de una unidad del catalogo.
// Es el link que se comparte desde la app: se ve en cualquier celular, WhatsApp muestra la foto y
// el precio, abre la unidad en Mi JD si esta instalada y deja consultar sin tenerla.
import { itemTitle, money, price } from "./avisos.js";
import { agencyConfig, db, enc, soldUnitIds, text } from "./lib.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const https = (value) => (/^https:\/\//i.test(String(value ?? "")) ? String(value) : "");

/** Los precios que la agencia eligio mostrar (igual que prices() en mi-jd/src/lib/catalog.ts). */
function priceLines(item, mode) {
  const cash = item.cash_price ? money(item.cash_price, item.currency) : "";
  const list = item.list_price ? money(item.list_price, item.currency) : "";
  if (!cash && !list) return { main: "Consultar precio", note: "" };
  if (mode === "lista") return { main: list || cash, note: list ? "Precio de lista" : "Contado" };
  if (mode === "ambos" && cash && list && cash !== list) return { main: cash, note: `Contado · Lista ${list}` };
  return { main: cash || list, note: cash ? "Contado" : "Precio de lista" };
}

function specs(item) {
  const km = String(item.km_label ?? "").trim();
  const digits = km.replace(/[.,\s]|km/gi, "");
  const kmText = /^\d+$/.test(digits) ? `${digits.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".")} km` : km;
  return [item.version, kmText, item.gearbox, item.fuel, item.color].map((v) => String(v ?? "").trim()).filter(Boolean);
}

const STYLE = `
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#0b0b0d;color:#f3f2ef;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:560px;margin:0 auto;padding-bottom:40px}
header{display:flex;align-items:center;gap:10px;padding:14px 20px}header img{height:30px}header span{color:#a9a7a2;font-size:14px}
.photos{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;background:#17171a;aspect-ratio:4/3;scrollbar-width:none}
.photos::-webkit-scrollbar{display:none}
.photos img{flex:0 0 100%;width:100%;height:100%;object-fit:cover;scroll-snap-align:center}
.photos.empty{align-items:center;justify-content:center;color:#a9a7a2}
.body{padding:20px}h1{font-size:26px;line-height:1.2;margin:0 0 10px;text-wrap:balance}
.specs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 18px;padding:0;list-style:none}
.specs li{background:#1f1f23;border-radius:8px;padding:4px 10px;font-size:14px}
.note{color:#a9a7a2;font-size:14px}.price{font-size:32px;font-weight:700;line-height:1.15;margin-bottom:20px}
.btn{display:block;width:100%;border:0;border-radius:12px;padding:15px;font:inherit;font-weight:700;text-align:center;text-decoration:none;color:#fff;background:#ec1853;cursor:pointer;margin-top:10px}
.btn.alt{background:#26262b}.btn.wa{background:#128c4b}.btn[disabled]{opacity:.6}
section{border-top:1px solid #26262b;margin-top:24px;padding-top:20px}h2{font-size:18px;margin:0 0 4px}
label{display:block;font-size:14px;color:#a9a7a2;margin-top:12px}
input,textarea{width:100%;margin-top:4px;background:#17171a;border:1px solid #34343a;border-radius:10px;color:inherit;font:inherit;padding:12px}
input:focus-visible,textarea:focus-visible,.btn:focus-visible{outline:2px solid #f23d6d;outline-offset:2px}
.trap{position:absolute;left:-9999px}.msg{margin:12px 0 0;font-size:15px}.msg.bad{color:#ff8aa6}.msg.ok{color:#5fd39a}`;

function page({ title, description, image, url, content, status = 200 }) {
  const html = `<!doctype html>
<html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Jesús Díaz Automotores</title>
<meta name="description" content="${esc(description)}"><meta name="theme-color" content="#0b0b0d">
<meta property="og:type" content="website"><meta property="og:site_name" content="Jesús Díaz Automotores">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
${url ? `<meta property="og:url" content="${esc(url)}">` : ""}${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ""}
<style>${STYLE}</style></head><body><main>
<header><img src="/logo.png" alt=""><span>Jesús Díaz Automotores</span></header>
${content}</main></body></html>`;
  return { html, status };
}

function unitPage(item, config, url) {
  const title = itemTitle(item);
  const { main, note } = priceLines(item, config.precio_catalogo);
  const list = specs(item);
  const photos = [...(Array.isArray(item.photos) ? item.photos : []), item.photo_url].map(https).filter((v, i, all) => v && all.indexOf(v) === i).slice(0, 20);
  const wa = config.whatsapp ? `https://wa.me/${config.whatsapp}?text=${enc(`Hola, me interesa este auto: ${title}. ${url}`)}` : "";
  const content = `
<div class="photos${photos.length ? "" : " empty"}">${photos.length ? photos.map((src, i) => `<img src="${esc(src)}" alt="${esc(title)}, foto ${i + 1} de ${photos.length}"${i ? ' loading="lazy"' : ""}>`).join("") : "Todavía sin fotos"}</div>
<div class="body">
<h1>${esc(title)}</h1>
<ul class="specs">${list.map((v) => `<li>${esc(v)}</li>`).join("")}</ul>
${note ? `<div class="note">${esc(note)}</div>` : ""}<div class="price">${esc(main)}</div>
<a class="btn" id="open" href="mijd://unidad/${esc(enc(item.id))}">Abrir en Mi JD</a>
${wa ? `<a class="btn wa" href="${esc(wa)}">Consultar por WhatsApp</a>` : ""}
${config.apk_url ? `<a class="btn alt" id="apk" href="${esc(config.apk_url)}">Descargar Mi JD para Android</a>` : ""}
<p class="msg" id="nope" hidden>¿No se abrió? Necesitás tener Mi JD instalada. También podés consultarnos acá abajo.</p>
<section><h2>¿Te interesa?</h2><span class="note">Dejanos tu teléfono y te contactamos por este auto.</span>
<form id="f" novalidate>
<label>Nombre<input name="nombre" autocomplete="name" maxlength="80" required></label>
<label>Teléfono con característica<input name="telefono" type="tel" autocomplete="tel" maxlength="40" required></label>
<label>Mensaje (opcional)<textarea name="mensaje" rows="3" maxlength="1000"></textarea></label>
<input class="trap" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
<button class="btn">Quiero que me contacten</button><p class="msg" id="msg" role="status" hidden></p>
</form></section></div>
<script>
(function(){
var id=${JSON.stringify(String(item.id)).replace(/</g, "\\u003c")},f=document.getElementById("f"),msg=document.getElementById("msg"),b=f.querySelector("button"),apk=document.getElementById("apk");
if(apk&&/iPhone|iPad|iPod/i.test(navigator.userAgent))apk.remove();
document.getElementById("open").addEventListener("click",function(){setTimeout(function(){if(document.visibilityState==="visible")document.getElementById("nope").hidden=false},1500)});
function say(t,ok){msg.textContent=t;msg.className="msg "+(ok?"ok":"bad");msg.hidden=false}
f.addEventListener("submit",function(e){e.preventDefault();b.disabled=true;
fetch("/api/mi/contacto",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({nombre:f.nombre.value,telefono:f.telefono.value,mensaje:f.mensaje.value,web:f.web.value,price_list_id:id})})
.then(function(r){return r.json()}).then(function(d){if(d.ok){f.reset();say("Listo, te vamos a contactar por este auto.",true)}else say(d.error||"No se pudo mandar. Probá de nuevo.")})
.catch(function(){say("Sin conexión. Revisá internet y probá de nuevo.")}).then(function(){b.disabled=false})});
})();
</script>`;
  return page({ title, description: [main, ...list].join(" · "), image: photos[0], url, content });
}

const goneBody = (heading, detail) => `<div class="body"><h1>${esc(heading)}</h1><p class="note">${esc(detail)}</p><a class="btn" href="mijd://catalogo">Ver el catálogo en Mi JD</a></div>`;

export default async function ver(request, response) {
  let result;
  let cache = "public, max-age=60, s-maxage=300";
  try {
    const id = text(request.query?.id, 60);
    const [found, sold, config] = await Promise.all([
      /^[\w-]+$/.test(id) ? db(`gestion_jd_catalogo?id=eq.${enc(id)}&select=*`) : [],
      soldUnitIds(),
      agencyConfig(),
    ]);
    const host = text(request.headers?.["x-forwarded-host"] || request.headers?.host, 200);
    if (found?.length && !sold.has(id)) result = unitPage(found[0], config, /^[\w.:-]+$/.test(host) ? `https://${host}/u/${enc(id)}` : "");
    else result = page({ title: "Este auto ya no está publicado", description: "Mirá los demás autos en Mi JD.", content: goneBody("Este auto ya no está publicado", "Puede que se haya vendido. En Mi JD están todos los que tenemos hoy."), status: 404 });
  } catch (error) {
    console.error("[mi-jd] ver", error?.message);
    cache = "no-store";
    result = page({ title: "No pudimos abrir este auto", description: "", content: goneBody("No pudimos abrir este auto", "Probá de nuevo en un rato."), status: 502 });
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.setHeader("Cache-Control", cache);
  response.status(result.status).send(result.html);
}

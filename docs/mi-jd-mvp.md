# Mi JD — Plan del MVP

Plan del 2026-12-07 sobre `main` (d5fd3b4). La propuesta completa (app nativa, panel en
Next.js, Contabo, Club JD, etc.) queda como visión. Esto es lo mínimo para probar si los
clientes la usan, apoyado en lo que `gestion_jd` ya tiene.

## Qué se reutiliza

| Ya existe | Se usa para |
| --- | --- |
| `gestion_jd_clients` (DNI, celular, email, nacimiento) | Cuenta del cliente en Mi JD |
| `gestion_jd_operations` con `status = 'finalizada'` y `vehicle_id` | Saber qué auto es de quién ("Mi garage") |
| `gestion_jd_vehicles` (patente, VIN, km, crédito) | Ficha del auto |
| `vehicle_documents` + bucket `vehicle-files` | Documentación visible al cliente |
| `gestion_jd_lista_precios` (`is_public`, `photo_url`, precios) | Catálogo |
| `commercial_alerts` + escalera 7d / 30d / 6m / 12m en `commercialAlertsService` | Automatizaciones |
| Cron `/api/daily` + resumen por Telegram | Disparo diario y aviso a la agencia |
| PWA (manifest, `sw.js`, `installPrompt`) | Base de la app del cliente |
| `jspdf` + `src/pdf/common.ts` | PDF de la libreta del auto |
| `OperacionFinalizadaPage` | Punto del protocolo de entrega |

## Fase 0 — Seguridad (bloqueante)

Hoy el CRM no tiene seguridad real a nivel de datos:

- El login es `admin` / `2025` validado en el navegador ([auth.ts](../src/lib/auth.ts)) y solo guarda `auth = ok` en `localStorage`.
- Todas las tablas usan la anon key con políticas `using (true)` o `app_source = 'gestion_jd'`, que no restringen nada.
- Los buckets `vehicle-files` y `gestion-jd-documentos` son **públicos**, y ahí están las fotos de DNI y los boletos.

Esto ya es un riesgo hoy: la anon key viaja en el bundle de `gestion-jd.vercel.app` y con
ella se puede leer la base entera. Con una app para clientes deja de ser teórico: cada
cliente tendría la key y la URL en su celular. **No se publica Mi JD sin esta fase.**

1. **Supabase Auth para el personal.** Tabla `gestion_jd_staff (user_id, nombre, rol: 'admin' | 'vendedor')`. Reemplazar `auth.ts` por `supabase.auth.signInWithPassword` y crear un usuario por persona. De paso queda resuelto "permisos de administradores y vendedores".
2. **RLS por rol.** Función `is_staff()` (existe en `gestion_jd_staff`). Personal: acceso total como hoy. Cliente: solo sus filas (ver Fase 1). Anónimo: solo la vista pública del catálogo.
3. **Buckets privados** + `createSignedUrl` en lugar de `getPublicUrl` (3 servicios: `filesService`, `documentsService`, `dniScanService`). Los links ya guardados en `file_url` se regeneran desde el `storage_path`.
4. **Endpoints `api/*`**: verificar el JWT de Supabase en `ai-assistant`, `workspace-assistant`, `datero-ai`, `dni-scan`, `boleto-scan` y `sheets-sync`, que hoy no piden ninguna credencial (cualquiera puede llamarlos y gastar la key de IA). `/api/daily` sigue con `CRON_SECRET` y `lead-intake` con la suya.

Estimación: 2–3 días. Riesgo: romper pantallas que asumen acceso libre. Probar todo el flujo de venta completo antes de deployar.

## Fase 1 — Datos y CRM

### Migración `2026xxxx_mi_jd.sql`

```sql
-- Cuenta del cliente
alter table gestion_jd_clients
  add column auth_user_id uuid unique references auth.users(id),
  add column activation_code_hash text,
  add column activation_expires_at timestamptz,
  add column app_activated_at timestamptz;

-- Libreta del auto (services, reparaciones, km)
create table gestion_jd_service_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references gestion_jd_vehicles(id) on delete cascade,
  client_id uuid references gestion_jd_clients(id),       -- null = cargado por la agencia antes de entregar
  fecha date not null,
  kilometros integer,
  tipo text not null,          -- service | reparacion | cubiertas | bateria | vtv | km | otro
  descripcion text,
  taller text,
  costo numeric,
  storage_path text,           -- comprobante
  source text not null default 'agencia',  -- agencia | cliente
  created_at timestamptz not null default now()
);

-- Qué documentos ve el cliente
alter table vehicle_documents add column visible_cliente boolean not null default false;

-- Solicitudes del cliente: postventa, reclamo, tasación, consulta por una unidad
create table gestion_jd_client_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references gestion_jd_clients(id),
  vehicle_id uuid references gestion_jd_vehicles(id),         -- su auto (postventa / tasación)
  price_list_id uuid references gestion_jd_lista_precios(id), -- unidad del catálogo
  tipo text not null,          -- postventa | reclamo | tasacion | consulta_unidad
  estado text not null default 'nueva',  -- nueva | en_curso | resuelta | descartada
  mensaje text,
  kilometros integer,
  fotos text[] not null default '{}',
  respuesta text,              -- lo que ve el cliente
  notas_internas text,
  asignado_a uuid references gestion_jd_staff(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Favoritos (base para el aviso de baja de precio)
create table gestion_jd_favorites (
  client_id uuid not null references gestion_jd_clients(id) on delete cascade,
  price_list_id uuid not null references gestion_jd_lista_precios(id) on delete cascade,
  precio_al_guardar numeric,
  created_at timestamptz not null default now(),
  primary key (client_id, price_list_id)
);

-- Alertas que no dependen de un auto (ya estaba como deuda en propuestas-postventa-ventas.md)
alter table commercial_alerts add column client_id uuid references gestion_jd_clients(id);

-- Catálogo público: solo columnas para mostrar, sin control_mark ni datos internos
create view gestion_jd_catalogo as
  select id, brand, unit, year_label, km_label, version, color, fuel, gearbox,
         cash_price, list_price, currency, photo_url, sort_order
  from gestion_jd_lista_precios where is_public;
```

RLS del cliente: `auth.uid() = gestion_jd_clients.auth_user_id`, y por extensión sus
operaciones finalizadas, los autos de esas operaciones, sus `service_records`, los
`vehicle_documents` con `visible_cliente`, sus solicitudes y sus favoritos. El cliente
puede insertar `service_records` (con `source = 'cliente'`), solicitudes y favoritos; nada más.

### Pantallas del CRM

1. **Operación finalizada → bloque "Entregar Mi JD"** (paso 1–3 del protocolo). Genera el código de activación (6 dígitos, vence en 30 días; se guarda el hash), muestra un QR con `https://mi.<dominio>/activar?c=<código>` y un botón de WhatsApp con el mensaje de bienvenida y el link. Si el cliente no quiere instalarla, se sigue sin bloquear la entrega.
2. **Ficha del cliente → sección "Mi JD"**: estado (sin código / pendiente / activo desde X), regenerar código, último ingreso.
3. **Ficha del auto → pestaña "Libreta"**: alta de services y reparaciones (incluye el mantenimiento previo a la entrega) y un switch "Visible para el cliente" en cada documento.
4. **Nueva página `/solicitudes`**: bandeja única con filtros por tipo y estado, asignar, responder (la respuesta la ve el cliente) y botón de WhatsApp. Se suma a `TodayPanel` y al resumen diario de Telegram ("3 tasaciones nuevas").
5. **Seguimientos**: tipos nuevos (ver Fase 3). Antes, pasar `alertTypeLabel` a un mapa único en `types/commercialAlerts` (está duplicado en dos páginas).

Estimación: 3–4 días.

## Fase 2 — App del cliente (PWA)

**Dónde vive:** carpeta `mi-jd/` en este mismo repo, con su propio `package.json`, Vite y
manifest, deployada como **segundo proyecto de Vercel** en un subdominio (`mi.<dominio>`).
Comparte el proyecto de Supabase. Así el CRM y la app no mezclan bundles, manifest ni
service worker, y el cliente nunca descarga código del panel.

**Activación y login:**

- `/activar`: DNI + código (viene precargado desde el QR) + contraseña nueva. Llama a `api/mi-activar` (en el proyecto `mi-jd`, con la service role key del lado servidor). El endpoint valida el hash y la vigencia, crea el usuario de Supabase Auth y lo vincula en `auth_user_id`.
- Muchos clientes no tienen email, así que el usuario se crea con un email interno derivado del DNI (`<dni>@clientes.mijd.invalid`). Login: DNI + contraseña.
- "Olvidé mi contraseña": la agencia regenera el código desde la ficha del cliente. Para el MVP alcanza.

**Pantallas:**

| Pantalla | Contenido |
| --- | --- |
| Inicio | Su auto (o selector si tiene varios), próximo vencimiento, solicitudes abiertas, botón de WhatsApp a la agencia |
| Mi auto | Datos, **libreta** (cronología de services y km), cargar service o km con foto del comprobante, **descargar PDF de la libreta**, documentos visibles |
| Recordatorios | Lista calculada (ver abajo). Sin notificaciones en el MVP: se ven al abrir la app y llegan por WhatsApp |
| Catálogo | Vista `gestion_jd_catalogo` con fotos, precio y filtro por marca. Detalle con "Me interesa" (crea una solicitud `consulta_unidad`) y favorito |
| Favoritos | Lista con el precio al guardar y el actual (si bajó, se marca) |
| Tasación | Km, fotos y comentario → solicitud `tasacion`; muestra el estado y la respuesta |
| Postventa | Nueva consulta o reclamo, historial con estado y respuesta |
| Sucursales | Estático: dirección, mapa, horarios, teléfonos |

**Recordatorios:** se calculan en el cliente a partir del último registro de cada tipo en
la libreta y reglas fijas en código (por ejemplo, service cada 10.000 km o 12 meses; los
valores los define la agencia). Sin tabla nueva hasta que haga falta personalizarlos por
auto. La VTV la carga la agencia como fecha, porque depende del año y la jurisdicción.

Estimación: 5–7 días.

## Fase 3 — Automatizaciones

Se suman a la escalera que ya existe en `commercialAlertsService` y `/api/daily`. En el MVP
siguen funcionando como hoy: el sistema crea el seguimiento con el mensaje armado y el
vendedor lo envía con un clic por `wa.me`. Con el volumen de una agencia es manejable y no
depende de la aprobación de Meta.

| Momento | Estado | Cambio |
| --- | --- | --- |
| Entrega | Nuevo | Mensaje de bienvenida con el link de Mi JD (botón en Operación finalizada) |
| 7 días | Existe | Agregar link a Mi JD en el mensaje |
| 30 días | Existe | — |
| Cada 90 días | Nuevo | `km_update`: "¿cuántos km tiene?" con link a la libreta. Se omite si el cliente cargó km en ese período |
| Próximo service | Nuevo | `service_due`: calculado con la misma regla de los recordatorios. Reemplaza al fijo de 6 meses cuando hay datos en la libreta |
| 12 meses | Existe | Ofrecer tasación con link a la pantalla de tasación |
| 18 meses | Nuevo | `renewal_18_months`: propuesta de renovación |
| Baja de precio | Nuevo | Al bajar `cash_price` o `list_price` en la lista, un seguimiento por cada cliente con esa unidad en favoritos |
| Nuevo ingreso | Fase 2 del producto | Necesita guardar preferencias del cliente |

Estimación: 2 días.

## Piloto

Activarlo durante 3–4 semanas con todas las entregas reales y medir:

- **Activación:** clientes activados sobre autos entregados (objetivo razonable: más del 50%).
- **Retención:** activados que vuelven a abrir la app después de 30 días.
- **Negocio:** tasaciones y consultas por unidad que llegan desde la app.

Si la activación es baja, el problema está en el protocolo de entrega, no en el software:
conviene revisarlo con los vendedores antes de sumar funciones.

## Fuera del MVP

App nativa (Expo) y notificaciones push · WhatsApp Cloud API con envío automático ·
envíos masivos y segmentados · estadísticas de instalaciones · beneficios y Club JD ·
referidos · "Cuánto vale mi auto" con valor periódico · simulador de recambio · Mis gastos ·
avisos de nuevo ingreso por preferencias · n8n.

El orden sugerido para después del piloto: WhatsApp Cloud API (automatiza lo que hoy es un
clic) → push web → tasación orientativa + simulador de recambio.

## Total y decisiones pendientes

**Total estimado:** 12–16 días de desarrollo (Fase 0: 2–3, Fase 1: 3–4, Fase 2: 5–7, Fase 3: 2).

Para arrancar hace falta definir con la agencia:

1. **Dominio** de la app (`mi.<dominio de la agencia>`).
2. **Quién atiende** la bandeja de solicitudes y en qué plazo.
3. **Reglas de service** por defecto (km y meses) y si varían por marca.
4. **Qué precio** se muestra en el catálogo: contado, lista o ambos.
5. **Usuarios del personal** (nombre y rol) para la Fase 0.

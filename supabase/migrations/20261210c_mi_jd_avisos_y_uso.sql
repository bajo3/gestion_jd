-- Mi JD: avisos al cliente (baja de precio de un favorito y busquedas guardadas), fallas de la
-- app y uso de la app para el CRM. Solo agrega columnas y tablas: no cambia datos existentes.
-- La app y la API funcionan sin esta migracion (sin estas funciones).

-- 1. Ultimo precio del que se aviso al cliente (asi no se repite el mismo aviso).
alter table public.gestion_jd_favorites add column if not exists precio_avisado numeric;

-- 2. "Avisame cuando entre una Hilux": texto y marca de la busqueda; avisado_hasta = hasta
--    cuando ya se revisaron las unidades nuevas.
create table if not exists public.gestion_jd_saved_searches (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.gestion_jd_clients(id) on delete cascade,
  texto text not null default '',
  marca text not null default '',
  avisado_hasta timestamptz not null default now(),
  avisos integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists gestion_jd_saved_searches_client on public.gestion_jd_saved_searches (client_id);

-- 3. Fallas de la app (las manda la app sola). La misma falla suma "veces" en vez de repetirse.
create table if not exists public.gestion_jd_app_errors (
  id uuid primary key default gen_random_uuid(),
  huella text not null unique,
  mensaje text not null,
  detalle text,
  pantalla text,
  fatal boolean not null default false,
  plataforma text,
  sistema text,
  modelo text,
  version_app text,
  client_id uuid references public.gestion_jd_clients(id) on delete set null,
  veces integer not null default 1,
  resuelta boolean not null default false,
  created_at timestamptz not null default now(),
  last_at timestamptz not null default now()
);

-- 4. Uso de la app: pantallas, unidades vistas, busquedas, WhatsApp. Sin datos personales
--    mas alla del cliente.
create table if not exists public.gestion_jd_app_events (
  id bigint generated always as identity primary key,
  client_id uuid references public.gestion_jd_clients(id) on delete cascade,
  evento text not null,
  ref text,
  plataforma text,
  created_at timestamptz not null default now()
);
create index if not exists gestion_jd_app_events_created on public.gestion_jd_app_events (created_at desc);
create index if not exists gestion_jd_app_events_client on public.gestion_jd_app_events (client_id, created_at desc);

-- Permisos: la app escribe por la API (service role). El CRM lee con su token. Si la base sigue
-- abierta (sin 20261210_close_crm), el CRM todavia usa la anon key y se le deja igual que al resto.
do $$
declare
  t text;
  roles text := 'authenticated';
begin
  if exists (
    select 1 from pg_policy
    where polrelid = 'public.gestion_jd_client_requests'::regclass
      and ((select oid from pg_roles where rolname = 'anon') = any (polroles) or 0::oid = any (polroles))
  ) then
    roles := 'anon, authenticated';
  end if;

  foreach t in array array['gestion_jd_saved_searches', 'gestion_jd_app_errors', 'gestion_jd_app_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "crm acceso total" on public.%I', t);
    execute format('create policy "crm acceso total" on public.%I for all to %s using (true) with check (true)', t, roles);
  end loop;
end
$$;

notify pgrst, 'reload schema';

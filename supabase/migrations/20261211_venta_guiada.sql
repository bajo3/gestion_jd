-- Venta guiada: cada venta (o reserva) de un auto abre un proceso con pasos que se van tildando
-- (seña, datos del comprador, pago, documentacion, boleto, 08, cobro, transferencia, entrega,
-- postventa). Los pasos de cada proceso se copian de la plantilla al crearlo, asi cambiar la
-- plantilla no altera ventas ya empezadas.
-- La plantilla se edita en el CRM (Ventas en curso > Pasos de la venta) y vive en
-- gestion_jd_crm_config (id = 'venta_guiada'). Sin esa fila el CRM usa los pasos por defecto.
-- Solo agrega tablas: no borra ni cambia datos existentes.

create extension if not exists "pgcrypto";

create table if not exists public.gestion_jd_sale_processes (
  id uuid primary key default gen_random_uuid(),
  app_source text not null default 'gestion_jd' check (app_source = 'gestion_jd'),
  vehicle_id uuid not null,
  client_id uuid,
  operation_id uuid,
  status text not null default 'en_curso' check (status in ('en_curso', 'completada', 'cancelada')),
  steps jsonb not null default '[]'::jsonb,
  notes text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Un solo proceso abierto por auto.
create unique index if not exists gestion_jd_sale_processes_open_vehicle_idx
  on public.gestion_jd_sale_processes (vehicle_id) where status = 'en_curso';
create index if not exists gestion_jd_sale_processes_status_idx
  on public.gestion_jd_sale_processes (app_source, status, updated_at desc);

create table if not exists public.gestion_jd_crm_config (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists gestion_jd_sale_processes_set_updated_at on public.gestion_jd_sale_processes;
create trigger gestion_jd_sale_processes_set_updated_at before update on public.gestion_jd_sale_processes
  for each row execute procedure public.set_updated_at();

drop trigger if exists gestion_jd_crm_config_set_updated_at on public.gestion_jd_crm_config;
create trigger gestion_jd_crm_config_set_updated_at before update on public.gestion_jd_crm_config
  for each row execute procedure public.set_updated_at();

-- Mismo acceso que el resto del CRM hoy. Si ya se aplico 20261210_close_crm.sql, se cierran
-- igual que las demas (solo el token del CRM).
alter table public.gestion_jd_sale_processes enable row level security;
alter table public.gestion_jd_crm_config enable row level security;

drop policy if exists "allow gestion_jd sale processes" on public.gestion_jd_sale_processes;
drop policy if exists "crm acceso total" on public.gestion_jd_sale_processes;
drop policy if exists "allow gestion_jd crm config" on public.gestion_jd_crm_config;
drop policy if exists "crm acceso total" on public.gestion_jd_crm_config;

do $$
declare
  cerrada boolean;
begin
  -- La base esta cerrada si las tablas del CRM ya tienen la politica del token.
  select exists (
    select 1 from pg_policy
    where polrelid = to_regclass('public.gestion_jd_vehicles') and polname = 'crm acceso total'
  ) into cerrada;

  if cerrada then
    create policy "crm acceso total" on public.gestion_jd_sale_processes
      for all to authenticated using (app_source = 'gestion_jd') with check (app_source = 'gestion_jd');
    create policy "crm acceso total" on public.gestion_jd_crm_config
      for all to authenticated using (true) with check (true);
  else
    create policy "allow gestion_jd sale processes" on public.gestion_jd_sale_processes
      for all using (app_source = 'gestion_jd') with check (app_source = 'gestion_jd');
    create policy "allow gestion_jd crm config" on public.gestion_jd_crm_config
      for all using (true) with check (true);
  end if;
end
$$;

notify pgrst, 'reload schema';

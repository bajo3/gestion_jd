-- CRM: oportunidades (de lead a venta) y tareas con fecha (proxima accion por cliente).
-- Las oportunidades se cuelgan del lead de meli_leads por lead_key, sin tocar esa tabla (la
-- escriben tambien procesos externos). Al mover una oportunidad de etapa, el CRM actualiza el
-- estado del lead con las mismas etiquetas de siempre.
-- Solo agrega tablas: no borra ni cambia datos existentes.

create extension if not exists "pgcrypto";

create table if not exists public.gestion_jd_opportunities (
  id uuid primary key default gen_random_uuid(),
  app_source text not null default 'gestion_jd' check (app_source = 'gestion_jd'),
  lead_key text,
  client_id uuid,
  vehicle_id uuid,
  name text not null default '',
  phone text not null default '',
  interest text not null default '',
  source text not null default '',
  stage text not null default 'nuevo'
    check (stage in ('nuevo', 'contactado', 'interesado', 'test_drive', 'negociacion', 'reserva', 'ganado', 'perdido')),
  value numeric,
  lost_reason text,
  notes text,
  stage_changed_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists gestion_jd_opportunities_lead_idx
  on public.gestion_jd_opportunities (lead_key) where lead_key is not null;
create index if not exists gestion_jd_opportunities_stage_idx
  on public.gestion_jd_opportunities (app_source, stage, updated_at desc);

create table if not exists public.gestion_jd_tasks (
  id uuid primary key default gen_random_uuid(),
  app_source text not null default 'gestion_jd' check (app_source = 'gestion_jd'),
  title text not null,
  kind text not null default 'otro' check (kind in ('llamar', 'whatsapp', 'visita', 'test_drive', 'otro')),
  due_date date,
  done_at timestamptz,
  opportunity_id uuid references public.gestion_jd_opportunities (id) on delete cascade,
  client_id uuid,
  vehicle_id uuid,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists gestion_jd_tasks_open_idx
  on public.gestion_jd_tasks (app_source, done_at, due_date);
create index if not exists gestion_jd_tasks_opportunity_idx
  on public.gestion_jd_tasks (opportunity_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists gestion_jd_opportunities_set_updated_at on public.gestion_jd_opportunities;
create trigger gestion_jd_opportunities_set_updated_at before update on public.gestion_jd_opportunities
  for each row execute procedure public.set_updated_at();

drop trigger if exists gestion_jd_tasks_set_updated_at on public.gestion_jd_tasks;
create trigger gestion_jd_tasks_set_updated_at before update on public.gestion_jd_tasks
  for each row execute procedure public.set_updated_at();

alter table public.gestion_jd_opportunities enable row level security;
alter table public.gestion_jd_tasks enable row level security;

do $$
declare
  t text;
  p record;
  cerrada boolean;
begin
  select exists (
    select 1 from pg_policy
    where polrelid = to_regclass('public.gestion_jd_vehicles') and polname = 'crm acceso total'
  ) into cerrada;

  foreach t in array array['gestion_jd_opportunities', 'gestion_jd_tasks'] loop
    for p in select polname from pg_policy where polrelid = ('public.' || t)::regclass loop
      execute format('drop policy %I on public.%I', p.polname, t);
    end loop;
    if cerrada then
      execute format(
        'create policy "crm acceso total" on public.%I for all to authenticated using (app_source = ''gestion_jd'') with check (app_source = ''gestion_jd'')',
        t
      );
    else
      execute format(
        'create policy %I on public.%I for all using (app_source = ''gestion_jd'') with check (app_source = ''gestion_jd'')',
        'allow ' || t, t
      );
    end if;
  end loop;
end
$$;

notify pgrst, 'reload schema';

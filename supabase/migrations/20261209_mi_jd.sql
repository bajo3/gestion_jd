-- Mi JD (app para clientes), Fase 1: datos.
--
-- El CRM sigue con la base abierta a la anon key (ver 20261207c_reopen_crm.sql). Por eso la app
-- del cliente NO usa la anon key: todo pasa por los endpoints mi-jd/api/* con la service role.
-- Lo unico que no puede quedar abierto son las credenciales del cliente: van en
-- gestion_jd_client_accounts, con RLS y sin politicas (solo la service role la lee).
-- El CRM genera el codigo de activacion con la RPC mi_jd_issue_activation.

create extension if not exists pgcrypto with schema extensions;

-- Cuenta del cliente ---------------------------------------------------------------------------
create table if not exists public.gestion_jd_client_accounts (
  client_id uuid primary key references public.gestion_jd_clients(id) on delete cascade,
  password_hash text,
  activation_code_hash text,
  activation_expires_at timestamptz,
  activated_at timestamptz,
  last_login_at timestamptz,
  session_version integer not null default 1,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.gestion_jd_client_accounts add column if not exists failed_attempts integer not null default 0;
alter table public.gestion_jd_client_accounts add column if not exists locked_until timestamptz;
alter table public.gestion_jd_client_accounts enable row level security;
-- Sin politicas a proposito.

-- Codigo de 6 digitos, vence en 30 dias. Devuelve el codigo en claro una sola vez.
-- Regenerarlo invalida las sesiones abiertas (session_version) y sirve de "olvide mi contrasena".
create or replace function public.mi_jd_issue_activation(p_client_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_code text;
  v_expires timestamptz := now() + interval '30 days';
  v_bytes bytea := extensions.gen_random_bytes(4);
begin
  if not exists (select 1 from public.gestion_jd_clients where id = p_client_id) then
    raise exception 'El cliente no existe';
  end if;
  v_code := lpad(((get_byte(v_bytes, 0)::bigint << 24 | get_byte(v_bytes, 1) << 16 | get_byte(v_bytes, 2) << 8 | get_byte(v_bytes, 3)) % 1000000)::text, 6, '0');

  insert into public.gestion_jd_client_accounts (client_id, activation_code_hash, activation_expires_at)
  values (p_client_id, encode(extensions.digest(p_client_id::text || ':' || v_code, 'sha256'), 'hex'), v_expires)
  on conflict (client_id) do update set
    activation_code_hash = excluded.activation_code_hash,
    activation_expires_at = excluded.activation_expires_at,
    session_version = public.gestion_jd_client_accounts.session_version + 1,
    failed_attempts = 0,
    locked_until = null,
    updated_at = now();

  return query select v_code, v_expires;
end;
$$;

-- Estado para la ficha del cliente, sin exponer hashes.
create or replace function public.mi_jd_account_status(p_client_ids uuid[])
returns table (client_id uuid, activated_at timestamptz, last_login_at timestamptz, activation_expires_at timestamptz, code_pending boolean)
language sql
security definer
set search_path = public
as $$
  select a.client_id, a.activated_at, a.last_login_at, a.activation_expires_at,
         (a.activation_code_hash is not null and a.activation_expires_at > now()) as code_pending
  from public.gestion_jd_client_accounts a
  where a.client_id = any(p_client_ids);
$$;

revoke all on function public.mi_jd_issue_activation(uuid) from public;
revoke all on function public.mi_jd_account_status(uuid[]) from public;
grant execute on function public.mi_jd_issue_activation(uuid) to anon, authenticated, service_role;
grant execute on function public.mi_jd_account_status(uuid[]) to anon, authenticated, service_role;

-- Celulares del cliente para notificaciones push (Expo). Sin politicas: solo la service role.
create table if not exists public.gestion_jd_client_push_tokens (
  token text primary key,
  client_id uuid not null references public.gestion_jd_clients(id) on delete cascade,
  platform text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gestion_jd_client_push_tokens_client_idx on public.gestion_jd_client_push_tokens (client_id);
alter table public.gestion_jd_client_push_tokens enable row level security;

-- Libreta del auto -----------------------------------------------------------------------------
create table if not exists public.gestion_jd_service_records (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.gestion_jd_vehicles(id) on delete cascade,
  client_id uuid references public.gestion_jd_clients(id) on delete set null,
  fecha date not null default current_date,
  kilometros integer check (kilometros is null or kilometros >= 0),
  tipo text not null default 'service'
    check (tipo in ('service', 'reparacion', 'cubiertas', 'bateria', 'vtv', 'km', 'otro')),
  descripcion text,
  taller text,
  costo numeric,
  storage_path text,
  vencimiento date, -- p. ej. proxima VTV
  source text not null default 'agencia' check (source in ('agencia', 'cliente')),
  created_at timestamptz not null default now()
);
create index if not exists gestion_jd_service_records_vehicle_idx
  on public.gestion_jd_service_records (vehicle_id, fecha desc);

-- Documentos que ve el cliente
alter table public.vehicle_documents add column if not exists visible_cliente boolean not null default false;

-- Solicitudes del cliente ----------------------------------------------------------------------
create table if not exists public.gestion_jd_client_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.gestion_jd_clients(id) on delete cascade,
  vehicle_id uuid references public.gestion_jd_vehicles(id) on delete set null,
  price_list_id uuid references public.gestion_jd_lista_precios(id) on delete set null,
  tipo text not null check (tipo in ('postventa', 'reclamo', 'tasacion', 'consulta_unidad')),
  estado text not null default 'nueva' check (estado in ('nueva', 'en_curso', 'resuelta', 'descartada')),
  mensaje text,
  kilometros integer,
  fotos text[] not null default '{}',
  respuesta text,
  notas_internas text,
  asignado_a text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists gestion_jd_client_requests_estado_idx
  on public.gestion_jd_client_requests (estado, created_at desc);
create index if not exists gestion_jd_client_requests_client_idx
  on public.gestion_jd_client_requests (client_id, created_at desc);

-- Favoritos ------------------------------------------------------------------------------------
create table if not exists public.gestion_jd_favorites (
  client_id uuid not null references public.gestion_jd_clients(id) on delete cascade,
  price_list_id uuid not null references public.gestion_jd_lista_precios(id) on delete cascade,
  precio_al_guardar numeric,
  created_at timestamptz not null default now(),
  primary key (client_id, price_list_id)
);

-- Seguimientos que no dependen de un auto
alter table public.commercial_alerts add column if not exists client_id uuid references public.gestion_jd_clients(id) on delete set null;

-- Catalogo publico: solo columnas para mostrar
create or replace view public.gestion_jd_catalogo as
  select id, brand, unit, year_label, km_label, version, color, fuel, gearbox,
         cash_price, list_price, currency, photo_url, sort_order
  from public.gestion_jd_lista_precios
  where is_public;

-- updated_at
create or replace function public.mi_jd_touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
drop trigger if exists mi_jd_client_requests_touch on public.gestion_jd_client_requests;
create trigger mi_jd_client_requests_touch before update on public.gestion_jd_client_requests
  for each row execute function public.mi_jd_touch_updated_at();

-- RLS: mismas reglas abiertas que el resto del CRM (el CRM usa la anon key).
alter table public.gestion_jd_service_records enable row level security;
alter table public.gestion_jd_client_requests enable row level security;
alter table public.gestion_jd_favorites enable row level security;
drop policy if exists "allow gestion_jd service records" on public.gestion_jd_service_records;
create policy "allow gestion_jd service records" on public.gestion_jd_service_records for all using (true) with check (true);
drop policy if exists "allow gestion_jd client requests" on public.gestion_jd_client_requests;
create policy "allow gestion_jd client requests" on public.gestion_jd_client_requests for all using (true) with check (true);
drop policy if exists "allow gestion_jd favorites" on public.gestion_jd_favorites;
create policy "allow gestion_jd favorites" on public.gestion_jd_favorites for all using (true) with check (true);

-- Baja de precio de una unidad en favoritos: un seguimiento por cliente (Fase 3 de Mi JD).
-- Solo si baja el precio que se muestra (contado o, si no hay, lista) respecto del anterior.
create or replace function public.mi_jd_price_drop_alerts() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old numeric := coalesce(old.cash_price, old.list_price);
  v_new numeric := coalesce(new.cash_price, new.list_price);
  v_unit text := trim(concat_ws(' ', new.brand, new.unit, new.year_label));
begin
  if v_old is null or v_new is null or v_new >= v_old or not new.is_public then
    return new;
  end if;
  insert into public.commercial_alerts (client_id, client_name, client_phone, alert_type, alert_date, status, message_template, notes)
  select c.id, c.nombre, coalesce(nullif(c.celular, ''), c.telefono), 'price_drop', current_date, 'pending',
         'Hola {client_name}, ¿cómo estás? Te escribo de Jesús Díaz Automotores. El ' || v_unit
           || ' que guardaste en Mi JD bajó de precio: ahora está ' || new.currency || ' ' || replace(to_char(v_new, 'FM999G999G999'), ',', '.') || '. ¿Querés verlo?',
         'Unidad: ' || v_unit || ' · antes ' || replace(to_char(v_old, 'FM999G999G999'), ',', '.')
  from public.gestion_jd_favorites f
  join public.gestion_jd_clients c on c.id = f.client_id
  where f.price_list_id = new.id
    and coalesce(nullif(c.celular, ''), c.telefono, '') <> ''
    and not exists (
      select 1 from public.commercial_alerts a
      where a.client_id = c.id and a.alert_type = 'price_drop' and a.status in ('pending', 'postponed')
        and a.notes like 'Unidad: ' || v_unit || '%'
    );
  return new;
end;
$$;
drop trigger if exists mi_jd_price_drop on public.gestion_jd_lista_precios;
create trigger mi_jd_price_drop after update of cash_price, list_price on public.gestion_jd_lista_precios
  for each row execute function public.mi_jd_price_drop_alerts();

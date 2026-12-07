-- Fase 0 de Mi JD, parte 1: personal del CRM (registro + aprobacion por un admin).
--
-- Se puede aplicar con el CRM viejo en produccion: solo crea la tabla del personal y sus reglas,
-- no cambia el acceso a ninguna otra tabla (eso lo hace 20261207b_lock_crm.sql).
--
-- Flujo: la persona se registra desde el CRM (/api/register crea el usuario de Auth ya
-- confirmado y su fila aca con activo = false). Un admin la habilita y le da rol en Usuarios.

create table if not exists public.gestion_jd_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  email text not null default '',
  rol text not null default 'vendedor' check (rol in ('admin', 'vendedor')),
  activo boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.gestion_jd_staff enable row level security;

-- security definer: leen gestion_jd_staff sin pasar por su propia RLS (evita recursion).
create or replace function public.gestion_jd_is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gestion_jd_staff s
    where s.user_id = auth.uid() and s.activo
  );
$$;

create or replace function public.gestion_jd_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.gestion_jd_staff s
    where s.user_id = auth.uid() and s.activo and s.rol = 'admin'
  );
$$;

revoke all on function public.gestion_jd_is_staff() from public, anon;
revoke all on function public.gestion_jd_is_admin() from public, anon;
grant execute on function public.gestion_jd_is_staff() to authenticated;
grant execute on function public.gestion_jd_is_admin() to authenticated;

-- Cada uno ve su propia fila (para saber si esta pendiente); el personal habilitado ve a todos.
drop policy if exists "staff lee staff" on public.gestion_jd_staff;
create policy "staff lee staff" on public.gestion_jd_staff
  for select to authenticated
  using (user_id = auth.uid() or public.gestion_jd_is_staff());

-- Solo un admin habilita, cambia rol o borra. Las altas las hace /api/register (service role).
drop policy if exists "admin modifica staff" on public.gestion_jd_staff;
create policy "admin modifica staff" on public.gestion_jd_staff
  for update to authenticated
  using (public.gestion_jd_is_admin())
  with check (public.gestion_jd_is_admin());

drop policy if exists "admin borra staff" on public.gestion_jd_staff;
create policy "admin borra staff" on public.gestion_jd_staff
  for delete to authenticated
  using (public.gestion_jd_is_admin() and user_id <> auth.uid());

-- Primer admin: despues de registrarse desde el CRM, correr a mano
-- update public.gestion_jd_staff set rol = 'admin', activo = true where email = '...';

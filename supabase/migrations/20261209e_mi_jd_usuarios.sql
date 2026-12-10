-- Mi JD: gestion de usuarios desde el CRM (MI-JD > Clientes).
-- - Suspender o reactivar el acceso de un cliente (suspender cierra sus sesiones y le saca los avisos).
-- - Cerrar la sesion en todos sus celulares sin cambiar la contrasena.
-- - Destrabar el bloqueo por intentos fallidos.
-- - Detalle de la cuenta para el CRM (sin hashes): bloqueo, intentos y celulares con avisos.
-- gestion_jd_client_accounts sigue sin politicas: el CRM solo la toca con estas funciones.
-- Solo agrega: no borra ni cambia datos existentes.

alter table public.gestion_jd_client_accounts add column if not exists blocked_at timestamptz;

create or replace function public.mi_jd_account_details(p_client_ids uuid[])
returns table (
  client_id uuid,
  activated_at timestamptz,
  last_login_at timestamptz,
  activation_expires_at timestamptz,
  code_pending boolean,
  blocked_at timestamptz,
  failed_attempts integer,
  locked_until timestamptz,
  devices integer
)
language sql
security definer
set search_path = public
as $$
  select a.client_id, a.activated_at, a.last_login_at, a.activation_expires_at,
         (a.activation_code_hash is not null and a.activation_expires_at > now()) as code_pending,
         a.blocked_at, a.failed_attempts, a.locked_until,
         (select count(*)::integer from public.gestion_jd_client_push_tokens t where t.client_id = a.client_id) as devices
  from public.gestion_jd_client_accounts a
  where a.client_id = any(p_client_ids);
$$;

create or replace function public.mi_jd_set_blocked(p_client_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.gestion_jd_client_accounts set
    blocked_at = case when p_blocked then coalesce(blocked_at, now()) else null end,
    session_version = case when p_blocked then session_version + 1 else session_version end,
    updated_at = now()
  where client_id = p_client_id;
  if not found then
    raise exception 'El cliente no tiene cuenta de Mi JD';
  end if;
  if p_blocked then
    delete from public.gestion_jd_client_push_tokens where client_id = p_client_id;
  end if;
end;
$$;

create or replace function public.mi_jd_close_sessions(p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.gestion_jd_client_accounts
    set session_version = session_version + 1, updated_at = now()
  where client_id = p_client_id;
  if not found then
    raise exception 'El cliente no tiene cuenta de Mi JD';
  end if;
  delete from public.gestion_jd_client_push_tokens where client_id = p_client_id;
end;
$$;

create or replace function public.mi_jd_unlock(p_client_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.gestion_jd_client_accounts
    set failed_attempts = 0, locked_until = null, updated_at = now()
  where client_id = p_client_id;
$$;

revoke all on function public.mi_jd_account_details(uuid[]) from public;
revoke all on function public.mi_jd_set_blocked(uuid, boolean) from public;
revoke all on function public.mi_jd_close_sessions(uuid) from public;
revoke all on function public.mi_jd_unlock(uuid) from public;
grant execute on function public.mi_jd_account_details(uuid[]) to anon, authenticated, service_role;
grant execute on function public.mi_jd_set_blocked(uuid, boolean) to anon, authenticated, service_role;
grant execute on function public.mi_jd_close_sessions(uuid) to anon, authenticated, service_role;
grant execute on function public.mi_jd_unlock(uuid) to anon, authenticated, service_role;

notify pgrst, 'reload schema';

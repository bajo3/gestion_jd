-- Cierra la base del CRM a la anon key sin cambiar el login (admin / clave de siempre).
--
-- El CRM ahora entra por /api/crm-login, que firma un token de Supabase con rol
-- "authenticated" (api/_crm/session.js). Con este cambio las tablas del CRM y de Mi JD solo
-- atienden a ese token o a la service role (endpoints de Vercel). La anon key, que viaja en la
-- pagina, deja de servir para leer o escribir datos de clientes.
--
-- ORDEN (si no, el CRM queda sin acceso):
--   1. Cargar SUPABASE_JWT_SECRET en Vercel (el JWT_SECRET de la VPS) y deployar el CRM.
--   2. Entrar al CRM y comprobar que anda (cada uno vuelve a ingresar una vez).
--   3. Aplicar esta migracion.
-- Para volver atras: aplicar de nuevo 20261207c_reopen_crm.sql y 20261210_close_crm_rollback.sql.
--
-- La base es compartida con otras apps (catalogo web, meli-manager, JD-Auto): no toca vehicles,
-- vehicle_files, meli_*, analytics_events, vehicle_market_stock ni el bucket vehicle-files.

-- 1. Tablas: solo el CRM (token authenticated) -------------------------------------------------
do $$
declare
  t text;
  p record;
  cond text;
begin
  foreach t in array array[
    'commercial_alerts',
    'gestion_jd_clientes',
    'gestion_jd_clients',
    'gestion_jd_documentos',
    'gestion_jd_documents',
    'gestion_jd_lista_precios',
    'gestion_jd_operations',
    'gestion_jd_pendientes',
    'gestion_jd_vehicle_events',
    'gestion_jd_vehicles',
    'vehicle_documents',
    -- Venta guiada (20261211)
    'gestion_jd_sale_processes',
    'gestion_jd_crm_config',
    -- Oportunidades y tareas (20261211b)
    'gestion_jd_opportunities',
    'gestion_jd_tasks',
    -- Mi JD (la app usa la service role; el CRM, el token)
    'gestion_jd_service_records',
    'gestion_jd_client_requests',
    'gestion_jd_favorites',
    'gestion_jd_mi_config',
    'gestion_jd_saved_searches',
    'gestion_jd_app_errors',
    'gestion_jd_app_events'
  ]
  loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    for p in select polname from pg_policy where polrelid = ('public.' || t)::regclass loop
      execute format('drop policy %I on public.%I', p.polname, t);
    end loop;

    -- Mismo filtro que tenia la politica abierta (20261207c): solo filas de gestion_jd.
    cond := case
      when t <> 'commercial_alerts' and exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = t and column_name = 'app_source'
      ) then $c$app_source = 'gestion_jd'$c$
      else 'true'
    end;

    execute format(
      'create policy "crm acceso total" on public.%I for all to authenticated using (%s) with check (%s)',
      t, cond, cond
    );
  end loop;
end
$$;

-- Las unidades publicadas siguen visibles para cualquiera (catalogo web): solo lectura y solo
-- las marcadas como publicas. Son los mismos datos que muestra el catalogo.
do $$
begin
  if to_regclass('public.gestion_jd_lista_precios') is not null then
    create policy "catalogo publico" on public.gestion_jd_lista_precios
      for select to anon
      using (app_source = 'gestion_jd' and is_public);
  end if;
end
$$;

-- 2. Funciones: sin acceso anonimo ------------------------------------------------------------
-- Con la anon key se podia generar un codigo de Mi JD para cualquier cliente (y tomar su cuenta),
-- suspenderlo o cerrarle la sesion.
do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.gestion_jd_finalize_sale(uuid, uuid, numeric, text, text, boolean, date, date, text, integer, integer)',
    'public.mi_jd_issue_activation(uuid)',
    'public.mi_jd_account_status(uuid[])',
    'public.mi_jd_account_details(uuid[])',
    'public.mi_jd_set_blocked(uuid, boolean)',
    'public.mi_jd_close_sessions(uuid)',
    'public.mi_jd_unlock(uuid)'
  ]
  loop
    if to_regprocedure(fn) is null then
      continue;
    end if;
    execute format('revoke execute on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
end
$$;

-- 3. Documentos (PDF, fotos de DNI): subir, listar y borrar solo el CRM -----------------------
-- El bucket sigue publico por ahora: los enlaces ya guardados (/object/public/...) siguen
-- abriendo. Pasarlo a privado es el paso siguiente (enlaces firmados al abrir).
drop policy if exists "allow gestion_jd documentos storage" on storage.objects;
drop policy if exists "crm documentos" on storage.objects;
create policy "crm documentos" on storage.objects
  for all to authenticated
  using (bucket_id = 'gestion-jd-documentos')
  with check (bucket_id = 'gestion-jd-documentos');

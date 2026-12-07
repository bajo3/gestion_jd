-- Fase 0 de Mi JD, parte 2: cierra los datos del CRM al personal habilitado.
--
-- Antes: cualquiera con la anon key (que viaja en el navegador) podia leer y escribir
-- todas las tablas de gestion_jd y los documentos (DNI, boletos) eran publicos.
--
-- ORDEN DE APLICACION (si no, el CRM queda sin acceso):
--   1. Aplicar 20261207a_staff.sql.
--   2. Deployar el CRM con el login de Supabase Auth.
--   3. Registrarse desde el CRM y aprobar al personal (pantalla Usuarios).
--   4. Aplicar esta migracion.
--
-- La base es compartida con otras apps (catalogo web, meli-manager, JD-Auto): esta migracion
-- solo toca tablas y buckets del CRM. No toca vehicles, vehicle_files, meli_*, analytics_events,
-- vehicle_market_stock ni los buckets vehicle-files y zernio-media.

-- 2. Tablas del CRM: solo personal ----------------------------------------------------------

do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'gestion_jd_clients',
    'gestion_jd_clientes',
    'gestion_jd_operations',
    'gestion_jd_documents',
    'gestion_jd_documentos',
    'gestion_jd_vehicles',
    'gestion_jd_vehicle_events',
    'gestion_jd_pendientes',
    'gestion_jd_lista_precios',
    'vehicle_documents',
    'commercial_alerts'
  ]
  loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    -- Borra las politicas abiertas anteriores ("allow ...").
    for p in select polname from pg_policy where polrelid = ('public.' || t)::regclass loop
      execute format('drop policy %I on public.%I', p.polname, t);
    end loop;

    execute format(
      'create policy "staff acceso total" on public.%I for all to authenticated
         using (public.gestion_jd_is_staff()) with check (public.gestion_jd_is_staff())',
      t
    );
  end loop;
end
$$;

-- La funcion de cierre de venta corre con los permisos de quien la llama (security invoker),
-- asi que ya respeta la RLS. Igual se le quita el acceso anonimo.
revoke execute on function public.gestion_jd_finalize_sale(
  uuid, uuid, numeric, text, text, boolean, date, date, text, integer, integer
) from public, anon;
grant execute on function public.gestion_jd_finalize_sale(
  uuid, uuid, numeric, text, text, boolean, date, date, text, integer, integer
) to authenticated;

-- 3. Documentos (PDF, fotos de DNI): bucket privado ----------------------------------------
-- Los enlaces guardados siguen con formato /object/public/...; la app los convierte en
-- enlaces firmados al abrirlos (src/lib/storedFiles.ts).

update storage.buckets set public = false where id = 'gestion-jd-documentos';

drop policy if exists "allow gestion_jd documentos storage" on storage.objects;
drop policy if exists "staff documentos" on storage.objects;
create policy "staff documentos" on storage.objects
  for all to authenticated
  using (bucket_id = 'gestion-jd-documentos' and public.gestion_jd_is_staff())
  with check (bucket_id = 'gestion-jd-documentos' and public.gestion_jd_is_staff());

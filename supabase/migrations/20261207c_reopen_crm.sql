-- Vuelve el CRM al acceso anterior (login fijo en la app, base abierta a la anon key).
-- Deshace 20261207b_lock_crm.sql con las mismas politicas que tenia el proyecto original.
-- OJO: con esto cualquiera que tenga la anon key (viaja en el navegador) puede leer y
-- escribir estas tablas y los documentos, incluidas las fotos de DNI.

do $$
declare
  t text;
  pol text;
  p record;
  cond text;
begin
  for t, pol in
    select * from (values
      ('commercial_alerts', 'allow gestion_jd commercial alerts'),
      ('gestion_jd_clientes', 'allow gestion_jd clientes'),
      ('gestion_jd_clients', 'allow all gestion_jd clients'),
      ('gestion_jd_documentos', 'allow gestion_jd documentos'),
      ('gestion_jd_documents', 'allow all gestion_jd documents'),
      ('gestion_jd_lista_precios', 'allow gestion_jd lista precios'),
      ('gestion_jd_operations', 'allow all gestion_jd operations'),
      ('gestion_jd_pendientes', 'allow gestion_jd pendientes'),
      ('gestion_jd_vehicle_events', 'allow gestion_jd vehicle events'),
      ('gestion_jd_vehicles', 'allow gestion_jd vehicles'),
      ('vehicle_documents', 'allow gestion_jd vehicle documents')
    ) as v(t, pol)
  loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;

    for p in select polname from pg_policy where polrelid = ('public.' || t)::regclass loop
      execute format('drop policy %I on public.%I', p.polname, t);
    end loop;

    cond := case
      when t <> 'commercial_alerts' and exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = t and column_name = 'app_source'
      ) then $c$app_source = 'gestion_jd'$c$
      else 'true'
    end;

    execute format('create policy %I on public.%I for all to public using (%s) with check (%s)', pol, t, cond, cond);
  end loop;
end
$$;

grant execute on function public.gestion_jd_finalize_sale(
  uuid, uuid, numeric, text, text, boolean, date, date, text, integer, integer
) to anon;

update storage.buckets set public = true where id = 'gestion-jd-documentos';

drop policy if exists "staff documentos" on storage.objects;
drop policy if exists "allow gestion_jd documentos storage" on storage.objects;
create policy "allow gestion_jd documentos storage" on storage.objects
  for all to public
  using (bucket_id = 'gestion-jd-documentos')
  with check (bucket_id = 'gestion-jd-documentos');

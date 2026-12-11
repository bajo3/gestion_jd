-- SOLO PARA VOLVER ATRAS 20261210_close_crm.sql (no se aplica en el orden normal).
-- Usar junto con 20261207c_reopen_crm.sql, que reabre las tablas del CRM y el bucket.

do $$
declare
  t text;
  p record;
begin
  foreach t in array array['gestion_jd_service_records', 'gestion_jd_client_requests', 'gestion_jd_favorites', 'gestion_jd_mi_config', 'gestion_jd_sale_processes', 'gestion_jd_crm_config', 'gestion_jd_opportunities', 'gestion_jd_tasks'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    for p in select polname from pg_policy where polrelid = ('public.' || t)::regclass loop
      execute format('drop policy %I on public.%I', p.polname, t);
    end loop;
    execute format('create policy "allow %s" on public.%I for all using (true) with check (true)', t, t);
  end loop;
end
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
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
    execute format('grant execute on function %s to anon', fn);
  end loop;
end
$$;

drop policy if exists "crm documentos" on storage.objects;

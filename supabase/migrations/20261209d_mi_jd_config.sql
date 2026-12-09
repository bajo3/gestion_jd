-- Mi JD: configuracion que la agencia edita desde el CRM (MI-JD > Configuración).
-- Una sola fila (id = 'mi_jd') con un jsonb: whatsapp, sucursales, service_km, service_meses y
-- precio_catalogo. La app la recibe en /api/mi/me y la rutina diaria usa la regla de service.
-- Si falta un dato (o esta tabla), la API usa los valores por defecto.
-- Solo agrega: no borra ni cambia datos existentes.

create table if not exists public.gestion_jd_mi_config (
  id text primary key default 'mi_jd' check (id = 'mi_jd'),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.gestion_jd_mi_config (id) values ('mi_jd') on conflict (id) do nothing;

drop trigger if exists mi_jd_config_touch on public.gestion_jd_mi_config;
create trigger mi_jd_config_touch before update on public.gestion_jd_mi_config
  for each row execute function public.mi_jd_touch_updated_at();

-- Mismas reglas abiertas que el resto del CRM (el CRM usa la anon key). No guarda nada privado:
-- son datos que igual se muestran en la app.
alter table public.gestion_jd_mi_config enable row level security;
drop policy if exists "allow gestion_jd mi config" on public.gestion_jd_mi_config;
create policy "allow gestion_jd mi config" on public.gestion_jd_mi_config for all using (true) with check (true);

notify pgrst, 'reload schema';

-- Mi JD: varias fotos por unidad del catalogo.
-- photos guarda las URLs en orden (la primera es la portada). photo_url se mantiene igual a la
-- primera para no romper lo que ya la usa (lista de precios, PDF).

alter table public.gestion_jd_lista_precios
  add column if not exists photos text[] not null default '{}';

update public.gestion_jd_lista_precios
set photos = array[photo_url]
where photo_url is not null and photo_url <> '' and cardinality(photos) = 0;

-- Las columnas nuevas van al final: create or replace view no deja cambiar el orden.
create or replace view public.gestion_jd_catalogo as
  select id, brand, unit, year_label, km_label, version, color, fuel, gearbox,
         cash_price, list_price, currency, photo_url, sort_order,
         case
           when cardinality(photos) > 0 then photos
           when coalesce(photo_url, '') <> '' then array[photo_url]
           else '{}'::text[]
         end as photos,
         traction, displacement, created_at
  from public.gestion_jd_lista_precios
  where is_public;

-- Que la API (PostgREST) vea la columna nueva sin reiniciar.
notify pgrst, 'reload schema';

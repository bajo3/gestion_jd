-- Mi JD: consignacion digital.
-- El cliente carga su auto desde la app (fotos, datos y precio pretendido). Llega como una
-- solicitud de tipo "consignacion"; si la agencia la aprueba desde el CRM se crea la unidad en
-- la lista de precios (publica) y la solicitud queda apuntando a ella en price_list_id.
-- Solo agrega: no borra ni cambia datos existentes.

alter table public.gestion_jd_client_requests
  drop constraint if exists gestion_jd_client_requests_tipo_check;
alter table public.gestion_jd_client_requests
  add constraint gestion_jd_client_requests_tipo_check
  check (tipo = any (array['postventa', 'reclamo', 'tasacion', 'consulta_unidad', 'consignacion']));

-- Datos del auto que carga el cliente: marca, modelo, version, anio, km, color, combustible,
-- caja, precio y moneda.
alter table public.gestion_jd_client_requests
  add column if not exists datos jsonb;

notify pgrst, 'reload schema';

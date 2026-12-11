-- Mi JD (beta): boton "Reportar un problema".
-- El reporte llega a CRM > MI-JD > Solicitudes como una solicitud de tipo "problema", con
-- el texto, capturas opcionales y en datos el telefono y la version de la app.
-- Solo agrega un tipo permitido: no borra ni cambia datos existentes.
-- Sin esta migracion la API guarda el reporte como "postventa" con el aviso en el texto.

alter table public.gestion_jd_client_requests
  drop constraint if exists gestion_jd_client_requests_tipo_check;
alter table public.gestion_jd_client_requests
  add constraint gestion_jd_client_requests_tipo_check
  check (tipo = any (array['postventa', 'reclamo', 'tasacion', 'consulta_unidad', 'consignacion', 'problema']));

notify pgrst, 'reload schema';

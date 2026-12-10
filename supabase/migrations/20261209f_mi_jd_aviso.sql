-- Mi JD: el aviso (push) de "Te respondimos" sale una sola vez por respuesta.
-- /api/mi/aviso guarda aca la huella de la ultima respuesta avisada y no repite el push si lo llaman de nuevo.
-- Solo agrega una columna: no borra ni cambia datos.

alter table public.gestion_jd_client_requests add column if not exists aviso_hash text;

notify pgrst, 'reload schema';

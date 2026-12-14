/*
# Endurecimiento de seguridad — fases 4, 5 y 6

1. Storage por restaurante: crea el bucket privado `restaurant-media` y limita
   cada archivo a una ruta `{sucursal_id}/archivo`, con CRUD sólo para la
   sucursal autorizada.
2. Contexto de servidor: `pos_api_contexto` rechaza una solicitud sin sucursal;
   `pos_actor_sucursal` y `pos_ve_sucursal` dejan de convertir una sucursal
   nula en acceso global.
3. Datos: rellena huérfanos con la sucursal de instalación cuando es seguro.
4. Verificación: crea `security_isolation_report` para repetir la auditoría.

No se borran datos. El bucket es privado y las imágenes requieren acceso
autorizado o una URL firmada.
*/

INSERT INTO storage.buckets (id, name, public)
VALUES ('restaurant-media', 'restaurant-media', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE OR REPLACE FUNCTION public.pos_storage_puede_ruta(p_name text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE v_folder text; v_sucursal uuid; v_staff uuid;
BEGIN
  v_folder := (storage.foldername(p_name))[1];
  IF v_folder IS NULL OR v_folder !~ '^[0-9a-fA-F-]{36}$' THEN RETURN false; END IF;
  v_sucursal := v_folder::uuid;
  IF auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.saas_usuario_sucursal u
    WHERE u.user_id = auth.uid() AND u.sucursal_id = v_sucursal
  ) THEN RETURN true; END IF;
  BEGIN
    SELECT ps.staff_id INTO v_staff
    FROM public.pos_try_session(public.pos_request_token()) ps LIMIT 1;
  EXCEPTION WHEN OTHERS THEN v_staff := NULL;
  END;
  IF v_staff IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.staff s WHERE s.id = v_staff AND s.sucursal_id = v_sucursal
  ) THEN RETURN true; END IF;
  RETURN auth.uid() IS NOT NULL AND public.saas_es_admin() AND EXISTS (
    SELECT 1 FROM public.saas_sucursales s
    WHERE s.id = v_sucursal AND s.slug = public.pos_request_sucursal()
  );
END;
$$;
REVOKE ALL ON FUNCTION public.pos_storage_puede_ruta(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pos_storage_puede_ruta(text) TO authenticated, service_role;

DROP POLICY IF EXISTS "restaurant_media_select_own" ON storage.objects;
CREATE POLICY "restaurant_media_select_own" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'restaurant-media' AND public.pos_storage_puede_ruta(name));
DROP POLICY IF EXISTS "restaurant_media_insert_own" ON storage.objects;
CREATE POLICY "restaurant_media_insert_own" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'restaurant-media' AND public.pos_storage_puede_ruta(name));
DROP POLICY IF EXISTS "restaurant_media_update_own" ON storage.objects;
CREATE POLICY "restaurant_media_update_own" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'restaurant-media' AND public.pos_storage_puede_ruta(name))
WITH CHECK (bucket_id = 'restaurant-media' AND public.pos_storage_puede_ruta(name));
DROP POLICY IF EXISTS "restaurant_media_delete_own" ON storage.objects;
CREATE POLICY "restaurant_media_delete_own" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'restaurant-media' AND public.pos_storage_puede_ruta(name));

CREATE OR REPLACE FUNCTION public.pos_api_contexto(
  p_token text, p_sucursal text DEFAULT NULL, p_action text DEFAULT 'ver'
)
RETURNS TABLE (staff_id uuid, name text, role public.app_role, sucursal_id uuid, sucursal_slug text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v record; s record;
BEGIN
  SELECT * INTO v FROM public.pos_authorize(p_token, p_action);
  IF p_sucursal IS NOT NULL THEN
    SELECT id, slug, activa INTO s FROM public.saas_sucursales WHERE slug = p_sucursal;
    IF NOT FOUND THEN RAISE EXCEPTION 'LOCAL_INEXISTENTE' USING ERRCODE = '42501'; END IF;
    IF s.activa IS FALSE THEN RAISE EXCEPTION 'LOCAL_DESACTIVADO' USING ERRCODE = '42501'; END IF;
  ELSE
    SELECT id, slug INTO s FROM public.saas_sucursales WHERE id = public.pos_sucursal_actual();
  END IF;
  IF s.id IS NULL THEN RAISE EXCEPTION 'SIN_LOCAL: selecciona una sucursal' USING ERRCODE = '42501'; END IF;
  staff_id := v.staff_id; name := v.name; role := v.role; sucursal_id := s.id; sucursal_slug := s.slug;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.pos_api_contexto(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pos_api_contexto(text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pos_actor_sucursal()
RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v record; v_suc uuid;
BEGIN
  BEGIN
    SELECT * INTO v FROM public.pos_try_session(public.pos_request_token());
    IF FOUND AND v.staff_id IS NOT NULL THEN
      SELECT s.sucursal_id INTO v_suc FROM public.staff s WHERE s.id = v.staff_id;
      IF v_suc IS NOT NULL THEN RETURN v_suc; END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN v_suc := NULL; END;
  IF auth.uid() IS NOT NULL THEN
    SELECT u.sucursal_id INTO v_suc FROM public.saas_usuario_sucursal u WHERE u.user_id = auth.uid();
    IF v_suc IS NOT NULL THEN RETURN v_suc; END IF;
    IF public.saas_es_admin() THEN
      SELECT s.id INTO v_suc FROM public.saas_sucursales s WHERE s.slug = public.pos_request_sucursal() LIMIT 1;
      IF v_suc IS NOT NULL THEN RETURN v_suc; END IF;
    END IF;
  END IF;
  RETURN (SELECT c.sucursal_id FROM public.saas_config c WHERE c.id);
END;
$$;
REVOKE ALL ON FUNCTION public.pos_actor_sucursal() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pos_actor_sucursal() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pos_ve_sucursal(p_sucursal uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT p_sucursal IS NOT NULL AND public.pos_actor_sucursal() IS NOT NULL AND p_sucursal = public.pos_actor_sucursal() $$;
REVOKE ALL ON FUNCTION public.pos_ve_sucursal(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pos_ve_sucursal(uuid) TO anon, authenticated, service_role;

DO $$
DECLARE v_suc uuid;
BEGIN
  SELECT c.sucursal_id INTO v_suc FROM public.saas_config c WHERE c.id;
  IF v_suc IS NOT NULL THEN
    UPDATE public.carta_theme SET sucursal_id = v_suc WHERE sucursal_id IS NULL AND id = 1;
    UPDATE public.payment_terminals SET sucursal_id = v_suc WHERE sucursal_id IS NULL;
    UPDATE public.print_jobs SET sucursal_id = v_suc WHERE sucursal_id IS NULL;
    UPDATE public.table_locks SET sucursal_id = v_suc WHERE sucursal_id IS NULL;
  END IF;
  UPDATE public.menu_item_recipes r SET sucursal_id = mi.sucursal_id
  FROM public.menu_items mi WHERE r.sucursal_id IS NULL AND r.item_id = mi.id;
END $$;

CREATE OR REPLACE VIEW public.security_isolation_report AS
SELECT
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'sucursal_id' AND is_nullable = 'NO') AS not_null_sucursal_columns,
  (SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'sucursal_id' AND is_nullable = 'YES') AS nullable_sucursal_columns,
  (SELECT count(*) FROM pg_policies WHERE coalesce(qual, '') ILIKE '%sucursal_id is null%' OR coalesce(with_check, '') ILIKE '%sucursal_id is null%') AS policies_with_null_escape,
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prosecdef AND has_function_privilege('anon', p.oid, 'execute')) AS anon_security_definer_functions,
  (SELECT count(*) FROM public.carta_theme WHERE sucursal_id IS NULL) + (SELECT count(*) FROM public.menu_item_recipes WHERE sucursal_id IS NULL) + (SELECT count(*) FROM public.payment_terminals WHERE sucursal_id IS NULL) + (SELECT count(*) FROM public.print_jobs WHERE sucursal_id IS NULL) + (SELECT count(*) FROM public.table_locks WHERE sucursal_id IS NULL) AS orphan_rows;
GRANT SELECT ON public.security_isolation_report TO authenticated;

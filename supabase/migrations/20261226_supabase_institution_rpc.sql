-- Institution writes from the Supabase-only frontend. Run after the
-- institutions schema migration. Administrative access uses the verified
-- Supabase Auth identity configured for this project's admin portal.
CREATE OR REPLACE FUNCTION public.credchain_is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = auth.uid()
      AND u.email_confirmed_at IS NOT NULL
      AND lower(u.email) = 'shadabhussain@kitss.edu.in'
  );
$$;

CREATE OR REPLACE FUNCTION public.save_credchain_institution(
  p_id text, p_name text, p_email text, p_category text,
  p_governing_body text, p_status text, p_admin boolean
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text;
  v_id text;
  v_row public.institutions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF p_admin AND NOT public.credchain_is_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  IF nullif(trim(p_name), '') IS NULL THEN RAISE EXCEPTION 'Institution name required'; END IF;
  IF p_admin THEN
    IF p_status NOT IN ('PENDING', 'ACCREDITED', 'SUSPENDED') THEN
      RAISE EXCEPTION 'Invalid institution status';
    END IF;
    v_id := coalesce(nullif(trim(p_id), ''), 'did:cred:' || v_uid::text);
    v_email := nullif(lower(trim(p_email)), '');
  ELSE
    SELECT lower(u.email) INTO v_email FROM auth.users u WHERE u.id = v_uid;
    IF v_email IS NULL THEN RAISE EXCEPTION 'Email required'; END IF;
    SELECT * INTO v_row FROM public.institutions
      WHERE lower(email) = v_email LIMIT 1;
    IF FOUND THEN RETURN to_jsonb(v_row); END IF;
    v_id := 'did:cred:' || v_uid::text;
  END IF;
  INSERT INTO public.institutions (id, name, email, category, governing_body, status)
  VALUES (v_id, trim(p_name), v_email,
    coalesce(nullif(trim(p_category), ''), 'Higher Education / University'),
    coalesce(nullif(trim(p_governing_body), ''), 'National Accreditation Council'),
    CASE WHEN p_admin THEN p_status ELSE 'PENDING' END)
  ON CONFLICT (id) DO NOTHING;
  SELECT * INTO v_row FROM public.institutions WHERE id = v_id;
  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_credchain_institution_status(p_id text, p_status text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_row public.institutions%ROWTYPE;
BEGIN
  IF NOT public.credchain_is_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF p_status NOT IN ('PENDING', 'ACCREDITED', 'SUSPENDED') THEN RAISE EXCEPTION 'Invalid institution status'; END IF;
  UPDATE public.institutions SET status = p_status, updated_at = now()
    WHERE id = p_id RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Institution not found'; END IF;
  RETURN to_jsonb(v_row);
END;
$$;

REVOKE ALL ON FUNCTION public.credchain_is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_credchain_institution(text, text, text, text, text, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_credchain_institution_status(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_credchain_institution(text, text, text, text, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_credchain_institution_status(text, text) TO authenticated;

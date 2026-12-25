-- Allow access grants and access requests to work with any verifier/holder email,
-- even before a profile row exists, while still linking profile UUIDs when present.
ALTER TABLE public.access_grants ALTER COLUMN verifier_id DROP NOT NULL;
ALTER TABLE public.access_requests ALTER COLUMN holder_id DROP NOT NULL;

DROP POLICY IF EXISTS "Verifiers can view their grants" ON public.access_grants;
CREATE POLICY "Verifiers can view their grants"
    ON public.access_grants FOR SELECT
    TO authenticated
    USING (
        auth.uid() = verifier_id
        OR lower(verifier_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );

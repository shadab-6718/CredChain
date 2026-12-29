-- Ensure the configured admin (credchain_is_admin()) can always issue credentials
DROP POLICY IF EXISTS "Issuers can insert credentials" ON public.credentials;
CREATE POLICY "Issuers can insert credentials"
    ON public.credentials FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = issuer_id AND (
            public.credchain_is_admin()
            OR EXISTS (
                SELECT 1 FROM public.profiles
                WHERE profiles.id = auth.uid()
                  AND profiles.role IN ('issuer', 'admin')
            )
        )
    );

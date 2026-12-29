-- Allow both 'issuer' and 'admin' roles to insert credentials, and allow holders to accept/reject their pending credentials.
DROP POLICY IF EXISTS "Issuers can insert credentials" ON public.credentials;
CREATE POLICY "Issuers can insert credentials"
    ON public.credentials FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = issuer_id AND
        EXISTS (
            SELECT 1 FROM public.profiles
            WHERE profiles.id = auth.uid()
              AND profiles.role IN ('issuer', 'admin')
        )
    );

DROP POLICY IF EXISTS "Holders can respond to their credentials" ON public.credentials;
CREATE POLICY "Holders can respond to their credentials"
    ON public.credentials FOR UPDATE
    TO authenticated
    USING (
        auth.uid() = holder_id
        OR lower(holder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
    WITH CHECK (
        auth.uid() = holder_id
        OR lower(holder_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );

-- Only the Edge Function's service role can manage notification records.
ALTER TABLE public.credentials ADD COLUMN IF NOT EXISTS holder_email text;
CREATE TABLE IF NOT EXISTS public.credential_email_notifications (
  credential_id text PRIMARY KEY REFERENCES public.credentials(credential_id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('processing', 'sent')),
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.credential_email_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.credential_email_notifications FROM anon, authenticated;
GRANT ALL ON public.credential_email_notifications TO service_role;

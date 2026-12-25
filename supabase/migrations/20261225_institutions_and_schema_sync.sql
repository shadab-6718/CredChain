-- =========================================================
-- CredChain Migration: Institutions Registry & Schema Sync
-- Safe, idempotent migration (IF NOT EXISTS / DROP IF EXISTS)
-- =========================================================

-- 1. Allow 'admin' role in public.profiles
ALTER TABLE IF EXISTS public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE IF EXISTS public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('issuer', 'holder', 'verifier', 'admin'));

-- 2. Ensure progressive milestone & recipient columns exist on public.credentials
ALTER TABLE IF EXISTS public.credentials
  ADD COLUMN IF NOT EXISTS event_type TEXT NOT NULL DEFAULT 'FINAL_CERTIFICATE',
  ADD COLUMN IF NOT EXISTS linked_previous_event_id TEXT REFERENCES public.credentials(credential_id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_encrypted BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS holder_name TEXT,
  ADD COLUMN IF NOT EXISTS recipient_name TEXT,
  ADD COLUMN IF NOT EXISTS holder_email TEXT;

ALTER TABLE IF EXISTS public.credentials DROP CONSTRAINT IF EXISTS credentials_status_check;
ALTER TABLE IF EXISTS public.credentials ADD CONSTRAINT credentials_status_check
  CHECK (status IN ('ACTIVE', 'PENDING', 'REJECTED', 'REVOKED'));

-- 3. Create public.institutions table for Admin approval & onboarding persistence
CREATE TABLE IF NOT EXISTS public.institutions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  category TEXT NOT NULL DEFAULT 'Higher Education / University',
  governing_body TEXT DEFAULT 'National Accreditation Council',
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCREDITED', 'SUSPENDED')) DEFAULT 'PENDING',
  credentials_issued INT NOT NULL DEFAULT 0,
  registered_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_institutions_status ON public.institutions(status);
CREATE INDEX IF NOT EXISTS idx_institutions_email ON public.institutions(email);

ALTER TABLE public.institutions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read accredited institutions" ON public.institutions;
CREATE POLICY "Public can read accredited institutions"
  ON public.institutions FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Service role manages institutions" ON public.institutions;
CREATE POLICY "Service role manages institutions"
  ON public.institutions FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 4. Seed baseline accredited institutions safely
INSERT INTO public.institutions (id, name, category, governing_body, status, credentials_issued, registered_at)
VALUES
  ('did:cred:iitdelhi', 'Indian Institute of Technology Delhi', 'Higher Education / University', 'Ministry of Education / UGC', 'ACCREDITED', 1420, '2024-01-15'),
  ('did:cred:abc-institute', 'ABC Institute of Technology', 'Higher Education / University', 'AICTE / State Board', 'ACCREDITED', 840, '2024-03-20'),
  ('did:cred:landrecords-dl', 'Directorate of Land Records & Surveys', 'Municipal & Property Registry', 'Dept of Revenue', 'ACCREDITED', 512, '2024-06-10'),
  ('did:cred:globaltech', 'Global Tech Institute', 'Professional Certification', 'ISO 27001 Body', 'ACCREDITED', 2150, '2024-08-01')
ON CONFLICT (id) DO NOTHING;

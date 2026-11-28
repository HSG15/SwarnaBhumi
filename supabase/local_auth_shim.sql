-- ============================================================================
-- Local Embedded PostgreSQL (PGlite) Auth Compatibility Shim
-- Used ONLY in local-pg mode so the exact Supabase migrations run untouched.
-- Do NOT run this file against Supabase Cloud (auth.* already exists there).
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS auth;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS auth.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  encrypted_password TEXT NOT NULL,
  raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS UUID
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  claims_raw TEXT;
  sub_val TEXT;
BEGIN
  claims_raw := current_setting('request.jwt.claims', true);
  IF claims_raw IS NULL OR claims_raw = '' THEN
    RETURN NULL;
  END IF;
  sub_val := (claims_raw::jsonb) ->> 'sub';
  IF sub_val IS NULL OR sub_val = '' THEN
    RETURN NULL;
  END IF;
  RETURN sub_val::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;

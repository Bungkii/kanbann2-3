-- ==============================================================================
-- MIGRATION: Security hardening for student_accounts
--
-- PROBLEM: migration_student_accounts.sql allowed the public anon key (which is
-- shipped to every browser as NEXT_PUBLIC_SUPABASE_ANON_KEY) to SELECT, INSERT,
-- UPDATE and DELETE on student_accounts. Anyone could:
--   * read every password hash / security-answer hash, and
--   * set their own role to 'SuperAdmin' or overwrite anyone's password.
--
-- FIX: remove all public policies. With RLS enabled and no policies, only the
-- service role key (server-side, bypasses RLS) can touch the table.
--
-- RUN THIS ONLY AFTER SUPABASE_SERVICE_ROLE_KEY is set on the server where the
-- app is deployed (src/utils/studentAuth.ts now uses it for this table).
-- If the key is missing, logins will keep working from src/data/student_accounts.json
-- but password changes will no longer sync to Supabase.
-- ==============================================================================

ALTER TABLE public.student_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read access on student_accounts" ON public.student_accounts;
DROP POLICY IF EXISTS "Allow authenticated manage student_accounts" ON public.student_accounts;

REVOKE ALL ON public.student_accounts FROM anon;
REVOKE ALL ON public.student_accounts FROM authenticated;

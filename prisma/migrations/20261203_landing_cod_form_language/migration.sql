-- ─────────────────────────────────────────────────────────────────────────────
-- 20261203_landing_cod_form_language — per-landing-page COD form language.
--
-- ADDITIVE / FORWARD-ONLY / RE-RUNNABLE: adds ONE column to landing_pages and nothing else.
--   • "codFormLanguage" TEXT NOT NULL DEFAULT 'ar' — the language of that page's Cash-on-Delivery
--     form (labels, messages, RTL/LTR) and of its sticky order button, chosen in the Landing Page
--     Builder. It is independent of the website / browser / page-content language.
--   • Existing rows get 'ar' (the form's original language). On PostgreSQL ≥ 11 a constant default
--     is stored in the catalog: no table rewrite, no row is modified.
--   • CHECK: only 'ar' (Arabic, RTL) or 'fr' (French, LTR).
-- No other table, column, constraint, index or row is touched.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "landing_pages" ADD COLUMN IF NOT EXISTS "codFormLanguage" TEXT NOT NULL DEFAULT 'ar';

DO $$ BEGIN
  ALTER TABLE "landing_pages"
    ADD CONSTRAINT "landing_pages_codFormLanguage_check" CHECK ("codFormLanguage" IN ('ar', 'fr'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

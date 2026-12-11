-- Stop PostgREST's missing-schema errors while the Data API is off
-- (D-25, D-31; #335).
--
-- The Data API is disabled on purpose: the database is reached only from
-- Nitro over a direct Postgres connection. Supabase nevertheless keeps
-- PostgREST running and points it at a schema that does not exist
-- (`pg_pgrst_no_exposed_schemas`), so its schema-cache query fails about
-- every 30 seconds and fills the Postgres logs with
--   ERROR: schema "pg_pgrst_no_exposed_schemas" does not exist
-- — harmless, but it buries real errors.
--
-- Supabase's documented workaround: give PostgREST an EMPTY schema to
-- expose. The schema holds nothing and grants nothing, so the Data API
-- still exposes no table, view or function.
--
-- Expand-only (D-30): adds an empty schema and a role setting; nothing is
-- dropped or altered in the application's own schemas.
--
-- Before ever re-enabling the Data API, undo the role setting first:
--   alter role authenticator reset pgrst.db_schemas;
--   notify pgrst;

create schema if not exists pgrst_no_exposed_schemas;

comment on schema pgrst_no_exposed_schemas is
  'Intentionally empty. PostgREST exposes it while the Data API is off (D-25, D-31, #335). Never add objects or grants here.';

alter role authenticator set pgrst.db_schemas = 'pgrst_no_exposed_schemas';

-- Reload PostgREST's configuration and schema cache; both notifications
-- are delivered when this migration commits.
notify pgrst, 'reload config';
notify pgrst, 'reload schema';

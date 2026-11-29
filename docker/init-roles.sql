-- Runs once, when the local Docker database is created for the first time.
-- The migration "lock_down_data_api" revokes rights from the Supabase roles "anon" and
-- "authenticated". Plain Postgres does not have them, and the migration would stop with
-- `role "anon" does not exist`. These empty roles let it run; they can log in to nothing.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;

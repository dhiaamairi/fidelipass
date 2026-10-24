-- Crée ou met à jour le rôle applicatif fidelipass_app (NOBYPASSRLS) et ses droits.
-- À relancer après chaque migration : npm run db:app-role
-- Le mot de passe n'est jamais écrit ici : il est lu dans le paramètre de session
-- fidelipass.app_password, posé par lib/db/app-role.ts à partir de DATABASE_URL.
DO $$
DECLARE pwd text := current_setting('fidelipass.app_password', true);
BEGIN
  IF pwd IS NULL OR length(pwd) < 16 THEN
    RAISE EXCEPTION 'fidelipass.app_password absent ou trop court (16 caractères minimum)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fidelipass_app') THEN
    EXECUTE format('ALTER ROLE fidelipass_app LOGIN NOBYPASSRLS PASSWORD %L', pwd);
  ELSE
    EXECUTE format('CREATE ROLE fidelipass_app LOGIN NOBYPASSRLS PASSWORD %L', pwd);
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO fidelipass_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fidelipass_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fidelipass_app;

-- Journal immuable (CLAUDE.md règle 2) : ni DELETE, ni UPDATE hors annulation.
REVOKE DELETE, UPDATE ON transactions FROM fidelipass_app;
GRANT UPDATE (voided_at, voided_by) ON transactions TO fidelipass_app;
-- Utilisations des offres limitées : journal sans modification ni suppression.
REVOKE DELETE, UPDATE ON offer_uses FROM fidelipass_app;
-- Opérations des cartes cadeaux (vente, débit, annulation) : idem, une annulation est une nouvelle ligne.
REVOKE DELETE, UPDATE ON gift_card_operations FROM fidelipass_app;

-- Supabase : l'application n'utilise pas la Data API. Les rôles de la clé publique (anon,
-- authenticated) reçoivent par défaut tous les droits sur public, y compris sur rate_limits et
-- processed_webhooks qui n'ont pas de RLS : on les retire (sans effet hors Supabase).
DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM %I', r);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', r);
    END IF;
  END LOOP;
END $$;

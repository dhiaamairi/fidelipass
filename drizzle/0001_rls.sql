-- Isolation entre commerçants : db/schema.sql §4, migration écrite à la main.
-- Chaque table portant un merchant_id n'est visible que si app.merchant_id est posé
-- par withMerchant (lib/db/tenant.ts). Sans contexte : aucune ligne.
-- Le rôle fidelipass_app et ses droits sont créés par scripts/create-app-role.sql.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'stores','staff','devices','staff_sessions','programs','customers','cards','rewards',
    'transactions','checkin_requests','wallet_registrations','notification_quota',
    'campaigns','campaign_deliveries','otp_codes','pairing_codes','feature_flags',
    'outbox_events','audit_logs','subscriptions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$
      CREATE POLICY tenant_isolation ON %I
        USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
        WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
    $p$, t);
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE merchants FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON merchants
  USING (id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);

-- Offres limitées et leurs utilisations : même isolation que les autres tables métier
-- (db/schema.sql §4). Le journal des utilisations n'est jamais modifié (droits retirés au rôle
-- applicatif dans scripts/create-app-role.sql).
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE offers FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON offers
  USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE offer_uses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE offer_uses FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON offer_uses
  USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);

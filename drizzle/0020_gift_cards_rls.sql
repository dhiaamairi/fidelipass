-- Cartes cadeaux et leur journal : même isolation que les autres tables métier (db/schema.sql §4).
-- Le journal des opérations n'est jamais modifié ni supprimé (droits retirés au rôle applicatif dans
-- scripts/create-app-role.sql) : une annulation est une nouvelle ligne.
ALTER TABLE gift_cards ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE gift_cards FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON gift_cards
  USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE gift_card_operations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE gift_card_operations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation ON gift_card_operations
  USING (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid)
  WITH CHECK (merchant_id = NULLIF(current_setting('app.merchant_id', true), '')::uuid);

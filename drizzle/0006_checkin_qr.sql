ALTER TABLE "checkin_requests" ADD COLUMN "qr_slot" bigint;--> statement-breakpoint
ALTER TABLE "checkin_requests" ADD COLUMN "resolved_by" uuid;--> statement-breakpoint
ALTER TABLE "checkin_requests" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "checkin_requests" ADD COLUMN "transaction_id" uuid;--> statement-breakpoint
ALTER TABLE "checkin_requests" ADD CONSTRAINT "checkin_requests_resolved_by_staff_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkin_requests" ADD CONSTRAINT "checkin_requests_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checkin_requests_card_slot_key" ON "checkin_requests" USING btree ("card_id","qr_slot");--> statement-breakpoint
CREATE INDEX "checkin_requests_store_status_idx" ON "checkin_requests" USING btree ("store_id","status","expires_at");
CREATE INDEX IF NOT EXISTS "stayea_bookings_supply_lookup_idx" ON "stayea_bookings" USING btree ("status","start_date","end_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_bookings_created_at_idx" ON "stayea_bookings" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_partner_orders_booking_idx" ON "stayea_partner_orders" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_partner_orders_service_status_idx" ON "stayea_partner_orders" USING btree ("service_id","status","start_date");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_partner_orders_partner_status_created_idx" ON "stayea_partner_orders" USING btree ("partner_id","status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "stayea_club_profiles_card_code_idx" ON "stayea_club_profiles" USING btree ("card_code");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "stayea_rental_active_vehicle_idx" ON "stayea_rental_handovers" USING btree ("vehicle_id") WHERE ("returned_at" IS NULL);

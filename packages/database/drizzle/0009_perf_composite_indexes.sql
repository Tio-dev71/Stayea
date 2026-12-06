CREATE INDEX IF NOT EXISTS "stayea_bookings_user_created_idx" ON "stayea_bookings" USING btree ("user_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_notifications_reader_created_idx" ON "stayea_notifications" USING btree ("recipient_type","recipient_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_chat_type_participant_idx" ON "stayea_chat_conversations" USING btree ("type","participant_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_chat_type_last_msg_idx" ON "stayea_chat_conversations" USING btree ("type","last_message_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_payout_partner_status_idx" ON "stayea_partner_payout_requests" USING btree ("partner_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_payout_partner_created_idx" ON "stayea_partner_payout_requests" USING btree ("partner_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_pms_res_booking_idx" ON "stayea_pms_reservations" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stayea_pms_res_availability_idx" ON "stayea_pms_reservations" USING btree ("partner_id","room_type_id","status","expected_check_in","expected_check_out");

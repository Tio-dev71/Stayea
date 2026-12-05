CREATE TABLE "stayea_partner_payout_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"payout_code" text NOT NULL,
	"partner_id" text NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'VND' NOT NULL,
	"bank_name" text NOT NULL,
	"bank_account" text NOT NULL,
	"bank_account_holder" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"admin_notes" text,
	"transaction_ref" text,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stayea_partner_payout_requests_payout_code_unique" UNIQUE("payout_code")
);
--> statement-breakpoint
CREATE TABLE "stayea_ai_configs" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"system_prompt" text NOT NULL,
	"greeting_message" text,
	"tone" text DEFAULT 'luxury',
	"model" text DEFAULT 'gemini-2.5-flash',
	"temperature" numeric(3, 2) DEFAULT '0.70',
	"max_tokens" integer DEFAULT 2048,
	"auto_inject_catalog" boolean DEFAULT true,
	"custom_rules" jsonb DEFAULT '[]'::jsonb,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now(),
	"updated_at" timestamp with time zone DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "stayea_chat_conversations" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text DEFAULT 'customer' NOT NULL,
	"participant_id" text NOT NULL,
	"participant_name" text NOT NULL,
	"participant_phone" text,
	"participant_email" text,
	"participant_avatar" text,
	"partner_id" text,
	"last_message" text,
	"last_message_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unread_admin_count" integer DEFAULT 0 NOT NULL,
	"unread_participant_count" integer DEFAULT 0 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_chat_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"conversation_id" text NOT NULL,
	"sender_type" text NOT NULL,
	"sender_id" text,
	"sender_name" text NOT NULL,
	"sender_avatar" text,
	"content" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_notification_reads" (
	"id" text PRIMARY KEY NOT NULL,
	"notification_id" text NOT NULL,
	"reader_id" text NOT NULL,
	"reader_role" text DEFAULT 'user' NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_notifications" (
	"id" text PRIMARY KEY NOT NULL,
	"recipient_type" text DEFAULT 'all' NOT NULL,
	"recipient_id" text,
	"sender_id" text,
	"sender_name" text DEFAULT 'STAYEA Admin' NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"type" text DEFAULT 'system' NOT NULL,
	"priority" text DEFAULT 'normal' NOT NULL,
	"action_url" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_audit_logs" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text NOT NULL,
	"old_values" jsonb,
	"new_values" jsonb,
	"reason" text NOT NULL,
	"performed_by" text NOT NULL,
	"ip_address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_folio_items" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"folio_id" text NOT NULL,
	"item_type" text DEFAULT 'custom' NOT NULL,
	"service_item_id" text,
	"description" text NOT NULL,
	"quantity" numeric(8, 2) DEFAULT '1' NOT NULL,
	"unit_price" numeric(12, 2) NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"recorded_by" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_cancelled" boolean DEFAULT false NOT NULL,
	"cancellation_reason" text,
	"cancelled_by" text,
	"cancelled_at" timestamp with time zone,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_folio_payments" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"folio_id" text NOT NULL,
	"payment_method" text DEFAULT 'cash' NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"is_deposit" boolean DEFAULT false NOT NULL,
	"reference_code" text,
	"note" text,
	"recorded_by" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_folios" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"reservation_id" text NOT NULL,
	"folio_number" text NOT NULL,
	"room_charges" numeric(12, 2) DEFAULT '0' NOT NULL,
	"service_charges" numeric(12, 2) DEFAULT '0' NOT NULL,
	"surcharges" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"tax_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"total_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"paid_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"remaining_balance" numeric(12, 2) DEFAULT '0' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stayea_pms_folios_reservation_id_unique" UNIQUE("reservation_id"),
	CONSTRAINT "stayea_pms_folios_folio_number_unique" UNIQUE("folio_number")
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_inventory_transactions" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"item_id" text NOT NULL,
	"transaction_type" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_cost" numeric(12, 2) DEFAULT '0' NOT NULL,
	"previous_stock" integer NOT NULL,
	"new_stock" integer NOT NULL,
	"reference_folio_id" text,
	"reference_room_number" text,
	"reason" text,
	"performed_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_reservations" (
	"id" text PRIMARY KEY NOT NULL,
	"reservation_code" text NOT NULL,
	"partner_id" text NOT NULL,
	"room_id" text,
	"room_type_id" text NOT NULL,
	"booking_id" text,
	"partner_order_id" text,
	"channel" text DEFAULT 'direct_walkin' NOT NULL,
	"guest_name" text NOT NULL,
	"guest_phone" text NOT NULL,
	"guest_email" text,
	"guest_id_number" text,
	"guest_count" integer DEFAULT 1 NOT NULL,
	"adults_count" integer DEFAULT 1 NOT NULL,
	"children_count" integer DEFAULT 0 NOT NULL,
	"expected_check_in" timestamp with time zone NOT NULL,
	"expected_check_out" timestamp with time zone NOT NULL,
	"actual_check_in" timestamp with time zone,
	"actual_check_out" timestamp with time zone,
	"room_rate" numeric(12, 2) NOT NULL,
	"total_nights" integer DEFAULT 1 NOT NULL,
	"status" text DEFAULT 'confirmed' NOT NULL,
	"deposit_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"payment_status" text DEFAULT 'unpaid' NOT NULL,
	"early_checkin_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"late_checkout_fee" numeric(12, 2) DEFAULT '0' NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"special_requests" text,
	"internal_notes" text,
	"created_by" text DEFAULT 'Lễ tân' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stayea_pms_reservations_reservation_code_unique" UNIQUE("reservation_code")
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_room_types" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"service_id" text,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"base_price" numeric(12, 2) NOT NULL,
	"hourly_price" numeric(12, 2) DEFAULT '0',
	"max_occupancy" integer DEFAULT 2 NOT NULL,
	"max_adults" integer DEFAULT 2 NOT NULL,
	"max_children" integer DEFAULT 1 NOT NULL,
	"amenities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_rooms" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"room_type_id" text NOT NULL,
	"room_number" text NOT NULL,
	"floor" text DEFAULT '1' NOT NULL,
	"status" text DEFAULT 'vacant_clean' NOT NULL,
	"housekeeping_status" text DEFAULT 'clean' NOT NULL,
	"housekeeping_assigned_to" text,
	"housekeeping_updated_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_service_items" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"category" text DEFAULT 'minibar_drink' NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"unit" text DEFAULT 'chai' NOT NULL,
	"selling_price" numeric(12, 2) NOT NULL,
	"cost_price" numeric(12, 2) DEFAULT '0' NOT NULL,
	"track_inventory" boolean DEFAULT true NOT NULL,
	"current_stock" integer DEFAULT 0 NOT NULL,
	"min_stock_alert" integer DEFAULT 5 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stayea_pms_staff_roles" (
	"id" text PRIMARY KEY NOT NULL,
	"partner_id" text NOT NULL,
	"user_id" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"role" text DEFAULT 'receptionist' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "articles" ALTER COLUMN "category" SET DEFAULT 'cam-nang';--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "partner_id" text;--> statement-breakpoint
ALTER TABLE "stayea_partner_orders" ADD COLUMN "customer_note" text;--> statement-breakpoint
ALTER TABLE "stayea_chat_messages" ADD CONSTRAINT "stayea_chat_messages_conversation_id_stayea_chat_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."stayea_chat_conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_notification_reads" ADD CONSTRAINT "stayea_notification_reads_notification_id_stayea_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."stayea_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_folio_items" ADD CONSTRAINT "stayea_pms_folio_items_folio_id_stayea_pms_folios_id_fk" FOREIGN KEY ("folio_id") REFERENCES "public"."stayea_pms_folios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_folio_payments" ADD CONSTRAINT "stayea_pms_folio_payments_folio_id_stayea_pms_folios_id_fk" FOREIGN KEY ("folio_id") REFERENCES "public"."stayea_pms_folios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_folios" ADD CONSTRAINT "stayea_pms_folios_reservation_id_stayea_pms_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."stayea_pms_reservations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_inventory_transactions" ADD CONSTRAINT "stayea_pms_inventory_transactions_item_id_stayea_pms_service_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."stayea_pms_service_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_reservations" ADD CONSTRAINT "stayea_pms_reservations_room_id_stayea_pms_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."stayea_pms_rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_reservations" ADD CONSTRAINT "stayea_pms_reservations_room_type_id_stayea_pms_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."stayea_pms_room_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_pms_rooms" ADD CONSTRAINT "stayea_pms_rooms_room_type_id_stayea_pms_room_types_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."stayea_pms_room_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_payout_code_idx" ON "stayea_partner_payout_requests" USING btree ("payout_code");--> statement-breakpoint
CREATE INDEX "stayea_payout_partner_idx" ON "stayea_partner_payout_requests" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_payout_status_idx" ON "stayea_partner_payout_requests" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_stayea_chat_conv_type" ON "stayea_chat_conversations" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_stayea_chat_conv_part" ON "stayea_chat_conversations" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "idx_stayea_chat_conv_partner" ON "stayea_chat_conversations" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "idx_stayea_chat_conv_last_msg" ON "stayea_chat_conversations" USING btree ("last_message_at");--> statement-breakpoint
CREATE INDEX "idx_stayea_chat_msg_conv" ON "stayea_chat_messages" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_notif_reads_uniq_idx" ON "stayea_notification_reads" USING btree ("notification_id","reader_id");--> statement-breakpoint
CREATE INDEX "stayea_notif_reads_reader_idx" ON "stayea_notification_reads" USING btree ("reader_id");--> statement-breakpoint
CREATE INDEX "stayea_notifications_recipient_type_idx" ON "stayea_notifications" USING btree ("recipient_type");--> statement-breakpoint
CREATE INDEX "stayea_notifications_recipient_id_idx" ON "stayea_notifications" USING btree ("recipient_id");--> statement-breakpoint
CREATE INDEX "stayea_notifications_created_at_idx" ON "stayea_notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "stayea_pms_audit_partner_idx" ON "stayea_pms_audit_logs" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_audit_action_idx" ON "stayea_pms_audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "stayea_pms_audit_created_idx" ON "stayea_pms_audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "stayea_pms_folio_items_folio_idx" ON "stayea_pms_folio_items" USING btree ("folio_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_folio_items_partner_idx" ON "stayea_pms_folio_items" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_folio_items_type_idx" ON "stayea_pms_folio_items" USING btree ("item_type");--> statement-breakpoint
CREATE INDEX "stayea_pms_payments_folio_idx" ON "stayea_pms_folio_payments" USING btree ("folio_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_payments_partner_idx" ON "stayea_pms_folio_payments" USING btree ("partner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_pms_folios_number_idx" ON "stayea_pms_folios" USING btree ("folio_number");--> statement-breakpoint
CREATE INDEX "stayea_pms_folios_partner_idx" ON "stayea_pms_folios" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_folios_res_idx" ON "stayea_pms_folios" USING btree ("reservation_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_folios_status_idx" ON "stayea_pms_folios" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stayea_pms_inv_tx_partner_idx" ON "stayea_pms_inventory_transactions" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_inv_tx_item_idx" ON "stayea_pms_inventory_transactions" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_inv_tx_created_idx" ON "stayea_pms_inventory_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_pms_reservations_code_idx" ON "stayea_pms_reservations" USING btree ("reservation_code");--> statement-breakpoint
CREATE INDEX "stayea_pms_reservations_partner_idx" ON "stayea_pms_reservations" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_reservations_room_idx" ON "stayea_pms_reservations" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_reservations_status_idx" ON "stayea_pms_reservations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "stayea_pms_reservations_dates_idx" ON "stayea_pms_reservations" USING btree ("expected_check_in","expected_check_out");--> statement-breakpoint
CREATE INDEX "stayea_pms_room_types_partner_idx" ON "stayea_pms_room_types" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_room_types_service_idx" ON "stayea_pms_room_types" USING btree ("service_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_pms_rooms_partner_number_idx" ON "stayea_pms_rooms" USING btree ("partner_id","room_number");--> statement-breakpoint
CREATE INDEX "stayea_pms_rooms_partner_idx" ON "stayea_pms_rooms" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_rooms_type_idx" ON "stayea_pms_rooms" USING btree ("room_type_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_rooms_status_idx" ON "stayea_pms_rooms" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_pms_service_items_partner_code_idx" ON "stayea_pms_service_items" USING btree ("partner_id","code");--> statement-breakpoint
CREATE INDEX "stayea_pms_service_items_partner_idx" ON "stayea_pms_service_items" USING btree ("partner_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_service_items_category_idx" ON "stayea_pms_service_items" USING btree ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_pms_staff_partner_user_idx" ON "stayea_pms_staff_roles" USING btree ("partner_id","user_id");--> statement-breakpoint
CREATE INDEX "stayea_pms_staff_partner_idx" ON "stayea_pms_staff_roles" USING btree ("partner_id");
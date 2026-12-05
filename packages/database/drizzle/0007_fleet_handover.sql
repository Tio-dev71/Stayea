CREATE TABLE "stayea_fleet_vehicles" (
	"id" text PRIMARY KEY NOT NULL,
	"service_id" text NOT NULL,
	"plate" text NOT NULL,
	"insurance_until" text NOT NULL,
	"verified_by" text,
	"verified_at" timestamp with time zone,
	"registration_reference" text NOT NULL,
	"status" text DEFAULT 'available' NOT NULL,
	CONSTRAINT "stayea_fleet_vehicles_plate_unique" UNIQUE("plate")
);
--> statement-breakpoint
CREATE TABLE "stayea_rental_handovers" (
	"order_id" text PRIMARY KEY NOT NULL,
	"vehicle_id" text NOT NULL,
	"contract_reference" text NOT NULL,
	"pickup_location" text NOT NULL,
	"checked_by" text NOT NULL,
	"handed_over_at" timestamp with time zone DEFAULT now() NOT NULL,
	"returned_at" timestamp with time zone,
	"return_note" text
);
--> statement-breakpoint
ALTER TABLE "stayea_fleet_vehicles" ADD CONSTRAINT "stayea_fleet_vehicles_service_id_stayea_partner_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."stayea_partner_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_rental_handovers" ADD CONSTRAINT "stayea_rental_handovers_order_id_stayea_partner_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."stayea_partner_orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stayea_rental_handovers" ADD CONSTRAINT "stayea_rental_handovers_vehicle_id_stayea_fleet_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."stayea_fleet_vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stayea_fleet_service_idx" ON "stayea_fleet_vehicles" USING btree ("service_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stayea_rental_vehicle_handover_idx" ON "stayea_rental_handovers" USING btree ("vehicle_id","handed_over_at");
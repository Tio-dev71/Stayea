ALTER TABLE stayea_bookings ADD COLUMN quantity integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE stayea_rental_handovers
  DROP CONSTRAINT stayea_rental_handovers_pkey,
  ADD CONSTRAINT stayea_rental_handovers_pkey PRIMARY KEY (order_id, vehicle_id);

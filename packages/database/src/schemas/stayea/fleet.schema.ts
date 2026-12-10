import { sql } from 'drizzle-orm'
import { index, pgTable, primaryKey, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

import { partnerOrdersTable, partnerServicesTable } from './partner.schema'

export const fleetVehiclesTable = pgTable(
  'stayea_fleet_vehicles',
  {
    id: text('id').primaryKey(),
    serviceId: text('service_id')
      .notNull()
      .references(() => partnerServicesTable.id),
    plate: text('plate').notNull().unique(),
    insuranceUntil: text('insurance_until').notNull(),
    verifiedBy: text('verified_by'),
    verifiedAt: timestamp('verified_at', { withTimezone: true }),
    registrationReference: text('registration_reference').notNull(),
    status: text('status', { enum: ['available', 'maintenance', 'rented'] })
      .notNull()
      .default('available'),
  },
  (t) => [index('stayea_fleet_service_idx').on(t.serviceId)],
)

export const rentalHandoversTable = pgTable(
  'stayea_rental_handovers',
  {
    orderId: text('order_id')
      .notNull()
      .references(() => partnerOrdersTable.id),
    vehicleId: text('vehicle_id')
      .notNull()
      .references(() => fleetVehiclesTable.id),
    contractReference: text('contract_reference').notNull(),
    pickupLocation: text('pickup_location').notNull(),
    checkedBy: text('checked_by').notNull(),
    handedOverAt: timestamp('handed_over_at', { withTimezone: true }).notNull().defaultNow(),
    returnedAt: timestamp('returned_at', { withTimezone: true }),
    returnNote: text('return_note'),
  },
  (t) => [
    primaryKey({ columns: [t.orderId, t.vehicleId], name: 'stayea_rental_handovers_pkey' }),
    uniqueIndex('stayea_rental_vehicle_handover_idx').on(t.vehicleId, t.handedOverAt),
    uniqueIndex('stayea_rental_active_vehicle_idx')
      .on(t.vehicleId)
      .where(sql`${t.returnedAt} IS NULL`),
  ],
)

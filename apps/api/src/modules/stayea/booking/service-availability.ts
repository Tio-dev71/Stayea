import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common'
import {
  stayeaPmsRoomTypesTable,
  stayeaPmsRoomsTable,
  stayeaPmsReservationsTable,
  fleetVehiclesTable,
  rentalHandoversTable,
  partnerInventoryTable,
  partnerOrdersTable,
  partnerProfilesTable,
  partnerServicesTable,
  stayeaAccommodationsTable,
  stayeaBookingsTable,
} from '@workspace/database'
import { and, eq, gte, lte, inArray, isNull, notInArray, sql } from 'drizzle-orm'

import type { DrizzleDb } from '@/app/database/db.port'

const dayMs = 86_400_000
export function businessDate(when = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(when)
}

export function calendarTime(value: string) {
  const time = Date.parse(value)
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== value
  ) {
    throw new BadRequestException('Ngày không hợp lệ. Vui lòng dùng YYYY-MM-DD.')
  }
  return time
}

export function isDailyUnit(unit: string | null | undefined) {
  return /ngày|day/i.test((unit ?? '').normalize('NFC'))
}

export function lockSupply(db: DrizzleDb, id: string) {
  return db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${id}, 0))`)
}

// Prices and occupancy stay constant between consecutive inventory or reservation boundaries.
function collectPeriod(changes: Set<number> | undefined, start: string, end: string) {
  if (!changes) return
  const from = Date.parse(start)
  changes.add(from)
  changes.add(Math.max(from + dayMs, Date.parse(end)))
}

// Linked partner orders mirror their customer booking, so count that inventory only once.
export async function occupiedUnits(
  db: DrizzleDb,
  id: string,
  first: string,
  last: string,
  changes?: Set<number>,
) {
  const bookings = await db
    .select({ start: stayeaBookingsTable.startDate, end: stayeaBookingsTable.endDate, quantity: stayeaBookingsTable.quantity })
    .from(stayeaBookingsTable)
    .where(
      and(
        inArray(stayeaBookingsTable.status, ['pending', 'confirmed', 'completed']),
        lte(stayeaBookingsTable.startDate, last),
        gte(stayeaBookingsTable.endDate, first),
        sql`CASE WHEN ${stayeaBookingsTable.bookingType} IN ('stay','combo') THEN ${stayeaBookingsTable.details}->>'stayId'
        WHEN ${stayeaBookingsTable.bookingType} = 'transport' THEN coalesce(${stayeaBookingsTable.details}->>'serviceId', ${stayeaBookingsTable.details}->>'stayId', ${stayeaBookingsTable.details}->'metadata'->>'catalogItemId') END = ${id}`,
      ),
    )
  const orders = await db
    .select({
      start: partnerOrdersTable.startDate,
      end: partnerOrdersTable.endDate,
      quantity: partnerOrdersTable.quantity,
    })
    .from(partnerOrdersTable)
    .where(
      and(
        eq(partnerOrdersTable.serviceId, id),
        isNull(partnerOrdersTable.bookingId),
        // Exclude unapproved public draft orders (pending_admin) so unauthenticated callers
        // cannot lock out supply indefinitely before Admin approval.
        notInArray(partnerOrdersTable.status, ['pending_admin', 'cancelled', 'partner_rejected']),
        lte(partnerOrdersTable.startDate, last),
        sql`coalesce(${partnerOrdersTable.endDate}, ${partnerOrdersTable.startDate}) >= ${first}`,
      ),
    )
  const periods = [...bookings, ...orders]
  for (const p of periods) collectPeriod(changes, p.start, p.end || p.start)
  return (date: string) =>
    periods.reduce((sum, p) => {
      const end = p.end || p.start
      return (
        sum +
        (p.start <= date && (date < end || (p.start === end && date === end)) ? p.quantity : 0)
      )
    }, 0)
}

// A linked PMS contributes its physical ceiling. Marketplace stays are already counted by occupiedUnits.
export async function physicalCapacity(
  db: DrizzleDb,
  serviceId: string,
  owner: string,
  first: string,
  last: string,
  changes?: Set<number>,
) {
  const types = await db
    .select({ id: stayeaPmsRoomTypesTable.id })
    .from(stayeaPmsRoomTypesTable)
    .where(
      and(
        eq(stayeaPmsRoomTypesTable.serviceId, serviceId),
        eq(stayeaPmsRoomTypesTable.partnerId, owner),
      ),
    )
  if (types.length === 0) return () => Infinity
  const ids = types.map((t) => t.id)
  const rooms = await db
    .select({ id: stayeaPmsRoomsTable.id })
    .from(stayeaPmsRoomsTable)
    .where(
      and(
        eq(stayeaPmsRoomsTable.partnerId, owner),
        inArray(stayeaPmsRoomsTable.roomTypeId, ids),
        sql`${stayeaPmsRoomsTable.status} <> 'maintenance'`,
      ),
    )
  const local = await db
    .select({
      start: stayeaPmsReservationsTable.expectedCheckIn,
      end: stayeaPmsReservationsTable.expectedCheckOut,
    })
    .from(stayeaPmsReservationsTable)
    .where(
      and(
        eq(stayeaPmsReservationsTable.partnerId, owner),
        inArray(stayeaPmsReservationsTable.roomTypeId, ids),
        isNull(stayeaPmsReservationsTable.bookingId),
        inArray(stayeaPmsReservationsTable.status, ['confirmed', 'checked_in']),
        lte(stayeaPmsReservationsTable.expectedCheckIn, new Date(last + 'T23:59:59.999+07:00')),
        gte(stayeaPmsReservationsTable.expectedCheckOut, new Date(first + 'T00:00:00+07:00')),
      ),
    )
  const stays = local.map((r) => ({ start: businessDate(r.start), end: businessDate(r.end) }))
  for (const r of stays) collectPeriod(changes, r.start, r.end)
  return (date: string) =>
    rooms.length - stays.filter((r) => r.start <= date && (date < r.end || date === r.start)).length
}

// A vehicle still out beyond its scheduled return cannot be promised again until it comes back.
export async function fleetCapacity(db: DrizzleDb, id: string, requiresVerifiedFleet = false) {
  const vehicles = await db
    .select()
    .from(fleetVehiclesTable)
    .where(eq(fleetVehiclesTable.serviceId, id))
  if (vehicles.length === 0) return () => (requiresVerifiedFleet ? 0 : Infinity)
  const open = await db
    .select({
      id: rentalHandoversTable.vehicleId,
      start: partnerOrdersTable.startDate,
      end: partnerOrdersTable.endDate,
    })
    .from(rentalHandoversTable)
    .innerJoin(partnerOrdersTable, eq(partnerOrdersTable.id, rentalHandoversTable.orderId))
    .where(and(eq(partnerOrdersTable.serviceId, id), isNull(rentalHandoversTable.returnedAt)))
  const today = businessDate()
  const overdue = new Set(
    open
      .filter((o) => (o.end || o.start) < today || (o.end === today && o.start < today))
      .map((o) => o.id),
  )
  return (date: string, insuranceDate = date) =>
    vehicles.filter(
      (v) =>
        v.verifiedAt &&
        v.status !== 'maintenance' &&
        v.insuranceUntil >= insuranceDate &&
        !overdue.has(v.id),
    ).length
}

export async function checkSupply(
  db: DrizzleDb,
  id: string,
  kind: 'stay' | 'transport',
  start: string,
  end: string,
  guests: number,
  quantity = 1,
) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) throw new BadRequestException("Số lượng phải từ 1 đến 99.")
  const begin = calendarTime(start)
  const finish = calendarTime(end)
  if (start < businessDate() || finish < begin || (kind === 'stay' && finish === begin)) {
    throw new BadRequestException('Kiểm tra lại ngày nhận và ngày trả.')
  }
  await lockSupply(db, id)
  const [service] = await db
    .select()
    .from(partnerServicesTable)
    .where(eq(partnerServicesTable.id, id))
    .limit(1)
  const [stay] =
    !service && kind === 'stay'
      ? await db
          .select()
          .from(stayeaAccommodationsTable)
          .where(eq(stayeaAccommodationsTable.id, id))
          .limit(1)
      : []
  if (!service && !stay) throw new NotFoundException('Dịch vụ không còn trong danh mục.')
  if (service) {
    const [partner] = await db
      .select({ status: partnerProfilesTable.status })
      .from(partnerProfilesTable)
      .where(eq(partnerProfilesTable.id, service.partnerId))
      .limit(1)
    if (
      service.serviceType !== kind ||
      service.status !== 'active' ||
      partner?.status !== 'approved'
    ) {
      throw new ConflictException('Dịch vụ chưa mở bán.')
    }
  }
  const maxGuests = Number(service?.attributes.maxGuests ?? stay?.maxGuests)
  if (maxGuests > 0 && guests > maxGuests * quantity)
    throw new BadRequestException('Số khách vượt sức chứa.')
  const daily = kind === 'stay' || isDailyUnit(service?.unit)
  if (!daily && quantity !== 1) throw new BadRequestException("Mỗi lần đặt dịch vụ theo chuyến áp dụng cho một chuyến.")
  if (!daily && end !== start)
    throw new BadRequestException('Dịch vụ theo chuyến cần ngày đón và trả trùng nhau.')
  const periods = Math.max(1, (finish - begin) / dayMs)
  const last = new Date(begin + (periods - 1) * dayMs).toISOString().slice(0, 10)
  const rows = await db
    .select()
    .from(partnerInventoryTable)
    .where(
      and(
        eq(partnerInventoryTable.serviceId, id),
        gte(partnerInventoryTable.date, start),
        lte(partnerInventoryTable.date, last),
      ),
    )
  const byDate = new Map(rows.map((r) => [r.date, r]))
  const changes = new Set([begin])
  for (const row of rows) collectPeriod(changes, row.date, row.date)
  const occupied = await occupiedUnits(db, id, start, last, changes)
  const attributes = service?.attributes as { totalUnits?: number; capacity?: number } | undefined
  const capacity = Number(attributes?.totalUnits ?? attributes?.capacity ?? 1)
  const physical =
    kind === 'transport'
      ? await fleetCapacity(db, id, service?.attributes.requiresVerifiedFleet === true)
      : service
        ? await physicalCapacity(db, id, service.partnerId, start, last, changes)
        : () => Infinity
  let amount = 0
  const until = begin + periods * dayMs
  const boundaries = [...changes].filter((t) => begin <= t && t < until).toSorted((a, b) => a - b)
  for (const [index, time] of boundaries.entries()) {
    const date = new Date(time).toISOString().slice(0, 10)
    const nights = ((boundaries[index + 1] ?? until) - time) / dayMs
    const row = byDate.get(date)
    const available =
      Math.min(row?.totalSlots ?? capacity, physical(date, end)) -
      (row?.bookedSlots ?? 0) -
      occupied(date)
    if (row?.isAvailable === false || !Number.isSafeInteger(available) || available < quantity) {
      throw new ConflictException(
        `Ngày ${date} không còn đủ ${kind === 'stay' ? 'phòng/căn' : 'xe'}.`,
      )
    }
    const rate = Number(row?.priceOverride ?? service?.price ?? stay?.pricePerNight)
    if (!Number.isFinite(rate) || rate <= 0)
      throw new ConflictException('Đối tác chưa công bố giá hợp lệ.')
    amount += rate * quantity * nights
  }
  return {
    amount,
    service,
    title: service?.title ?? stay!.title,
    location: service?.location ?? stay!.location,
  }
}

import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { EventEmitter2 } from '@nestjs/event-emitter'
import {
  fleetVehiclesTable,
  partnerOrdersTable,
  partnerProfilesTable,
  partnerServicesTable,
  rentalHandoversTable,
  stayeaBookingsTable,
} from '@workspace/database'
import { and, eq, inArray, ne, sql } from 'drizzle-orm'

import { DB_TOKEN } from '@/app/database/db.port';
import type { DrizzleDb } from '@/app/database/db.port';

import { businessDate, calendarTime, lockSupply } from '@/modules/stayea/booking/service-availability'

@Injectable()
export class StayeaFleetService {
  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  private async service(db: DrizzleDb, partnerId: string, serviceId: string) {
    const [service] = await db
      .select()
      .from(partnerServicesTable)
      .where(
        and(eq(partnerServicesTable.id, serviceId), eq(partnerServicesTable.partnerId, partnerId)),
      )
    if (!service || service.status === 'archived' || service.serviceType !== 'transport')
      throw new NotFoundException('Không tìm thấy dịch vụ xe của đối tác.')
    return service
  }

  async list(partnerId: string, serviceId: string) {
    await this.service(this.db, partnerId, serviceId)
    return this.db
      .select()
      .from(fleetVehiclesTable)
      .where(eq(fleetVehiclesTable.serviceId, serviceId))
      .orderBy(fleetVehiclesTable.plate)
  }

  async openOrderHandovers(partnerId: string, serviceId: string) {
    await this.service(this.db, partnerId, serviceId)
    return this.db.select({
      orderId: rentalHandoversTable.orderId,
      vehicleId: rentalHandoversTable.vehicleId,
      returnedAt: rentalHandoversTable.returnedAt,
    }).from(rentalHandoversTable)
      .innerJoin(partnerOrdersTable, eq(partnerOrdersTable.id, rentalHandoversTable.orderId))
      .where(and(eq(partnerOrdersTable.serviceId, serviceId), eq(partnerOrdersTable.status, 'in_progress')))
  }

  async reviewList(partnerId: string) {
    return this.db
      .select({
        id: fleetVehiclesTable.id,
        plate: fleetVehiclesTable.plate,
        status: fleetVehiclesTable.status,
        registrationReference: fleetVehiclesTable.registrationReference,
        insuranceUntil: fleetVehiclesTable.insuranceUntil,
        verifiedAt: fleetVehiclesTable.verifiedAt,
        serviceId: partnerServicesTable.id,
        serviceTitle: partnerServicesTable.title,
      })
      .from(fleetVehiclesTable)
      .innerJoin(partnerServicesTable, eq(partnerServicesTable.id, fleetVehiclesTable.serviceId))
      .where(and(eq(partnerServicesTable.partnerId, partnerId), ne(partnerServicesTable.status, 'archived')))
      .orderBy(sql`${fleetVehiclesTable.verifiedAt} is not null`, fleetVehiclesTable.plate)
  }

  async listAllForAdmin() {
    return this.db
      .select({
        id: fleetVehiclesTable.id,
        plate: fleetVehiclesTable.plate,
        status: fleetVehiclesTable.status,
        registrationReference: fleetVehiclesTable.registrationReference,
        insuranceUntil: fleetVehiclesTable.insuranceUntil,
        verifiedAt: fleetVehiclesTable.verifiedAt,
        verifiedBy: fleetVehiclesTable.verifiedBy,
        serviceId: partnerServicesTable.id,
        serviceTitle: partnerServicesTable.title,
        partnerId: partnerProfilesTable.id,
        partnerName: partnerProfilesTable.businessName,
        partnerStatus: partnerProfilesTable.status,
      })
      .from(fleetVehiclesTable)
      .innerJoin(partnerServicesTable, eq(partnerServicesTable.id, fleetVehiclesTable.serviceId))
      .innerJoin(partnerProfilesTable, eq(partnerProfilesTable.id, partnerServicesTable.partnerId))
      .where(ne(partnerServicesTable.status, 'archived'))
      .orderBy(sql`${fleetVehiclesTable.verifiedAt} is not null`, fleetVehiclesTable.plate)
  }

  async verify(
    partnerId: string,
    vehicleId: string,
    reviewer: string,
    registrationReference: string,
    insuranceUntil: string,
  ) {
    const [verified] = await this.db
      .update(fleetVehiclesTable)
      .set({ verifiedAt: new Date(), verifiedBy: reviewer })
      .where(
        and(
          eq(fleetVehiclesTable.id, vehicleId),
          eq(fleetVehiclesTable.registrationReference, registrationReference),
          eq(fleetVehiclesTable.insuranceUntil, insuranceUntil),
          sql`${fleetVehiclesTable.insuranceUntil} >= ${businessDate()}`,
          sql`${fleetVehiclesTable.serviceId} in (select ${partnerServicesTable.id} from ${partnerServicesTable} where ${partnerServicesTable.partnerId} = ${partnerId} and ${partnerServicesTable.status} <> 'archived')`,
        ),
      )
      .returning()
    if (!verified) throw new ConflictException('Hồ sơ đã thay đổi, hết hạn hoặc sai đối tác.')
    this.eventEmitter?.emit('stayea.fleet.updated', {
      partnerId,
      serviceId: verified.serviceId,
      vehicleId: verified.id,
      plate: verified.plate,
      action: 'verified',
    })
    return verified
  }

  async save(
    partnerId: string,
    serviceId: string,
    input: {
      plate: string
      insuranceUntil: string
      registrationReference: string
      maintenance: boolean
    },
  ) {
    const plate = String(input.plate ?? '')
      .toUpperCase()
      .replaceAll(/[\s.-]/g, '')
    const ref = String(input.registrationReference ?? '').trim()
    if (!/^[A-Z0-9]{4,16}$/.test(plate) || !ref || typeof input.maintenance !== 'boolean')
      throw new BadRequestException('Kiểm tra biển số, hồ sơ đăng ký và trạng thái xe.')
    calendarTime(input.insuranceUntil)
    return this.db.transaction(async (tx) => {
      await lockSupply(tx, serviceId)
      await this.service(tx, partnerId, serviceId)
      const [vehicle] = await tx
        .select()
        .from(fleetVehiclesTable)
        .where(eq(fleetVehiclesTable.plate, plate))
        .for('update')
      const values = {
        registrationReference: ref,
        insuranceUntil: input.insuranceUntil,
        status: input.maintenance ? ('maintenance' as const) : ('available' as const),
      }
      if (vehicle) {
        const moving = vehicle.serviceId !== serviceId
        if (vehicle.status === 'rented') throw new ConflictException('Xe đang được cho thuê.')
        if (moving) {
          // Reuse the same vehicle ID so previous contracts still refer to the correct vehicle.
          const [previous] = await tx.select({ id: partnerServicesTable.id }).from(partnerServicesTable)
            .where(and(
              eq(partnerServicesTable.id, vehicle.serviceId),
              eq(partnerServicesTable.partnerId, partnerId),
              eq(partnerServicesTable.status, 'archived'),
            ))
          if (!previous) throw new ConflictException('Xe đã được đăng ký ở dịch vụ khác.')
        }
        return (
          await tx
            .update(fleetVehiclesTable)
            .set({
              ...values,
              serviceId,
              ...(moving || ref !== vehicle.registrationReference ||
              input.insuranceUntil !== vehicle.insuranceUntil
                ? { verifiedAt: null, verifiedBy: null }
                : {}),
            })
            .where(eq(fleetVehiclesTable.id, vehicle.id))
            .returning()
        )[0]
      }
      const [added] = await tx
        .insert(fleetVehiclesTable)
        .values({ id: crypto.randomUUID(), serviceId, plate, ...values })
        .onConflictDoNothing()
        .returning()
      if (!added) throw new ConflictException('Biển số đã được đăng ký.')
      return added
    }).then((saved) => {
      if (saved) {
        this.eventEmitter?.emit('stayea.fleet.updated', {
          partnerId,
          serviceId,
          vehicleId: saved.id,
          plate: saved.plate,
          action: 'saved',
        })
      }
      return saved
    })
  }

  async handover(
    partnerId: string,
    userId: string,
    orderId: string,
    input: {
      vehicleId: string
      contractReference: string
      pickupLocation: string
      driverChecked: boolean
    },
  ) {
    if (
      input.driverChecked !== true ||
      !input.contractReference?.trim() ||
      !input.pickupLocation?.trim()
    )
      throw new BadRequestException('Cần xác nhận điều kiện người lái, hợp đồng và điểm giao.')
    return this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(partnerOrdersTable)
        .where(and(eq(partnerOrdersTable.id, orderId), eq(partnerOrdersTable.partnerId, partnerId)))
        .limit(1)
      if (!order) throw new NotFoundException('Không tìm thấy đơn.')
      await lockSupply(tx, order.serviceId)
      const handovers = await tx
        .select()
        .from(rentalHandoversTable)
        .where(eq(rentalHandoversTable.orderId, orderId))
      const existing = handovers.find(row => row.vehicleId === input.vehicleId)
      if (existing) return existing
      if (handovers.length >= order.quantity) throw new ConflictException('Đã giao đủ số xe của đơn.')
      if (order.bookingId) {
        const [booking] = await tx
          .select()
          .from(stayeaBookingsTable)
          .where(eq(stayeaBookingsTable.id, order.bookingId))
          .limit(1)
          .for('update')
        if (booking?.status !== 'confirmed')
          throw new ConflictException('Đơn đặt chưa được xác nhận.')
      }
      const today = businessDate()
      const last = order.endDate || order.startDate
      if (order.startDate > today || last < today || (last === today && order.startDate < today))
        throw new BadRequestException('Ngày giao nằm ngoài lịch thuê.')
      const [vehicle] = await tx
        .select()
        .from(fleetVehiclesTable)
        .where(
          and(
            eq(fleetVehiclesTable.id, input.vehicleId),
            eq(fleetVehiclesTable.serviceId, order.serviceId),
          ),
        )
        .limit(1)
      if (
        !vehicle ||
        !vehicle.verifiedAt ||
        vehicle.status !== 'available' ||
        vehicle.insuranceUntil < (order.endDate || today)
      )
        throw new ConflictException('Xe không sẵn sàng hoặc bảo hiểm hết hạn trước khi trả.')
      const [started] = await tx
        .update(partnerOrdersTable)
        .set({ status: 'in_progress' })
        .where(
          and(
            eq(partnerOrdersTable.id, orderId),
            inArray(partnerOrdersTable.status, ['partner_accepted', 'in_progress']),
          ),
        )
        .returning()
      if (!started) throw new ConflictException('Chỉ giao xe sau khi đối tác nhận đơn.')
      await tx
        .update(fleetVehiclesTable)
        .set({ status: 'rented' })
        .where(eq(fleetVehiclesTable.id, vehicle.id))
      return (
        await tx
          .insert(rentalHandoversTable)
          .values({
            orderId,
            vehicleId: vehicle.id,
            checkedBy: userId,
            contractReference: input.contractReference.trim(),
            pickupLocation: input.pickupLocation.trim(),
          })
          .returning()
      )[0]
    }).then((handover) => {
      if (handover) {
        this.eventEmitter?.emit('stayea.fleet.updated', {
          partnerId,
          orderId,
          vehicleId: handover.vehicleId,
          action: 'handover',
        })
      }
      return handover
    })
  }

  async receive(
    partnerId: string,
    orderId: string,
    input: { vehicleId?: string; note: string; maintenance: boolean; cashCollected: boolean },
  ) {
    if (!input.note?.trim() || typeof input.maintenance !== 'boolean')
      throw new BadRequestException('Vui lòng ghi tình trạng xe khi nhận lại.')
    return this.db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(partnerOrdersTable)
        .where(and(eq(partnerOrdersTable.id, orderId), eq(partnerOrdersTable.partnerId, partnerId)))
      if (!order) throw new NotFoundException('Không tìm thấy đơn.')
      await lockSupply(tx, order.serviceId)
      const handovers = await tx
        .select()
        .from(rentalHandoversTable)
        .where(eq(rentalHandoversTable.orderId, orderId))
      if (order.quantity > 1 && !input.vehicleId) throw new BadRequestException('Chọn biển số xe trả.')
      const handover = input.vehicleId ? handovers.find(h => h.vehicleId === input.vehicleId) : handovers[0]
      if (!handover) throw new ConflictException('Xe chưa được bàn giao.')
      if (handover.returnedAt) return handover
      const finalReturn = handovers.length === order.quantity &&
        handovers.every(row => row.vehicleId === handover.vehicleId || row.returnedAt !== null)
      if (finalReturn && order.bookingId) {
        const [booking] = await tx
          .select()
          .from(stayeaBookingsTable)
          .where(eq(stayeaBookingsTable.id, order.bookingId))
          .limit(1)
          .for('update')
        if (!booking || booking.status !== 'confirmed')
          throw new ConflictException('Cần đối soát trạng thái đơn.')
        if (
          booking.paymentStatus !== 'paid' &&
          !(booking.paymentMethod === 'checkin' && input.cashCollected === true)
        )
          throw new BadRequestException('Cần xác nhận đã thu tiền trước khi đóng đơn.')
        await tx
          .update(stayeaBookingsTable)
          .set({ status: 'completed', paymentStatus: 'paid' })
          .where(eq(stayeaBookingsTable.id, booking.id))
      }
      await tx
        .update(fleetVehiclesTable)
        .set({ status: input.maintenance ? 'maintenance' : 'available' })
        .where(eq(fleetVehiclesTable.id, handover.vehicleId))
      if (finalReturn) await tx
        .update(partnerOrdersTable)
        .set({ status: 'completed' })
        .where(eq(partnerOrdersTable.id, order.id))
      return (
        await tx
          .update(rentalHandoversTable)
          .set({ returnedAt: new Date(), returnNote: input.note.trim() })
          .where(and(eq(rentalHandoversTable.orderId, orderId), eq(rentalHandoversTable.vehicleId, handover.vehicleId)))
          .returning()
      )[0]
    }).then((returned) => {
      if (returned) {
        this.eventEmitter?.emit('stayea.fleet.updated', {
          partnerId,
          orderId,
          vehicleId: returned.vehicleId,
          action: 'returned',
        })
      }
      return returned
    })
  }
}

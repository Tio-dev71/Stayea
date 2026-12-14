import { businessDate, calendarTime, lockSupply, occupiedUnits, physicalCapacity } from "../booking/service-availability.js"
import { randomUUID } from "node:crypto"
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common"
import { EventEmitter2 } from "@nestjs/event-emitter"
import {
  stayeaBookingsTable,
  partnerOrdersTable,
  partnerServicesTable,
  stayeaPmsAuditLogsTable,
  stayeaPmsFolioItemsTable,
  stayeaPmsFolioPaymentsTable,
  stayeaPmsFoliosTable,
  stayeaPmsInventoryTransactionsTable,
  stayeaPmsReservationsTable,
  stayeaPmsRoomsTable,
  stayeaPmsRoomTypesTable,
  stayeaPmsServiceItemsTable,
  stayeaPmsStaffRolesTable,
} from "@workspace/database"
import { and, desc, eq, gte, inArray, lte, ne, or, sql } from "drizzle-orm"

import { DB_TOKEN } from "@/app/database/db.port"
import type { DrizzleDb } from "@/app/database/db.port"
import type {
  CheckInDto,
  CheckOutDto,
  CreatePmsServiceItemDto,
  CreateReservationDto,
  CreateRoomDto,
  CreateRoomTypeDto,
  PostServiceItemDto,
  RecordFolioPaymentDto,
  StockAdjustmentDto,
  TransferRoomDto,
  UpdateRoomStatusDto,
} from "@/modules/stayea/pms/dtos/pms.dto"

function generateUid(prefix: string) {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`
}

function generateCode(prefix: string) {
  const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, "")
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `${prefix}-${dateStr}-${rand}`
}

@Injectable()
export class StayeaPmsService {
  private readonly logger = new Logger(StayeaPmsService.name)

  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly eventEmitter?: EventEmitter2
  ) {}

  // -------------------------------------------------------------
  // 1. Room Types & Physical Rooms
  // -------------------------------------------------------------

  async getRoomTypes(partnerId: string) {
    return this.db
      .select()
      .from(stayeaPmsRoomTypesTable)
      .where(eq(stayeaPmsRoomTypesTable.partnerId, partnerId))
      .orderBy(stayeaPmsRoomTypesTable.name)
  }

  async createRoomType(partnerId: string, dto: CreateRoomTypeDto) {
    if (dto.serviceId) {
      const [ownedService] = await this.db
        .select({ id: partnerServicesTable.id })
        .from(partnerServicesTable)
        .where(
          and(
            eq(partnerServicesTable.id, dto.serviceId),
            eq(partnerServicesTable.partnerId, partnerId),
            ne(partnerServicesTable.status, "archived")
          )
        )
        .limit(1)
      if (!ownedService) {
        throw new NotFoundException("Dịch vụ liên kết không tồn tại hoặc không thuộc cơ sở này.")
      }
    }

    const id = generateUid("rt")
    const [created] = await this.db
      .insert(stayeaPmsRoomTypesTable)
      .values({
        id,
        partnerId,
        serviceId: dto.serviceId || null,
        name: dto.name,
        code: dto.code.toUpperCase(),
        basePrice: dto.basePrice.toString(),
        hourlyPrice: (dto.hourlyPrice || 0).toString(),
        maxOccupancy: dto.maxOccupancy ?? 2,
        maxAdults: dto.maxAdults ?? 2,
        maxChildren: dto.maxChildren ?? 1,
        amenities: dto.amenities || [],
        description: dto.description || null,
      })
      .returning()

    return created
  }

  async getRooms(
    partnerId: string,
    query?: { floor?: string; status?: string; housekeepingStatus?: string }
  ) {
    const conditions = [eq(stayeaPmsRoomsTable.partnerId, partnerId)]

    if (query?.floor) conditions.push(eq(stayeaPmsRoomsTable.floor, query.floor))
    if (query?.status) conditions.push(eq(stayeaPmsRoomsTable.status, query.status as any))
    if (query?.housekeepingStatus) {
      conditions.push(
        eq(stayeaPmsRoomsTable.housekeepingStatus, query.housekeepingStatus as any)
      )
    }

    const rooms = await this.db
      .select({
        room: stayeaPmsRoomsTable,
        roomType: stayeaPmsRoomTypesTable,
      })
      .from(stayeaPmsRoomsTable)
      .innerJoin(
        stayeaPmsRoomTypesTable,
        eq(stayeaPmsRoomsTable.roomTypeId, stayeaPmsRoomTypesTable.id)
      )
      .where(and(...conditions))
      .orderBy(stayeaPmsRoomsTable.floor, stayeaPmsRoomsTable.roomNumber)

    return rooms.map((r) => ({
      ...r.room,
      roomTypeName: r.roomType.name,
      roomTypeCode: r.roomType.code,
      basePrice: r.roomType.basePrice,
      maxOccupancy: r.roomType.maxOccupancy,
    }))
  }

  async createRoom(partnerId: string, dto: CreateRoomDto) {
    const [ownedRoomType] = await this.db
      .select({ id: stayeaPmsRoomTypesTable.id })
      .from(stayeaPmsRoomTypesTable)
      .where(
        and(
          eq(stayeaPmsRoomTypesTable.id, dto.roomTypeId),
          eq(stayeaPmsRoomTypesTable.partnerId, partnerId)
        )
      )
      .limit(1)
    if (!ownedRoomType) {
      throw new NotFoundException("Hạng phòng không tồn tại hoặc không thuộc cơ sở này.")
    }

    // Check duplicate room number in property
    const existing = await this.db
      .select({ id: stayeaPmsRoomsTable.id })
      .from(stayeaPmsRoomsTable)
      .where(
        and(
          eq(stayeaPmsRoomsTable.partnerId, partnerId),
          eq(stayeaPmsRoomsTable.roomNumber, dto.roomNumber)
        )
      )
      .limit(1)

    if (existing.length > 0) {
      throw new ConflictException(`Phòng số ${dto.roomNumber} đã tồn tại trong cơ sở này`)
    }

    const id = generateUid("rm")
    const [created] = await this.db
      .insert(stayeaPmsRoomsTable)
      .values({
        id,
        partnerId,
        roomTypeId: dto.roomTypeId,
        roomNumber: dto.roomNumber,
        floor: dto.floor || "1",
        status: dto.status || "vacant_clean",
        housekeepingStatus: "clean",
        note: dto.note || null,
      })
      .returning()

    return created
  }

  async updateRoom(
    partnerId: string,
    roomId: string,
    dto: UpdateRoomStatusDto,
    staffName: string
  ) {
    const [room] = await this.db
      .select()
      .from(stayeaPmsRoomsTable)
      .where(
        and(eq(stayeaPmsRoomsTable.id, roomId), eq(stayeaPmsRoomsTable.partnerId, partnerId))
      )
      .limit(1)

    if (!room) throw new NotFoundException(`Không tìm thấy phòng #${roomId}`)

    const updateData: Partial<typeof stayeaPmsRoomsTable.$inferInsert> = {}

    if (dto.status) updateData.status = dto.status
    if (dto.housekeepingStatus) {
      updateData.housekeepingStatus = dto.housekeepingStatus
      updateData.housekeepingUpdatedAt = new Date()
      if (dto.housekeepingAssignedTo) {
        updateData.housekeepingAssignedTo = dto.housekeepingAssignedTo
      }
      // If room is cleaned, change to vacant_clean if vacant_dirty
      if (dto.housekeepingStatus === "clean" && room.status === "vacant_dirty") {
        updateData.status = "vacant_clean"
      }
    }
    if (dto.note !== undefined) updateData.note = dto.note

    const [updated] = await this.db
      .update(stayeaPmsRoomsTable)
      .set(updateData)
      .where(eq(stayeaPmsRoomsTable.id, roomId))
      .returning()

    this.logger.log(`Room #${roomId} updated by ${staffName}`)

    await this.db.insert(stayeaPmsAuditLogsTable).values({
      id: generateUid("audit"),
      partnerId,
      action: "update_room_status",
      entityType: "room",
      entityId: roomId,
      oldValues: { status: room.status, housekeepingStatus: room.housekeepingStatus },
      newValues: updateData as Record<string, unknown>,
      reason: dto.note || "Cập nhật trạng thái phòng",
      performedBy: staffName,
    })

    if (this.eventEmitter && updated) {
      this.eventEmitter.emit("stayea.pms.room.updated", {
        partnerId,
        roomId: updated.id,
        roomNumber: updated.roomNumber,
        status: updated.status,
        housekeepingStatus: updated.housekeepingStatus,
      })
    }

    return updated
  }

  // -------------------------------------------------------------
  // 2. Reservations & Front Desk Operations
  // -------------------------------------------------------------

  async getReservations(
    partnerId: string,
    query?: { status?: string; date?: string; roomId?: string }
  ) {
    const conditions = [eq(stayeaPmsReservationsTable.partnerId, partnerId)]

    if (query?.status) {
      conditions.push(eq(stayeaPmsReservationsTable.status, query.status as any))
    }
    if (query?.roomId) {
      conditions.push(eq(stayeaPmsReservationsTable.roomId, query.roomId))
    }

    const reservations = await this.db
      .select({
        reservation: stayeaPmsReservationsTable,
        room: stayeaPmsRoomsTable,
        roomType: stayeaPmsRoomTypesTable,
        folio: stayeaPmsFoliosTable,
      })
      .from(stayeaPmsReservationsTable)
      .leftJoin(
        stayeaPmsRoomsTable,
        eq(stayeaPmsReservationsTable.roomId, stayeaPmsRoomsTable.id)
      )
      .innerJoin(
        stayeaPmsRoomTypesTable,
        eq(stayeaPmsReservationsTable.roomTypeId, stayeaPmsRoomTypesTable.id)
      )
      .leftJoin(
        stayeaPmsFoliosTable,
        eq(stayeaPmsReservationsTable.id, stayeaPmsFoliosTable.reservationId)
      )
      .where(and(...conditions))
      .orderBy(desc(stayeaPmsReservationsTable.createdAt))

    return reservations.map((r) => ({
      ...r.reservation,
      roomNumber: r.room?.roomNumber,
      roomTypeName: r.roomType.name,
      folioId: r.folio?.id,
      folioTotal: r.folio?.totalAmount,
      folioPaid: r.folio?.paidAmount,
      folioRemaining: r.folio?.remainingBalance,
    }))
  }

  /**
   * Safe transaction: Create reservation with overlap & concurrency checking
   */
  async createReservation(
    partnerId: string,
    dto: CreateReservationDto,
    staffName: string
  ) {
    const checkInDate = new Date(dto.expectedCheckIn)
    const checkOutDate = new Date(dto.expectedCheckOut)

    if (Number.isNaN(checkInDate.getTime()) || Number.isNaN(checkOutDate.getTime())) {
      throw new BadRequestException("Ngày nhận phòng hoặc trả phòng không hợp lệ")
    }
    if (checkOutDate <= checkInDate) {
      throw new BadRequestException("Ngày trả phòng phải sau ngày nhận phòng")
    }

    const diffTime = calendarTime(businessDate(checkOutDate)) - calendarTime(businessDate(checkInDate))
    const totalNights = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)))

    const reservationId = generateUid("res")
    const reservationCode = generateCode("RES")
    const isImmediateCheckIn = Boolean(dto.isCheckInImmediately && dto.roomId)
    const resStatus = isImmediateCheckIn ? "checked_in" : "confirmed"
    const actualCheckIn = isImmediateCheckIn ? new Date() : null

    if (isImmediateCheckIn && (businessDate(checkInDate) > businessDate() || checkOutDate <= new Date())) throw new BadRequestException("Lịch lưu trú không phù hợp để nhận phòng ngay.")

    const result = await this.db.transaction(async (tx) => {
      let totalRoomCharges = dto.roomRate * totalNights
      let deposit = Number(dto.depositAmount || 0)
      let prepaid = false
      const [type] = await tx.select().from(stayeaPmsRoomTypesTable)
        .where(and(eq(stayeaPmsRoomTypesTable.id, dto.roomTypeId), eq(stayeaPmsRoomTypesTable.partnerId, partnerId))).limit(1)
      if (!type) throw new NotFoundException("Hạng phòng không thuộc cơ sở.")
      if ((dto.guestCount ?? 1) > type.maxOccupancy) throw new BadRequestException("Số khách vượt sức chứa hạng phòng.")
      if (dto.bookingId && !type.serviceId) throw new BadRequestException("Cần liên kết hạng phòng với dịch vụ đã đặt.")
      if (type.serviceId) {
        await lockSupply(tx, type.serviceId)
        const first = businessDate(checkInDate), end = businessDate(checkOutDate)
        if (dto.bookingId) {
          const [booking] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, dto.bookingId)).limit(1).for("update")
          if (booking?.details?.stayId !== type.serviceId || booking.status !== "confirmed" || first !== booking.startDate || end !== booking.endDate) {
            throw new ConflictException("Đơn sàn không khớp dịch vụ, ngày hoặc trạng thái xác nhận.")
          }
          totalRoomCharges = Number(booking.finalAmount)
          prepaid = booking.paymentStatus === "paid"
          if (prepaid) {
            if (deposit > 0) throw new ConflictException("Đơn đã thanh toán trên sàn.")
            deposit = totalRoomCharges
          }
          // Always verify that the marketplace booking belongs to this partner (not only on immediate check-in)
          const [ownedOrder] = await tx
            .select({ id: partnerOrdersTable.id, status: partnerOrdersTable.status })
            .from(partnerOrdersTable)
            .where(
              and(
                eq(partnerOrdersTable.bookingId, booking.id),
                eq(partnerOrdersTable.partnerId, partnerId)
              )
            )
            .limit(1)
          if (!ownedOrder) {
            throw new ConflictException("Đơn sàn không thuộc cơ sở đối tác này.")
          }

          if (isImmediateCheckIn) {
            const [accepted] = await tx.update(partnerOrdersTable).set({status: "in_progress"}).where(and(eq(partnerOrdersTable.bookingId, booking.id), eq(partnerOrdersTable.partnerId, partnerId), eq(partnerOrdersTable.status, "partner_accepted"))).returning()
            if (!accepted) throw new ConflictException("Đối tác chưa tiếp nhận đơn.")
          }
          const [assigned] = await tx.select({ id: stayeaPmsReservationsTable.id }).from(stayeaPmsReservationsTable).where(and(eq(stayeaPmsReservationsTable.bookingId, dto.bookingId),
            inArray(stayeaPmsReservationsTable.status, ["checked_in", "confirmed", "checked_out"]))).limit(1)
          if (assigned) throw new ConflictException("Đơn sàn đã có lượt lưu trú.")
        } else {
          const capacity = await physicalCapacity(tx, type.serviceId, partnerId, first, end)
          const booked = await occupiedUnits(tx, type.serviceId, first, end)
          for (let day = calendarTime(first); day < Math.max(calendarTime(first) + 86400000, calendarTime(end)); day += 86400000) {
            const date = new Date(day).toISOString().slice(0, 10)
            if (booked(date) >= capacity(date)) throw new ConflictException(`Phòng đã được giữ hết ngày ${date}.`)
          }
        }
      }
    // If a physical room is specified, verify no overlapping active reservations
    if (dto.roomId) {
      const [targetRoom] = await tx
        .select()
        .from(stayeaPmsRoomsTable)
        .where(
          and(
            eq(stayeaPmsRoomsTable.id, dto.roomId),
            eq(stayeaPmsRoomsTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!targetRoom) {
        throw new NotFoundException(`Không tìm thấy phòng #${dto.roomId}`)
      }

      if (targetRoom.roomTypeId !== dto.roomTypeId) throw new BadRequestException("Hạng phòng không khớp với phòng được chọn.")
      if (targetRoom.status === "maintenance") throw new ConflictException("Phòng đang bảo trì.")
      if (dto.isCheckInImmediately && (targetRoom.status === "occupied" || targetRoom.housekeepingStatus !== "clean")) {
        throw new ConflictException(`Phòng ${targetRoom.roomNumber} đang có khách lưu trú`)
      }

      // Check conflict overlap (strict inequality allows same-day checkout/checkin turnover)
      const [conflictRes] = await tx
        .select({ id: stayeaPmsReservationsTable.id, code: stayeaPmsReservationsTable.reservationCode })
        .from(stayeaPmsReservationsTable)
        .where(
          and(
            eq(stayeaPmsReservationsTable.partnerId, partnerId),
            eq(stayeaPmsReservationsTable.roomId, dto.roomId),
            inArray(stayeaPmsReservationsTable.status, ["confirmed", "checked_in"]),
            sql`${stayeaPmsReservationsTable.expectedCheckIn} < ${checkOutDate} AND ${stayeaPmsReservationsTable.expectedCheckOut} > ${checkInDate}`
          )
        )
        .limit(1)

      if (conflictRes) {
        throw new ConflictException(
          `Phòng ${targetRoom.roomNumber} đã có lịch đặt trùng (${conflictRes.code}) trong khoảng thời gian này`
        )
      }
    }

      if (deposit < 0 || deposit > totalRoomCharges) throw new BadRequestException("Tiền cọc vượt phạm vi tiền phòng.")
      const remainingBalance = totalRoomCharges - deposit
      const paymentStatus = remainingBalance === 0 ? "paid" : deposit > 0 ? "partial" : "unpaid"
      const roomRate = totalRoomCharges / totalNights

      // 1. Insert reservation
      const [newRes] = await tx
        .insert(stayeaPmsReservationsTable)
        .values({
          id: reservationId,
          reservationCode,
          partnerId,
          roomId: dto.roomId || null,
          roomTypeId: dto.roomTypeId,
          bookingId: dto.bookingId || null,
          channel: dto.channel || "direct_walkin",
          guestName: dto.guestName,
          guestPhone: dto.guestPhone,
          guestEmail: dto.guestEmail || null,
          guestIdNumber: dto.guestIdNumber || null,
          guestCount: dto.guestCount || 1,
          adultsCount: dto.adultsCount || 1,
          childrenCount: dto.childrenCount || 0,
          expectedCheckIn: checkInDate,
          expectedCheckOut: checkOutDate,
          actualCheckIn,
          roomRate: roomRate.toFixed(2),
          totalNights,
          status: resStatus,
          depositAmount: deposit.toString(),
          paymentStatus,
          specialRequests: dto.specialRequests || null,
          internalNotes: dto.internalNotes || null,
          createdBy: staffName,
        })
        .returning()

      // 2. If immediate check-in, update room status to 'occupied'
      if (isImmediateCheckIn && dto.roomId) {
        await tx
          .update(stayeaPmsRoomsTable)
          .set({ status: "occupied" })
          .where(eq(stayeaPmsRoomsTable.id, dto.roomId))
      } else if (dto.roomId && checkInDate.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }) === new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" })) {
        await tx
          .update(stayeaPmsRoomsTable)
          .set({ status: "reserved" })
          .where(and(eq(stayeaPmsRoomsTable.id, dto.roomId), eq(stayeaPmsRoomsTable.status, "vacant_clean")))
      }

      // 3. Create Folio
      const folioId = generateUid("fol")
      const folioNumber = generateCode("FOL")
      const [newFolio] = await tx
        .insert(stayeaPmsFoliosTable)
        .values({
          id: folioId,
          partnerId,
          reservationId,
          folioNumber,
          roomCharges: totalRoomCharges.toString(),
          serviceCharges: "0",
          surcharges: "0",
          discountAmount: "0",
          totalAmount: totalRoomCharges.toString(),
          paidAmount: deposit.toString(),
          remainingBalance: remainingBalance.toString(),
          status: "open",
        })
        .returning()

      // 4. Create base room charge line in folio
      await tx.insert(stayeaPmsFolioItemsTable).values({
        id: generateUid("fi"),
        partnerId,
        folioId,
        itemType: "room_charge",
        description: `Tiền phòng (${totalNights} đêm × ${roomRate.toLocaleString("vi-VN")} ₫)`,
        quantity: totalNights.toString(),
        unitPrice: roomRate.toFixed(2),
        amount: totalRoomCharges.toString(),
        recordedBy: staffName,
      })

      // 5. If deposit paid, create folio payment record
      if (deposit > 0) {
        await tx.insert(stayeaPmsFolioPaymentsTable).values({
          id: generateUid("fp"),
          partnerId,
          folioId,
          paymentMethod: prepaid ? "stayea_prepaid" : dto.depositPaymentMethod || "cash",
          amount: deposit.toString(),
          isDeposit: true,
          note: "Tiền đặt cọc khi tạo đặt phòng",
          recordedBy: staffName,
        })
      }

      return { reservation: newRes, folio: newFolio }
    })

    if (this.eventEmitter && result?.reservation) {
      this.eventEmitter.emit("stayea.pms.reservation.created", {
        partnerId,
        reservationId: result.reservation.id,
        reservationCode: result.reservation.reservationCode,
        guestName: result.reservation.guestName,
        roomId: result.reservation.roomId,
        status: result.reservation.status,
      })
    }

    return result
  }

  /**
   * Check-in guest to room
   */
  async checkIn(
    partnerId: string,
    reservationId: string,
    dto: CheckInDto,
    staffName: string
  ) {
    const result = await this.db.transaction(async (tx) => {
    const [res] = await tx
      .select()
      .from(stayeaPmsReservationsTable)
      .where(
        and(
          eq(stayeaPmsReservationsTable.id, reservationId),
          eq(stayeaPmsReservationsTable.partnerId, partnerId)
        )
      )
      .limit(1).for("update")

    if (!res) throw new NotFoundException(`Không tìm thấy lượt đặt #${reservationId}`)

    if (res.status === "checked_in") {
      throw new BadRequestException("Khách đã nhận phòng trước đó")
    }
    if (res.status === "checked_out" || res.status === "cancelled") {
      throw new BadRequestException("Lượt đặt phòng này đã kết thúc hoặc bị hủy")
    }

    const roomId = dto.roomId || res.roomId
    if (!roomId) {
      throw new BadRequestException("Vui lòng chọn phòng vật lý để tiến hành nhận phòng")
    }


      // 1. Verify target room is ready
      const [room] = await tx
        .select()
        .from(stayeaPmsRoomsTable)
        .where(
          and(
            eq(stayeaPmsRoomsTable.id, roomId),
            eq(stayeaPmsRoomsTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!room) throw new NotFoundException(`Không tìm thấy phòng`)
      if (res.roomTypeId && res.roomTypeId !== room.roomTypeId) throw new ConflictException("Phòng không thuộc hạng đã đặt.")
      if (businessDate(res.expectedCheckIn) > businessDate()) throw new BadRequestException("Chưa đến ngày nhận phòng.")
      if (res.bookingId) {
        const [booking] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, res.bookingId)).limit(1).for("update")
        if (booking?.status !== "confirmed") throw new ConflictException("Đơn sàn chưa xác nhận hoặc đã bị hủy.")
        const [order] = await tx.update(partnerOrdersTable).set({ status: "in_progress" }).where(and(eq(partnerOrdersTable.bookingId, res.bookingId), eq(partnerOrdersTable.partnerId, partnerId), eq(partnerOrdersTable.status, "partner_accepted"))).returning()
        if (!order) throw new ConflictException("Đối tác chưa tiếp nhận đơn.")
      }
      if (room.status === "occupied" || room.status === "maintenance" || room.housekeepingStatus !== "clean") {
        throw new ConflictException(`Phòng ${room.roomNumber} hiện đang có khách ở`)
      }

      const now = new Date()
      if (res.expectedCheckOut <= now) throw new BadRequestException("Lịch lưu trú đã hết hạn.")
      const [overlap] = await tx.select({ id: stayeaPmsReservationsTable.id }).from(stayeaPmsReservationsTable)
        .where(and(eq(stayeaPmsReservationsTable.roomId, roomId), eq(stayeaPmsReservationsTable.partnerId, partnerId),
          sql`${stayeaPmsReservationsTable.id} <> ${res.id}`, inArray(stayeaPmsReservationsTable.status, ["checked_in", "confirmed"]),
          sql`${stayeaPmsReservationsTable.expectedCheckIn} < ${res.expectedCheckOut} AND ${stayeaPmsReservationsTable.expectedCheckOut} > ${now}`)).limit(1)
      if (overlap) throw new ConflictException("Phòng đã có lịch lưu trú trùng.")
      // 2. Update room to occupied
      await tx
        .update(stayeaPmsRoomsTable)
        .set({ status: "occupied" })
        .where(eq(stayeaPmsRoomsTable.id, roomId))

      // 3. Update reservation
      const earlyFee = Number(dto.earlyCheckinFee || 0)
      const [updatedRes] = await tx
        .update(stayeaPmsReservationsTable)
        .set({
          roomId,
          status: "checked_in",
          actualCheckIn: new Date(),
          guestIdNumber: dto.guestIdNumber || res.guestIdNumber,
          earlyCheckinFee: (Number(res.earlyCheckinFee) + earlyFee).toString(),
        })
        .where(eq(stayeaPmsReservationsTable.id, reservationId))
        .returning()

      // 4. Update Folio if early checkin fee or deposit
      const [folio] = await tx
        .select()
        .from(stayeaPmsFoliosTable)
        .where(eq(stayeaPmsFoliosTable.reservationId, reservationId))
        .limit(1)

      if (folio && earlyFee > 0) {
        await tx.insert(stayeaPmsFolioItemsTable).values({
          id: generateUid("fi"),
          partnerId,
          folioId: folio.id,
          itemType: "surcharge",
          description: "Phụ thu nhận phòng sớm (Early Check-in)",
          quantity: "1",
          unitPrice: earlyFee.toString(),
          amount: earlyFee.toString(),
          recordedBy: staffName,
        })

        const newSurcharges = Number(folio.surcharges) + earlyFee
        const newTotal = Number(folio.totalAmount) + earlyFee
        const newRemaining = Number(folio.remainingBalance) + earlyFee

        await tx
          .update(stayeaPmsFoliosTable)
          .set({
            surcharges: newSurcharges.toString(),
            totalAmount: newTotal.toString(),
            remainingBalance: newRemaining.toString(),
          })
          .where(eq(stayeaPmsFoliosTable.id, folio.id))
      }

      // Record additional deposit/payment at check-in
      if (folio && dto.depositAmount && dto.depositAmount > 0) {
        const dep = dto.depositAmount
        await tx.insert(stayeaPmsFolioPaymentsTable).values({
          id: generateUid("fp"),
          partnerId,
          folioId: folio.id,
          paymentMethod: dto.paymentMethod || "cash",
          amount: dep.toString(),
          isDeposit: true,
          note: "Đặt cọc tại quầy khi nhận phòng",
          recordedBy: staffName,
        })

        const [currentFolio] = await tx
          .select()
          .from(stayeaPmsFoliosTable)
          .where(eq(stayeaPmsFoliosTable.id, folio.id))
          .limit(1)

        const prevPaid = Number(currentFolio?.paidAmount || 0)
        const prevTotal = Number(currentFolio?.totalAmount || 0)
        const updatedPaid = prevPaid + dep
        const updatedRem = Math.max(0, prevTotal - updatedPaid)

        await tx
          .update(stayeaPmsFoliosTable)
          .set({
            paidAmount: updatedPaid.toString(),
            remainingBalance: updatedRem.toString(),
          })
          .where(eq(stayeaPmsFoliosTable.id, folio.id))
      }

      return updatedRes
    })

    if (this.eventEmitter && result) {
      this.eventEmitter.emit("stayea.pms.reservation.updated", {
        partnerId,
        reservationId: result.id,
        roomId: result.roomId,
        status: result.status,
      })
      if (result.roomId) {
        this.eventEmitter.emit("stayea.pms.room.updated", {
          partnerId,
          roomId: result.roomId,
          status: "occupied",
        })
      }
    }

    return result
  }

  /**
   * Check-out guest, settle folio and transition room to 'vacant_dirty'
   */
  async checkOut(
    partnerId: string,
    reservationId: string,
    dto: CheckOutDto,
    staffName: string
  ) {
    const result = await this.db.transaction(async (tx) => {
      const [res] = await tx
        .select()
        .from(stayeaPmsReservationsTable)
        .where(
          and(
            eq(stayeaPmsReservationsTable.id, reservationId),
            eq(stayeaPmsReservationsTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!res) throw new NotFoundException(`Không tìm thấy lượt đặt #${reservationId}`)
      if (res.status !== "checked_in") {
        throw new BadRequestException("Chỉ có thể trả phòng cho lượt lưu trú đang ở")
      }

      const [folio] = await tx
        .select()
        .from(stayeaPmsFoliosTable)
        .where(eq(stayeaPmsFoliosTable.reservationId, reservationId))
        .limit(1).for("update")

      if (!folio) throw new NotFoundException("Không tìm thấy hồ sơ thanh toán (folio)")

      let currentTotal = Number(folio.totalAmount)
      let currentPaid = Number(folio.paidAmount)
      const lateFee = Math.max(0, Number(dto.lateCheckoutFee || 0))
      const discount = Math.max(0, Number(dto.discountAmount || 0))

      // Add late checkout fee
      if (lateFee > 0) {
        await tx.insert(stayeaPmsFolioItemsTable).values({
          id: generateUid("fi"),
          partnerId,
          folioId: folio.id,
          itemType: "surcharge",
          description: "Phụ thu trả phòng trễ (Late Check-out)",
          quantity: "1",
          unitPrice: lateFee.toString(),
          amount: lateFee.toString(),
          recordedBy: staffName,
        })
        currentTotal += lateFee
      }

      // Add discount if any
      if (discount > 0) {
        await tx.insert(stayeaPmsFolioItemsTable).values({
          id: generateUid("fi"),
          partnerId,
          folioId: folio.id,
          itemType: "discount",
          description: "Giảm giá / Ưu đãi khi trả phòng",
          quantity: "1",
          unitPrice: (-discount).toString(),
          amount: (-discount).toString(),
          recordedBy: staffName,
        })
        currentTotal = Math.max(0, currentTotal - discount)
      }

      // Settle balance payment
      const remainingBeforePayment = Math.max(0, currentTotal - currentPaid)
      const payAmount =
        dto.paymentAmount !== undefined ? Math.max(0, dto.paymentAmount) : remainingBeforePayment

      if (payAmount !== remainingBeforePayment || currentPaid > currentTotal) throw new BadRequestException("Cần đối soát đủ số dư hóa đơn trước khi trả phòng.")
      if (payAmount > 0) {
        await tx.insert(stayeaPmsFolioPaymentsTable).values({
          id: generateUid("fp"),
          partnerId,
          folioId: folio.id,
          paymentMethod: dto.paymentMethod || "cash",
          amount: payAmount.toString(),
          isDeposit: false,
          note: dto.note || "Thanh toán quyết toán khi trả phòng",
          recordedBy: staffName,
        })
        currentPaid += payAmount
      }

      const finalRemaining = Math.max(0, currentTotal - currentPaid)

      // 1. Close folio
      await tx
        .update(stayeaPmsFoliosTable)
        .set({
          surcharges: (Number(folio.surcharges) + lateFee).toString(),
          discountAmount: (Number(folio.discountAmount) + discount).toString(),
          totalAmount: currentTotal.toString(),
          paidAmount: currentPaid.toString(),
          remainingBalance: finalRemaining.toString(),
          status: "closed",
          closedAt: new Date(),
          closedBy: staffName,
        })
        .where(eq(stayeaPmsFoliosTable.id, folio.id))

      // 2. Update reservation
      const [updatedRes] = await tx
        .update(stayeaPmsReservationsTable)
        .set({
          status: "checked_out",
          actualCheckOut: new Date(),
          paymentStatus: finalRemaining <= 0 ? "paid" : "partial",
          lateCheckoutFee: (Number(res.lateCheckoutFee) + lateFee).toString(),
          discountAmount: (Number(res.discountAmount) + discount).toString(),
        })
        .where(eq(stayeaPmsReservationsTable.id, reservationId))
        .returning()

      if (res.bookingId) {
        const [booking] = await tx.update(stayeaBookingsTable).set({ status: "completed", paymentStatus: "paid", updatedAt: new Date() })
          .where(and(eq(stayeaBookingsTable.id, res.bookingId), eq(stayeaBookingsTable.status, "confirmed"))).returning()
        if (!booking) throw new ConflictException("Cần đối soát trạng thái đơn sàn trước khi trả phòng.")
        await tx.update(partnerOrdersTable).set({ status: "completed", updatedAt: new Date() })
          .where(and(eq(partnerOrdersTable.bookingId, res.bookingId), eq(partnerOrdersTable.partnerId, partnerId), inArray(partnerOrdersTable.status, ["partner_accepted", "in_progress"])))
      }
      // 3. Mark room as vacant_dirty
      if (res.roomId) {
        await tx
          .update(stayeaPmsRoomsTable)
          .set({
            status: "vacant_dirty",
            housekeepingStatus: "dirty",
            housekeepingUpdatedAt: new Date(),
          })
          .where(eq(stayeaPmsRoomsTable.id, res.roomId))
      }

      return { reservation: updatedRes, folioTotal: currentTotal, finalRemaining, roomId: res.roomId }
    })

    if (this.eventEmitter && result?.reservation) {
      this.eventEmitter.emit("stayea.pms.reservation.updated", {
        partnerId,
        reservationId: result.reservation.id,
        roomId: result.reservation.roomId,
        status: "checked_out",
      })
      if (result.roomId) {
        this.eventEmitter.emit("stayea.pms.room.updated", {
          partnerId,
          roomId: result.roomId,
          status: "vacant_dirty",
          housekeepingStatus: "dirty",
        })
      }
      this.eventEmitter.emit("stayea.pms.folio.updated", {
        partnerId,
        reservationId,
      })
    }

    return result
  }

  /**
   * Room transfer (chuyển phòng) with audit log
   */
  async transferRoom(
    partnerId: string,
    reservationId: string,
    dto: TransferRoomDto,
    staffName: string
  ) {
    let oldRoomId: string | null = null
    const result = await this.db.transaction(async (tx) => {
    const [res] = await tx
      .select()
      .from(stayeaPmsReservationsTable)
      .where(
        and(
          eq(stayeaPmsReservationsTable.id, reservationId),
          eq(stayeaPmsReservationsTable.partnerId, partnerId)
        )
      )
      .limit(1).for("update")

    if (!res) throw new NotFoundException(`Không tìm thấy lượt đặt #${reservationId}`)
    if (res.status !== "checked_in") {
      throw new BadRequestException("Chỉ có thể chuyển phòng cho khách đang lưu trú")
    }

    const [targetRoom] = await tx
      .select()
      .from(stayeaPmsRoomsTable)
      .where(
        and(
          eq(stayeaPmsRoomsTable.id, dto.targetRoomId),
          eq(stayeaPmsRoomsTable.partnerId, partnerId)
        )
      )
      .limit(1).for("update")

    if (!targetRoom) throw new NotFoundException("Phòng chuyển đến không tồn tại")
    if (targetRoom.status === "occupied" || targetRoom.status === "maintenance" || targetRoom.housekeepingStatus !== "clean") {
      throw new ConflictException(`Phòng ${targetRoom.roomNumber} hiện đang có khách`)
    }

    oldRoomId = res.roomId


      const now = new Date()
      if (res.expectedCheckOut <= now) throw new BadRequestException("Lịch lưu trú đã hết hạn.")
      const [overlap] = await tx.select({ id: stayeaPmsReservationsTable.id }).from(stayeaPmsReservationsTable)
        .where(and(eq(stayeaPmsReservationsTable.roomId, dto.targetRoomId), eq(stayeaPmsReservationsTable.partnerId, partnerId),
          sql`${stayeaPmsReservationsTable.id} <> ${res.id}`, inArray(stayeaPmsReservationsTable.status, ["checked_in", "confirmed"]),
          sql`${stayeaPmsReservationsTable.expectedCheckIn} < ${res.expectedCheckOut} AND ${stayeaPmsReservationsTable.expectedCheckOut} > ${now}`)).limit(1)
      if (overlap) throw new ConflictException("Phòng đã có lịch lưu trú trùng.")
      // 1. Old room becomes vacant_dirty
      if (oldRoomId) {
        await tx
          .update(stayeaPmsRoomsTable)
          .set({ status: "vacant_dirty", housekeepingStatus: "dirty" })
          .where(eq(stayeaPmsRoomsTable.id, oldRoomId))
      }

      // 2. Target room becomes occupied
      await tx
        .update(stayeaPmsRoomsTable)
        .set({ status: "occupied" })
        .where(eq(stayeaPmsRoomsTable.id, dto.targetRoomId))

      // 3. Update reservation
      const [updatedRes] = await tx
        .update(stayeaPmsReservationsTable)
        .set({ roomId: dto.targetRoomId })
        .where(eq(stayeaPmsReservationsTable.id, reservationId))
        .returning()

      // 4. Audit log
      await tx.insert(stayeaPmsAuditLogsTable).values({
        id: generateUid("audit"),
        partnerId,
        action: "room_transfer",
        entityType: "reservation",
        entityId: reservationId,
        oldValues: { roomId: oldRoomId },
        newValues: { roomId: dto.targetRoomId, roomNumber: targetRoom.roomNumber },
        reason: dto.reason,
        performedBy: staffName,
      })

      return updatedRes
    })

    if (this.eventEmitter && result) {
      this.eventEmitter.emit("stayea.pms.reservation.updated", {
        partnerId,
        reservationId: result.id,
        roomId: result.roomId,
        status: result.status,
      })
      this.eventEmitter.emit("stayea.pms.room.updated", {
        partnerId,
        roomId: oldRoomId,
        status: "vacant_dirty",
      })
      this.eventEmitter.emit("stayea.pms.room.updated", {
        partnerId,
        roomId: dto.targetRoomId,
        status: "occupied",
      })
    }

    return result
  }

  // -------------------------------------------------------------
  // 3. Folio & Extra Services / Minibar
  // -------------------------------------------------------------

  async getFolio(partnerId: string, reservationId: string) {
    const [folio] = await this.db
      .select()
      .from(stayeaPmsFoliosTable)
      .where(
        and(
          eq(stayeaPmsFoliosTable.reservationId, reservationId),
          eq(stayeaPmsFoliosTable.partnerId, partnerId)
        )
      )
      .limit(1)

    if (!folio) throw new NotFoundException("Không tìm thấy hóa đơn cho lượt đặt này")

    const items = await this.db
      .select()
      .from(stayeaPmsFolioItemsTable)
      .where(eq(stayeaPmsFolioItemsTable.folioId, folio.id))
      .orderBy(stayeaPmsFolioItemsTable.recordedAt)

    const payments = await this.db
      .select()
      .from(stayeaPmsFolioPaymentsTable)
      .where(eq(stayeaPmsFolioPaymentsTable.folioId, folio.id))
      .orderBy(stayeaPmsFolioPaymentsTable.recordedAt)

    const [reservation] = await this.db
      .select({
        res: stayeaPmsReservationsTable,
        room: stayeaPmsRoomsTable,
        roomType: stayeaPmsRoomTypesTable,
      })
      .from(stayeaPmsReservationsTable)
      .leftJoin(
        stayeaPmsRoomsTable,
        eq(stayeaPmsReservationsTable.roomId, stayeaPmsRoomsTable.id)
      )
      .innerJoin(
        stayeaPmsRoomTypesTable,
        eq(stayeaPmsReservationsTable.roomTypeId, stayeaPmsRoomTypesTable.id)
      )
      .where(eq(stayeaPmsReservationsTable.id, reservationId))
      .limit(1)

    if (!reservation) {
      throw new NotFoundException(`Không tìm thấy thông tin đặt phòng #${reservationId}`)
    }

    return {
      folio,
      items,
      payments,
      reservation: {
        ...reservation.res,
        roomNumber: reservation.room?.roomNumber,
        roomTypeName: reservation.roomType.name,
      },
    }
  }

  /**
   * Post service or minibar item to room folio & automatically deduct inventory
   */
  async postServiceItem(
    partnerId: string,
    reservationId: string,
    dto: PostServiceItemDto,
    staffName: string
  ) {
    const itemAmount = Math.max(0, dto.quantity * dto.unitPrice)

    const result = await this.db.transaction(async (tx) => {
      const [folio] = await tx
        .select()
        .from(stayeaPmsFoliosTable)
        .where(
          and(
            eq(stayeaPmsFoliosTable.reservationId, reservationId),
            eq(stayeaPmsFoliosTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!folio) throw new NotFoundException("Không tìm thấy hóa đơn")
      if (folio.status === "closed" || folio.status === "void") {
        throw new BadRequestException("Hóa đơn đã đóng trả phòng. Không thể thêm khoản phí mới.")
      }

      // 1. If item is tied to an inventory product, verify stock & deduct atomically
      if (dto.serviceItemId) {
        const [invItem] = await tx
          .select()
          .from(stayeaPmsServiceItemsTable)
          .where(
            and(
              eq(stayeaPmsServiceItemsTable.id, dto.serviceItemId),
              eq(stayeaPmsServiceItemsTable.partnerId, partnerId)
            )
          )
          .limit(1).for("update")

        if (invItem && invItem.trackInventory) {
          const qtyInt = Math.ceil(dto.quantity)
          if (invItem.currentStock < qtyInt) {
            throw new BadRequestException(
              `Không đủ tồn kho cho "${invItem.name}" (Còn ${invItem.currentStock}, yêu cầu ${qtyInt})`
            )
          }
          const prev = invItem.currentStock
          const next = prev - qtyInt

          await tx
            .update(stayeaPmsServiceItemsTable)
            .set({ currentStock: next })
            .where(eq(stayeaPmsServiceItemsTable.id, dto.serviceItemId))

          await tx.insert(stayeaPmsInventoryTransactionsTable).values({
            id: generateUid("itx"),
            partnerId,
            itemId: dto.serviceItemId,
            transactionType: "out_sale",
            quantity: -qtyInt,
            unitCost: invItem.costPrice,
            previousStock: prev,
            newStock: next,
            referenceFolioId: folio.id,
            reason: `Bán minibar cho phòng (Folio #${folio.folioNumber})`,
            performedBy: staffName,
          })
        }
      }

      // 2. Insert folio item
      const itemId = generateUid("fi")
      const [item] = await tx
        .insert(stayeaPmsFolioItemsTable)
        .values({
          id: itemId,
          partnerId,
          folioId: folio.id,
          itemType: dto.itemType,
          serviceItemId: dto.serviceItemId || null,
          description: dto.description,
          quantity: dto.quantity.toString(),
          unitPrice: dto.unitPrice.toString(),
          amount: itemAmount.toString(),
          recordedBy: staffName,
          note: dto.note || null,
        })
        .returning()

      // 3. Recalculate Folio from fresh row inside transaction
      const newServiceCharges = Number(folio.serviceCharges) + itemAmount
      const newTotal = Number(folio.totalAmount) + itemAmount
      const newRemaining = Math.max(0, newTotal - Number(folio.paidAmount))

      const [updatedFolio] = await tx
        .update(stayeaPmsFoliosTable)
        .set({
          serviceCharges: newServiceCharges.toString(),
          totalAmount: newTotal.toString(),
          remainingBalance: newRemaining.toString(),
        })
        .where(eq(stayeaPmsFoliosTable.id, folio.id))
        .returning()

      return { item, folio: updatedFolio }
    })

    if (this.eventEmitter && result?.folio) {
      this.eventEmitter.emit("stayea.pms.folio.updated", {
        partnerId,
        reservationId,
        folioId: result.folio.id,
      })
      if (dto.serviceItemId) {
        this.eventEmitter.emit("stayea.pms.stock.updated", {
          partnerId,
          itemId: dto.serviceItemId,
        })
      }
    }

    return result
  }

  /**
   * Cancel / void a folio item with reason and audit log (never hard delete)
   */
  async cancelFolioItem(
    partnerId: string,
    folioItemId: string,
    reason: string,
    staffName: string
  ) {
    const result = await this.db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(stayeaPmsFolioItemsTable)
        .where(
          and(
            eq(stayeaPmsFolioItemsTable.id, folioItemId),
            eq(stayeaPmsFolioItemsTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!item) throw new NotFoundException("Không tìm thấy dòng phí")
      if (item.isCancelled) throw new BadRequestException("Dòng phí này đã được hủy trước đó")

      const [folio] = await tx
        .select()
        .from(stayeaPmsFoliosTable)
        .where(eq(stayeaPmsFoliosTable.id, item.folioId))
        .limit(1).for("update")

      if (!folio) throw new NotFoundException("Không tìm thấy hóa đơn")
      if (folio.status === "closed" || folio.status === "void") {
        throw new BadRequestException("Hóa đơn đã đóng. Không thể hủy dòng phí.")
      }

      const cancelAmount = Number(item.amount)

      // 1. Mark item cancelled atomically
      const [cancelledItem] = await tx
        .update(stayeaPmsFolioItemsTable)
        .set({
          isCancelled: true,
          cancellationReason: reason,
          cancelledBy: staffName,
          cancelledAt: new Date(),
        })
        .where(
          and(
            eq(stayeaPmsFolioItemsTable.id, folioItemId),
            eq(stayeaPmsFolioItemsTable.isCancelled, false)
          )
        )
        .returning()

      if (!cancelledItem) {
        throw new BadRequestException("Dòng phí này đã được hủy trước đó")
      }

      // 2. Restore inventory if applicable
      if (item.serviceItemId) {
        const invQuery = tx
          .select()
          .from(stayeaPmsServiceItemsTable)
          .where(eq(stayeaPmsServiceItemsTable.id, item.serviceItemId))
          .limit(1)
        const [invItem] =
          typeof (invQuery as any).for === "function"
            ? await (invQuery as any).for("update")
            : await invQuery

        if (invItem && invItem.trackInventory) {
          const qtyInt = Math.ceil(Number(item.quantity))
          const prev = invItem.currentStock
          const next = prev + qtyInt

          await tx
            .update(stayeaPmsServiceItemsTable)
            .set({ currentStock: next })
            .where(eq(stayeaPmsServiceItemsTable.id, item.serviceItemId))

          await tx.insert(stayeaPmsInventoryTransactionsTable).values({
            id: generateUid("itx"),
            partnerId,
            itemId: item.serviceItemId,
            transactionType: "adjustment",
            quantity: qtyInt,
            unitCost: invItem.costPrice,
            previousStock: prev,
            newStock: next,
            referenceFolioId: folio.id,
            reason: `Hoàn kho do hủy dòng phí: ${reason}`,
            performedBy: staffName,
          })
        }
      }

      // 3. Recalculate Folio
      const newServiceCharges = Math.max(0, Number(folio.serviceCharges) - cancelAmount)
      const newTotal = Math.max(0, Number(folio.totalAmount) - cancelAmount)
      const newRemaining = Math.max(0, newTotal - Number(folio.paidAmount))

      const [updatedFolio] = await tx
        .update(stayeaPmsFoliosTable)
        .set({
          serviceCharges: newServiceCharges.toString(),
          totalAmount: newTotal.toString(),
          remainingBalance: newRemaining.toString(),
        })
        .where(eq(stayeaPmsFoliosTable.id, folio.id))
        .returning()

      // 4. Record audit log
      await tx.insert(stayeaPmsAuditLogsTable).values({
        id: generateUid("audit"),
        partnerId,
        action: "cancel_folio_item",
        entityType: "folio_item",
        entityId: folioItemId,
        oldValues: { amount: item.amount, description: item.description },
        newValues: { isCancelled: true },
        reason,
        performedBy: staffName,
      })

      return { cancelledItem, folio: updatedFolio, restoredItemId: item.serviceItemId }
    })

    if (this.eventEmitter && result?.folio) {
      this.eventEmitter.emit("stayea.pms.folio.updated", {
        partnerId,
        folioId: result.folio.id,
      })
      if (result.restoredItemId) {
        this.eventEmitter.emit("stayea.pms.stock.updated", {
          partnerId,
          itemId: result.restoredItemId,
        })
      }
    }

    return result
  }

  /**
   * Record standalone payment towards a folio
   */
  async recordFolioPayment(
    partnerId: string,
    folioId: string,
    dto: RecordFolioPaymentDto,
    staffName: string
  ) {
    if (dto.amount <= 0) {
      throw new BadRequestException("Số tiền thanh toán phải lớn hơn 0")
    }

    const result = await this.db.transaction(async (tx) => {
      const [folio] = await tx
        .select()
        .from(stayeaPmsFoliosTable)
        .where(
          and(
            eq(stayeaPmsFoliosTable.id, folioId),
            eq(stayeaPmsFoliosTable.partnerId, partnerId)
          )
        )
        .limit(1).for("update")

      if (!folio) throw new NotFoundException("Không tìm thấy hóa đơn")
      if (folio.status === "closed" || folio.status === "void") {
        throw new BadRequestException("Hóa đơn đã đóng hoặc đã hủy, không thể ghi nhận thêm thanh toán")
      }

      if (dto.amount > Number(folio.remainingBalance)) throw new BadRequestException("Khoản thu vượt số dư hóa đơn.")
      const payId = generateUid("fp")
      const [payment] = await tx
        .insert(stayeaPmsFolioPaymentsTable)
        .values({
          id: payId,
          partnerId,
          folioId,
          paymentMethod: dto.paymentMethod,
          amount: dto.amount.toString(),
          isDeposit: dto.isDeposit || false,
          referenceCode: dto.referenceCode || null,
          note: dto.note || null,
          recordedBy: staffName,
        })
        .returning()

      const newPaid = Number(folio.paidAmount) + dto.amount
      const newRemaining = Math.max(0, Number(folio.totalAmount) - newPaid)

      const [updatedFolio] = await tx
        .update(stayeaPmsFoliosTable)
        .set({
          paidAmount: newPaid.toString(),
          remainingBalance: newRemaining.toString(),
        })
        .where(eq(stayeaPmsFoliosTable.id, folioId))
        .returning()

      return { payment, folio: updatedFolio }
    })

    if (this.eventEmitter && result?.folio) {
      this.eventEmitter.emit("stayea.pms.folio.updated", {
        partnerId,
        folioId: result.folio.id,
      })
    }

    return result
  }

  // -------------------------------------------------------------
  // 4. Products, Minibar & Inventory Management
  // -------------------------------------------------------------

  async getServiceItems(partnerId: string, category?: string) {
    const conditions = [
      eq(stayeaPmsServiceItemsTable.partnerId, partnerId),
      eq(stayeaPmsServiceItemsTable.status, "active"),
    ]

    if (category) {
      conditions.push(eq(stayeaPmsServiceItemsTable.category, category as any))
    }

    return this.db
      .select()
      .from(stayeaPmsServiceItemsTable)
      .where(and(...conditions))
      .orderBy(stayeaPmsServiceItemsTable.category, stayeaPmsServiceItemsTable.name)
  }

  async createServiceItem(partnerId: string, dto: CreatePmsServiceItemDto) {
    const id = generateUid("psi")
    const [created] = await this.db
      .insert(stayeaPmsServiceItemsTable)
      .values({
        id,
        partnerId,
        category: dto.category,
        name: dto.name,
        code: dto.code.toUpperCase(),
        unit: dto.unit,
        sellingPrice: dto.sellingPrice.toString(),
        costPrice: (dto.costPrice || 0).toString(),
        trackInventory: dto.trackInventory ?? true,
        currentStock: dto.currentStock || 0,
        minStockAlert: dto.minStockAlert || 5,
        status: "active",
      })
      .returning()

    return created
  }

  /**
   * Adjust inventory stock (Nhập kho, Kiểm kê, Xuất hủy)
   */
  async adjustStock(
    partnerId: string,
    dto: StockAdjustmentDto,
    staffName: string
  ) {
    const result = await this.db.transaction(async (tx) => {
      const itemQuery = tx
        .select()
        .from(stayeaPmsServiceItemsTable)
        .where(
          and(
            eq(stayeaPmsServiceItemsTable.id, dto.itemId),
            eq(stayeaPmsServiceItemsTable.partnerId, partnerId)
          )
        )
        .limit(1)
      const [item] =
        typeof (itemQuery as any).for === "function"
          ? await (itemQuery as any).for("update")
          : await itemQuery

      if (!item) throw new NotFoundException("Không tìm thấy mặt hàng")

      const prevStock = item.currentStock
      let nextStock: number

      if (dto.transactionType === "in") {
        nextStock = prevStock + Math.abs(dto.quantity)
      } else if (dto.transactionType === "out_sale" || dto.transactionType === "out_loss") {
        nextStock = prevStock - Math.abs(dto.quantity)
        if (nextStock < 0) {
          throw new BadRequestException(
            `Không đủ tồn kho để xuất (${item.name}: hiện còn ${prevStock})`
          )
        }
      } else {
        if (dto.quantity < 0) {
          throw new BadRequestException("Số lượng kiểm kê không thể âm")
        }
        nextStock = dto.quantity
      }

      await tx
        .update(stayeaPmsServiceItemsTable)
        .set({ currentStock: nextStock })
        .where(eq(stayeaPmsServiceItemsTable.id, dto.itemId))

      const [txRecord] = await tx
        .insert(stayeaPmsInventoryTransactionsTable)
        .values({
          id: generateUid("itx"),
          partnerId,
          itemId: dto.itemId,
          transactionType: dto.transactionType,
          quantity: dto.quantity,
          unitCost: (dto.unitCost || Number(item.costPrice)).toString(),
          previousStock: prevStock,
          newStock: nextStock,
          reason: dto.reason,
          performedBy: staffName,
        })
        .returning()

      return { item: { ...item, currentStock: nextStock }, transaction: txRecord, nextStock }
    })

    if (this.eventEmitter) {
      this.eventEmitter.emit("stayea.pms.stock.updated", {
        partnerId,
        itemId: dto.itemId,
        currentStock: result.nextStock,
      })
    }

    return { item: result.item, transaction: result.transaction }
  }

  async getInventoryTransactions(partnerId: string, itemId?: string, limit = 40) {
    const conditions = [eq(stayeaPmsInventoryTransactionsTable.partnerId, partnerId)]
    if (itemId) conditions.push(eq(stayeaPmsInventoryTransactionsTable.itemId, itemId))

    return this.db
      .select({
        tx: stayeaPmsInventoryTransactionsTable,
        item: stayeaPmsServiceItemsTable,
      })
      .from(stayeaPmsInventoryTransactionsTable)
      .innerJoin(
        stayeaPmsServiceItemsTable,
        eq(stayeaPmsInventoryTransactionsTable.itemId, stayeaPmsServiceItemsTable.id)
      )
      .where(and(...conditions))
      .orderBy(desc(stayeaPmsInventoryTransactionsTable.createdAt))
      .limit(limit)
  }

  // -------------------------------------------------------------
  // 5. Operational PMS Reports & Metrics
  // -------------------------------------------------------------

  async getOperationalReports(partnerId: string, fromDate?: string, toDate?: string) {
    // 1. Room status snapshot
    const rooms = await this.db
      .select()
      .from(stayeaPmsRoomsTable)
      .where(eq(stayeaPmsRoomsTable.partnerId, partnerId))

    const totalRooms = rooms.length
    const occupiedRooms = rooms.filter((r) => r.status === "occupied").length
    const vacantClean = rooms.filter((r) => r.status === "vacant_clean").length
    const vacantDirty = rooms.filter((r) => r.status === "vacant_dirty").length
    const reserved = rooms.filter((r) => r.status === "reserved").length
    const maintenance = rooms.filter((r) => r.status === "maintenance").length
    const occupancyRate = totalRooms > 0 ? (occupiedRooms / totalRooms) * 100 : 0

    // 2. Reservations snapshot (in-house, arrivals today, departures today)
    const today = new Date()
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const todayEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59)

    const allReservations = await this.db
      .select()
      .from(stayeaPmsReservationsTable)
      .where(eq(stayeaPmsReservationsTable.partnerId, partnerId))

    const inHouse = allReservations.filter((r) => r.status === "checked_in").length
    const arrivalsToday = allReservations.filter(
      (r) =>
        r.status === "confirmed" &&
        new Date(r.expectedCheckIn) >= todayStart &&
        new Date(r.expectedCheckIn) <= todayEnd
    ).length
    const departuresToday = allReservations.filter(
      (r) =>
        r.status === "checked_in" &&
        new Date(r.expectedCheckOut) >= todayStart &&
        new Date(r.expectedCheckOut) <= todayEnd
    ).length

    // 3. Folio Revenue Totals
    const folioConditions = [eq(stayeaPmsFoliosTable.partnerId, partnerId)]
    if (fromDate) {
      folioConditions.push(gte(stayeaPmsFoliosTable.createdAt, new Date(fromDate)))
    }
    if (toDate) {
      folioConditions.push(lte(stayeaPmsFoliosTable.createdAt, new Date(toDate)))
    }

    const folios = await this.db
      .select()
      .from(stayeaPmsFoliosTable)
      .where(and(...folioConditions))

    let totalRoomRevenue = 0
    let totalServiceRevenue = 0
    let totalSurcharges = 0
    let totalDiscounts = 0
    let totalRevenue = 0
    let totalCollected = 0
    let totalReceivables = 0

    for (const f of folios) {
      totalRoomRevenue += Number(f.roomCharges)
      totalServiceRevenue += Number(f.serviceCharges)
      totalSurcharges += Number(f.surcharges)
      totalDiscounts += Number(f.discountAmount)
      totalRevenue += Number(f.totalAmount)
      totalCollected += Number(f.paidAmount)
      totalReceivables += Number(f.remainingBalance)
    }

    // 4. Low stock alert items
    const lowStockItems = await this.db
      .select()
      .from(stayeaPmsServiceItemsTable)
      .where(
        and(
          eq(stayeaPmsServiceItemsTable.partnerId, partnerId),
          eq(stayeaPmsServiceItemsTable.trackInventory, true),
          lte(
            stayeaPmsServiceItemsTable.currentStock,
            stayeaPmsServiceItemsTable.minStockAlert
          )
        )
      )

    return {
      roomsSummary: {
        totalRooms,
        occupiedRooms,
        vacantClean,
        vacantDirty,
        reserved,
        maintenance,
        occupancyRate: Math.round(occupancyRate * 10) / 10,
      },
      todayOperations: {
        inHouse,
        arrivalsToday,
        departuresToday,
      },
      financialSummary: {
        totalRoomRevenue,
        totalServiceRevenue,
        totalSurcharges,
        totalDiscounts,
        totalRevenue,
        totalCollected,
        totalReceivables,
      },
      inventoryAlerts: {
        lowStockCount: lowStockItems.length,
        items: lowStockItems,
      },
    }
  }

  // -------------------------------------------------------------
  // 6. PMS Staff Roles
  // -------------------------------------------------------------

  async getStaffRoles(partnerId: string) {
    return this.db
      .select()
      .from(stayeaPmsStaffRolesTable)
      .where(eq(stayeaPmsStaffRolesTable.partnerId, partnerId))
  }

  // -------------------------------------------------------------
  // 7. Order-Linked Folio & Incidental Management
  // -------------------------------------------------------------

  /**
   * Get or create linked reservation and folio for a marketplace partner order
   */
  async getOrCreateOrderFolio(partnerId: string, orderId: string) {
    if (!partnerId) {
      throw new NotFoundException(`Không xác định được cơ sở cho đơn hàng #${orderId}`)
    }

    const targetReservationId = await this.db.transaction(async tx => {
      const orderMatch = or(
        eq(partnerOrdersTable.id, orderId),
        eq(partnerOrdersTable.orderCode, orderId)
      )

      const [order] = await tx
        .select()
        .from(partnerOrdersTable)
        .where(and(orderMatch, eq(partnerOrdersTable.partnerId, partnerId)))
        .limit(1)

      if (!order) {
        throw new NotFoundException(`Không tìm thấy đơn hàng #${orderId}`)
      }

      if (!["stay", "combo"].includes(order.serviceType)) throw new BadRequestException("Hóa đơn phòng chỉ áp dụng cho lưu trú.")
      await lockSupply(tx, order.serviceId)
      const [booking] = order.bookingId ? await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, order.bookingId)).limit(1).for("update") : []

      // 1. Look for existing linked reservation
      let [res] = await tx
        .select()
        .from(stayeaPmsReservationsTable)
        .where(
          and(
            eq(stayeaPmsReservationsTable.partnerId, partnerId),
            or(
              eq(stayeaPmsReservationsTable.partnerOrderId, order.id),
              order.bookingId
                ? eq(stayeaPmsReservationsTable.bookingId, order.bookingId)
                : sql`false`,
              eq(stayeaPmsReservationsTable.reservationCode, order.orderCode)
            )
          )
        )
        .limit(1)

      // 2. If not found, auto-create reservation + folio
      let targetReservationId = res?.id

      if (!targetReservationId) {
        if (!["partner_accepted", "in_progress"].includes(order.status) || (order.bookingId && booking?.status !== "confirmed")) throw new ConflictException("Đơn chưa được tiếp nhận hoặc đã kết thúc.")
        const [roomType] = await tx.select({ id: stayeaPmsRoomTypesTable.id }).from(stayeaPmsRoomTypesTable)
          .innerJoin(stayeaPmsRoomsTable, eq(stayeaPmsRoomsTable.roomTypeId, stayeaPmsRoomTypesTable.id))
          .where(and(eq(stayeaPmsRoomTypesTable.partnerId, partnerId), eq(stayeaPmsRoomTypesTable.serviceId, order.serviceId),
            eq(stayeaPmsRoomsTable.partnerId, partnerId), sql`${stayeaPmsRoomsTable.status} <> 'maintenance'`))
          .orderBy(stayeaPmsRoomTypesTable.id).limit(1)
        if (!roomType) throw new ConflictException("Cần liên kết hạng phòng PMS với dịch vụ trước khi tạo hồ sơ lưu trú.")
        const roomTypeId = roomType.id
        const paid = booking?.paymentStatus === "paid" ? order.totalAmount : "0"
        const nights = Math.max(1, (Date.parse(order.endDate || order.startDate) - Date.parse(order.startDate)) / 86400000)

        const resId = generateUid("res")
        targetReservationId = resId
        const folioId = generateUid("fol")
        const folioNumber = generateCode("FOL")
        const checkInDate = order.startDate ? new Date(order.startDate) : new Date()
        const checkOutDate = order.endDate
          ? new Date(order.endDate)
          : new Date(checkInDate.getTime() + 86400000)

        await tx.insert(stayeaPmsReservationsTable).values({
          id: resId,
          reservationCode: order.orderCode,
          partnerId,
          partnerOrderId: order.id,
          bookingId: order.bookingId || null,
          roomTypeId,
          channel: "stayea_marketplace",
          guestName: order.customerName,
          guestPhone: order.customerPhone,
          guestEmail: order.customerEmail || null,
          guestCount: booking?.guestCount || order.quantity || 1,
          expectedCheckIn: checkInDate,
          expectedCheckOut: checkOutDate,

          roomRate: String(Number(order.totalAmount) / nights),
          totalNights: nights,
          status: "confirmed",
          depositAmount: paid,
          paymentStatus: booking?.paymentStatus === "paid" ? "paid" : "unpaid",
          specialRequests: order.customerNote || null,
          createdBy: "STAYEA Marketplace",
        })

        // Create Folio
        await tx.insert(stayeaPmsFoliosTable).values({
          id: folioId,
          partnerId,
          reservationId: resId,
          folioNumber,
          roomCharges: order.totalAmount || "0",
          serviceCharges: "0",
          surcharges: "0",
          discountAmount: "0",
          totalAmount: order.totalAmount || "0",
          paidAmount: paid,
          remainingBalance: String(Number(order.totalAmount) - Number(paid)),
          status: "open",
        })

        // Insert initial room charge item
        await tx.insert(stayeaPmsFolioItemsTable).values({
          id: generateUid("fi"),
          partnerId,
          folioId,
          itemType: "room_charge",
          description: order.serviceType === "combo" ? `Gói đã đặt: ${order.serviceTitle}` : `Tiền phòng ${order.serviceTitle}`,
          quantity: "1",
          unitPrice: order.totalAmount || "0",
          amount: order.totalAmount || "0",
          recordedBy: "Hệ thống STAYEA",
        })
      }

      return targetReservationId
    })
    return this.getFolio(partnerId, targetReservationId)
  }

  /**
   * Post incidental service / minibar item directly to an order's folio
   */
  async postOrderFolioItem(
    partnerId: string,
    orderId: string,
    dto: PostServiceItemDto,
    staffName: string
  ) {
    const folioData = await this.getOrCreateOrderFolio(partnerId, orderId)
    return this.postServiceItem(partnerId, folioData.reservation.id, dto, staffName)
  }
}

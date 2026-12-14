import { flightStatus, phoneDigits } from "./flight-request.service.js"
import { restoreRedemption } from "./restore-redemption.js"
import { createHash } from "node:crypto"
import { partnerCommission } from "./partner-commission.js"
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
import { Cron, CronExpression } from "@nestjs/schedule"
import {
  stayeaBookingsTable,
  stayeaAccommodationsTable,
  stayeaClubProfilesTable,
  stayeaClubPointsTransactionsTable,
  stayeaExperiencesTable,
  stayeaPackagesTable,
  stayeaPromotionsTable,
  stayeaUserVouchersTable,
  partnerInventoryTable,
  partnerOrdersTable,
  partnerProfilesTable,
  partnerServicesTable,
} from "@workspace/database"
import { checkSupply, isDailyUnit, calendarTime, lockSupply } from "./service-availability.js"
import { bookingTransfer, isExpiredHold } from "../payment/booking-transfer.js"
import dayjs from "dayjs"
import { getTableColumns, and, asc, desc, eq, gte, ilike, inArray, ne, or, sql } from "drizzle-orm"

import { DB_TOKEN } from "@/app/database/db.port"
import { ErrorCode } from "@/shared-kernel/infrastructure/enums/error-code"
import { StayeaNotificationService } from "@/modules/stayea/notification/stayea-notification.service"

import type { DrizzleDb } from "@/app/database/db.port"
import type {
  BookingQueryDto,
  CreateBookingDto,
  TransportQuoteDto,
} from "@/modules/stayea/booking/dtos/booking.dto"
import {
  calculateTransportQuote,
  PHU_QUOC_ZONES,
  POPULAR_PHU_QUOC_ROUTES,
  STAYEA_AIRPORT_TRANSFER_ADDON_PRICES,
  VEHICLE_CLASS_CONFIG,
  type TransportTripType,
  type TransportVehicleClass,
  type TransportZoneId,
} from "@/modules/stayea/booking/transport-pricing"

@Injectable()
export class StayeaBookingService {
  private readonly logger = new Logger(StayeaBookingService.name)

  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() private readonly notificationService?: StayeaNotificationService
  ) { }

  /**
   * Create a new unified booking across Stays, Flights, Experiences, Packages
   * Protected with:
   * - Double-booking collision checks
   * - Server-side price verification
   * - Atomic DB transaction for point deduction, vouchers, and booking insertion
   */
  async createBooking(userId: string, dto: CreateBookingDto) {
    // 1. Validate dates & compute nights authoritatively server-side
    const startMs = calendarTime(dto.startDate)
    const endMs = calendarTime(dto.endDate)
    const transportId = dto.details?.serviceId || dto.details?.stayId || dto.details?.metadata?.catalogItemId
    const supplyKind = dto.bookingType === "stay" || (dto.bookingType === "combo" && dto.details?.stayId)
      ? "stay" : dto.bookingType === "transport" && transportId ? "transport" : null
    const supplyId = supplyKind === "stay" ? dto.details?.stayId : transportId
    if (supplyKind && (typeof supplyId !== "string" || !supplyId.trim())) {
      throw new BadRequestException("Vui lòng chọn dịch vụ từ danh mục.")
    }
    if (!Number.isSafeInteger(dto.guestCount ?? 1) || (dto.guestCount ?? 1) < 1) throw new BadRequestException("Số khách không hợp lệ.")
    if (dto.bookingType === "stay" && endMs <= startMs) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm",
      })
    }
    if (endMs < startMs) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Ngày kết thúc không được trước ngày bắt đầu",
      })
    }

    const quantity = dto.quantity ?? 1
    if (quantity !== 1 && supplyKind !== "transport") throw new BadRequestException("Dịch vụ không hỗ trợ đặt nhiều đơn vị.")
    const guestCount = Math.max(1, Number(dto.guestCount ?? 1))

    // 2. Server-side price verification to prevent price tampering (never trust client dto.totalAmount)
    let verifiedTotal = 0
    if (Number(dto.totalAmount) < 0 || Number.isNaN(Number(dto.totalAmount))) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Tổng tiền đặt dịch vụ không hợp lệ",
      })
    }

    const bookingId = dto.requestId
      ? "bk-" + createHash("sha256").update(JSON.stringify([userId, dto.requestId])).digest("hex")
      : `bk-${crypto.randomUUID()}`
    const fingerprint = dto.requestId ? createHash("sha256").update(JSON.stringify(dto)).digest("hex") : undefined
    const afterCommit: Array<() => void> = []
    const result = await this.db.transaction(async (tx) => {
      if (dto.requestId) {
        await lockSupply(tx, bookingId)
        const [previous] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, bookingId)).limit(1)
        if (previous) {
          if (previous.details?.metadata?.requestFingerprint !== fingerprint) throw new ConflictException("Yêu cầu đặt lại đã thay đổi.")
          if (previous.status === "cancelled" || previous.status === "refunded" || isExpiredHold(previous)) throw new ConflictException("Đơn trước đã hết hiệu lực. Vui lòng tạo yêu cầu mới.")
          return { ...previous, transfer: previous.paymentMethod === "vietqr" && previous.paymentStatus !== "paid" ? bookingTransfer(previous.bookingCode, Number(previous.finalAmount)) : undefined }
        }
      }
      const supply = supplyKind && typeof supplyId === "string"
        ? await checkSupply(tx, supplyId, supplyKind, dto.startDate, dto.endDate, guestCount, quantity)
        : null
      if (supply) {
        if (dto.details?.expectedBaseAmount !== undefined && dto.details.expectedBaseAmount !== supply.amount) {
          throw new ConflictException("Giá theo ngày đã thay đổi. Vui lòng cập nhật báo giá trước khi đặt.")
        }
        verifiedTotal = supply.amount
        if (dto.bookingType !== "combo") dto = { ...dto, title: supply.title, destination: supply.location }
      }
      const experienceId = dto.bookingType === "experience"
        ? dto.details?.experienceId || dto.details?.serviceId
        : dto.bookingType === "combo" ? dto.details?.experienceId : undefined
      if (experienceId) {
        await lockSupply(tx, experienceId)
        const [listing] = await tx.select({ status: partnerServicesTable.status, type: partnerServicesTable.serviceType })
          .from(partnerServicesTable).where(eq(partnerServicesTable.id, experienceId))
        if (listing && (listing.status !== "active" || listing.type !== "experience")) {
          throw new ConflictException("Trải nghiệm này không còn mở bán.")
        }
      }
      if (dto.bookingType === "experience") {
        const expId = dto.details?.experienceId || dto.details?.serviceId
        if (!expId) {
          throw new BadRequestException("Vui lòng chọn tour/trải nghiệm từ danh mục.")
        }
        const [exp] = await tx
          .select()
          .from(stayeaExperiencesTable)
          .where(eq(stayeaExperiencesTable.id, expId))
          .limit(1)
        if (exp) {
          verifiedTotal = Number(exp.price) * guestCount
        } else {
          const [svc] = await tx
            .select()
            .from(partnerServicesTable)
            .where(eq(partnerServicesTable.id, expId))
            .limit(1)
          if (!svc) {
            throw new NotFoundException("Không tìm thấy dịch vụ trải nghiệm trong hệ thống.")
          }
          verifiedTotal = Number(svc.price) * guestCount
        }
      } else if (dto.bookingType === "package") {
        const pkgId = dto.details?.packageId || dto.details?.serviceId
        if (!pkgId) {
          throw new BadRequestException("Vui lòng chọn gói dịch vụ từ danh mục.")
        }
        const [pkg] = await tx
          .select()
          .from(stayeaPackagesTable)
          .where(eq(stayeaPackagesTable.id, pkgId))
          .limit(1)
        if (!pkg) {
          throw new NotFoundException("Không tìm thấy gói dịch vụ trong hệ thống.")
        }
        verifiedTotal = Number(pkg.price) * guestCount
      } else if (dto.bookingType === "flight") {
        throw new BadRequestException("Vui lòng gửi yêu cầu báo giá vé máy bay qua phòng vé.")
      } else if (dto.bookingType === "transport") {
        const tq = dto.details?.transportQuote
        if (!supply && !tq) throw new BadRequestException("Vui lòng chọn xe hoặc tuyến đưa đón.")
        if (!supply && tq) {
          if (!tq.pickupZone || !tq.dropoffZone || !tq.vehicleType) throw new BadRequestException("Thông tin tuyến chưa đầy đủ.")
          const quote = calculateTransportQuote({
            pickupZone: tq.pickupZone as TransportZoneId,
            dropoffZone: tq.dropoffZone as TransportZoneId,
            vehicleType: (tq.vehicleType || "sedan_4") as TransportVehicleClass,
            tripType: (tq.tripType || "one_way") as TransportTripType,
            pickupTime: tq.pickupTime,
          })
          verifiedTotal = quote.finalAmount
        }
      } else if (dto.bookingType === "combo") {
        let bundleSum = 0
        let bundleParts = 0
        if (supply) {
          bundleSum += supply.amount
          bundleParts += 1
        }
        if (dto.details?.experienceId) {
          const [exp] = await tx
            .select()
            .from(stayeaExperiencesTable)
            .where(eq(stayeaExperiencesTable.id, dto.details.experienceId))
            .limit(1)
          if (exp) {
            bundleSum += Number(exp.price) * guestCount
            bundleParts += 1
          } else {
            const [svc] = await tx
              .select()
              .from(partnerServicesTable)
              .where(eq(partnerServicesTable.id, dto.details.experienceId))
              .limit(1)
            if (svc) {
              bundleSum += Number(svc.price) * guestCount
              bundleParts += 1
            }
          }
        }
        const comboAddon = (dto.details as any)?.airportTransferAddon as
          | keyof typeof STAYEA_AIRPORT_TRANSFER_ADDON_PRICES
          | undefined
        if (comboAddon && comboAddon in STAYEA_AIRPORT_TRANSFER_ADDON_PRICES) {
          bundleSum += STAYEA_AIRPORT_TRANSFER_ADDON_PRICES[comboAddon]
          bundleParts += 1
        }
        if (bundleSum <= 0) {
          throw new BadRequestException("Combo cần bao gồm ít nhất một dịch vụ hợp lệ từ danh mục.")
        }
        // Apply 10% Combo Bundle discount when combining 2+ services
        verifiedTotal = bundleParts >= 2 ? Math.round(bundleSum * 0.9) : bundleSum
      }

      if (!Number.isFinite(verifiedTotal) || verifiedTotal <= 0) {
        throw new BadRequestException({
          code: ErrorCode.BAD_REQUEST,
          message: "Không thể xác minh đơn giá dịch vụ hợp lệ từ hệ thống.",
        })
      }

      // Add-on cross-sell: Airport Transfer PQC bundled into Stay or Package reservations
      const addonType = (dto.details as any)?.airportTransferAddon as
        | keyof typeof STAYEA_AIRPORT_TRANSFER_ADDON_PRICES
        | undefined
      if (
        (dto.bookingType === "stay" || dto.bookingType === "package") &&
        addonType &&
        addonType in STAYEA_AIRPORT_TRANSFER_ADDON_PRICES
      ) {
        verifiedTotal += STAYEA_AIRPORT_TRANSFER_ADDON_PRICES[addonType]
      }

      // Blackout Dates check: Verify dates are not blocked by the partner in partnerInventoryTable
      const serviceId = dto.details?.stayId || dto.details?.experienceId
      if (!supply && serviceId) {
        const blackoutDates = await tx
          .select()
          .from(partnerInventoryTable)
          .where(
            and(
              eq(partnerInventoryTable.serviceId, serviceId),
              eq(partnerInventoryTable.isAvailable, false),
              gte(partnerInventoryTable.date, dto.startDate),
              sql`${partnerInventoryTable.date} < ${dto.endDate}`
            )
          )
          .limit(1)

        const blackout = blackoutDates[0]
        if (blackout) {
          throw new ConflictException({
            code: ErrorCode.RESOURCE_CONFLICT,
            message: `Dịch vụ này đã bị khóa vào ngày ${blackout.date} (${blackout.note || "Lịch bận của cơ sở"}). Vui lòng chọn khoảng thời gian khác.`,
          })
        }
      }
      let voucherDiscount = 0
      let pointsDiscount = 0
      let validatedVoucherCode: string | null = null

      // Voucher discount validation (date range, minSpend, usageLimit, per-user single-use)
      if (dto.voucherCode) {
        const cleanCode = dto.voucherCode.trim().toUpperCase()
        const [promo] = await tx
          .select()
          .from(stayeaPromotionsTable)
          .where(
            and(
              eq(stayeaPromotionsTable.code, cleanCode),
              eq(stayeaPromotionsTable.isActive, true)
            )
          )
          .limit(1).for("update")

        if (promo) {
          const now = new Date()
          const [wallet] = await tx.select().from(stayeaUserVouchersTable)
            .where(and(eq(stayeaUserVouchersTable.userId, userId), eq(stayeaUserVouchersTable.code, cleanCode))).limit(1)
          if (wallet?.isUsed || (wallet?.expiresAt && wallet.expiresAt <= now)) throw new ConflictException("Voucher đã được sử dụng hoặc đã hết hạn.")
          const withinStart = !promo.startDate || new Date(promo.startDate) <= now
          const withinEnd = !promo.endDate || new Date(promo.endDate) >= now
          const meetsMinSpend = !promo.minSpend || verifiedTotal >= Number(promo.minSpend)
          const meetsCategory =
            !promo.category ||
            promo.category === "all" ||
            promo.category === dto.bookingType

          if (withinStart && withinEnd && meetsMinSpend && meetsCategory) {
            const incremented = await tx
              .update(stayeaPromotionsTable)
              .set({
                usedCount: sql`${stayeaPromotionsTable.usedCount} + 1`,
              })
              .where(
                and(
                  eq(stayeaPromotionsTable.id, promo.id),
                  or(
                    sql`${stayeaPromotionsTable.usageLimit} IS NULL`,
                    sql`${stayeaPromotionsTable.usedCount} < ${stayeaPromotionsTable.usageLimit}`
                  )
                )
              )
              .returning()

            if (incremented.length > 0) {
              const discountVal = Number(promo.discountValue)
              if (promo.discountType === "percentage") {
                const calc = (verifiedTotal * discountVal) / 100
                const maxDisc = promo.maxDiscount ? Number(promo.maxDiscount) : Infinity
                voucherDiscount = Math.min(calc, maxDisc)
              } else {
                voucherDiscount = Math.min(discountVal, verifiedTotal)
              }
              validatedVoucherCode = promo.code
            }
          }
        }
      }

      if (dto.voucherCode && !validatedVoucherCode) throw new ConflictException("Mã ưu đãi đã hết hiệu lực hoặc không áp dụng cho đơn này.")

      // CTV / Referral code validation & 5% welcome discount (max 150,000 VND)
      let referralDiscount = 0
      let validatedReferralCode: string | null = null
      let referralOwnerUserId: string | null = null
      const rawRefCode = String((dto.details as any)?.referralCode || "").trim().toUpperCase()
      if (rawRefCode) {
        const [refProfile] = await tx
          .select({
            userId: stayeaClubProfilesTable.userId,
            cardCode: stayeaClubProfilesTable.cardCode,
          })
          .from(stayeaClubProfilesTable)
          .where(sql`upper(${stayeaClubProfilesTable.cardCode}) = ${rawRefCode}`)
          .limit(1)

        if (refProfile && refProfile.userId !== userId) {
          validatedReferralCode = refProfile.cardCode
          referralOwnerUserId = refProfile.userId
          referralDiscount = Math.min(Math.round(verifiedTotal * 0.05), 150_000)
        }
      }

      // Loyalty points redemption (1 point = 1,000 VND) with atomic balance guard
      let pointsUsed = 0
      if (dto.pointsToRedeem && dto.pointsToRedeem > 0) {
        const ptsToUse = Math.min(Math.floor(dto.pointsToRedeem), Math.floor(Math.max(0, verifiedTotal - voucherDiscount - referralDiscount) / 1000))
        const deductedRows = await tx
          .update(stayeaClubProfilesTable)
          .set({
            pointsBalance: sql`${stayeaClubProfilesTable.pointsBalance} - ${ptsToUse}`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(stayeaClubProfilesTable.userId, userId),
              gte(stayeaClubProfilesTable.pointsBalance, ptsToUse)
            )
          )
          .returning()

        if (!deductedRows.length && ptsToUse > 0) throw new ConflictException("Số dư điểm đã thay đổi. Vui lòng kiểm tra lại.")
        if (deductedRows.length > 0 && ptsToUse > 0) {
          pointsUsed = ptsToUse
          pointsDiscount = pointsUsed * 1000

          // Record points transaction
          await tx.insert(stayeaClubPointsTransactionsTable).values({
            id: `ptx-${crypto.randomUUID()}`,
            userId,
            points: -pointsUsed,
            type: "redeemed",
            title: `Dùng điểm cho đặt chỗ: ${dto.title}`,
            description: `Giảm ${pointsDiscount.toLocaleString("vi-VN")} VND`,
          })
        }
      }

      const totalDiscount = Math.min(verifiedTotal, Math.round(voucherDiscount + pointsDiscount + referralDiscount))
      const finalAmount = Math.max(0, verifiedTotal - totalDiscount)
      const pointsEarned = Math.floor(finalAmount / 50_000)
      const referralCommissionPoints =
        referralOwnerUserId && finalAmount > 0
          ? Math.max(10, Math.floor((finalAmount * 0.05) / 1000))
          : 0

      const randomSuffix = crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()
      const bookingCode = `STA-${dayjs().format("YYYYMM")}-${randomSuffix}`

      const [newBooking] = await tx
        .insert(stayeaBookingsTable)
        .values({
          id: bookingId,
          bookingCode,
          userId,
          bookingType: dto.bookingType,
          title: dto.title,
          destination: dto.destination,
          startDate: dto.startDate,
          endDate: dto.endDate,
          quantity,
          guestCount: dto.guestCount ?? 1,
          status: finalAmount === 0 ? "confirmed" : "pending",
          paymentStatus: finalAmount === 0 ? "paid" : "unpaid",
          paymentMethod: dto.paymentMethod ?? "credit_card",
          totalAmount: verifiedTotal.toString(),
          discountAmount: totalDiscount.toString(),
          finalAmount: finalAmount.toString(),
          currency: "VND",
          voucherCode: validatedVoucherCode,
          pointsUsed,
          pointsEarned,
          details: {
            ...(dto.details ?? {}),
            ...(supplyKind === "transport" ? { serviceId: String(supplyId) } : {}),
            ...(validatedReferralCode
              ? {
                referralCode: validatedReferralCode,
                referralOwnerUserId,
                referralCommissionPoints,
              }
              : {}),
            metadata: {
              ...((dto.details as any)?.metadata ?? {}),
              requestFingerprint: fingerprint,
              expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
            },
          },
        })
        .returning()

      if (validatedVoucherCode) {
        await tx
          .update(stayeaUserVouchersTable)
          .set({ isUsed: true, usedAt: new Date() })
          .where(
            and(
              eq(stayeaUserVouchersTable.userId, userId),
              eq(stayeaUserVouchersTable.code, validatedVoucherCode)
            )
          )
      }

      // Automatically dispatch order to partnerOrdersTable so Admin Approval Queue
      // and Partner Hub receive and update the state in real time!
      // Use a SAVEPOINT (nested transaction) for optional dispatch so a non-critical error
      // never puts the outer PostgreSQL booking transaction into aborted state (25P02).
      const dispatchPartnerOrder = async (execTx: typeof tx) => {
        let targetPartnerId: string | null = null

        // 1. Prioritize real owner from partnerServicesTable
        const serviceLookupId = supply?.service?.id || dto.details?.experienceId
        if (serviceLookupId) {
          const [service] = await execTx
            .select()
            .from(partnerServicesTable)
            .where(eq(partnerServicesTable.id, serviceLookupId))
            .limit(1)
          if (service?.partnerId) {
            targetPartnerId = service.partnerId
          }
        }

        // 2. Fetch partner profile
        let matchedPartner: any = null
        if (targetPartnerId) {
          const [p] = await execTx
            .select()
            .from(partnerProfilesTable)
            .where(eq(partnerProfilesTable.id, targetPartnerId))
            .limit(1)
          matchedPartner = p
        }

        // 3. Fallback only if item is platform direct listing without a specific partner
        if (!matchedPartner && !supply && dto.bookingType !== "transport") {
          const partnerBusinessType =
            dto.bookingType === "stay"
              ? "homestay"
              : dto.bookingType === "experience" || dto.bookingType === "combo"
                ? "tour"
                : "transport"

          const [fallback] = await execTx
            .select()
            .from(partnerProfilesTable)
            .where(
              and(
                eq(partnerProfilesTable.status, "approved"),
                or(
                  eq(partnerProfilesTable.businessType, partnerBusinessType),
                  eq(partnerProfilesTable.businessType, "multi")
                )
              )
            )
            .limit(1)
          matchedPartner = fallback
        }

        if (matchedPartner) {
          const targetPartnerId = matchedPartner.id
          const commissionAmount = partnerCommission(matchedPartner, supplyKind === "transport" && isDailyUnit(supply?.service?.unit), Math.max(1, (endMs - startMs) / 86400000) * quantity, finalAmount)
          const partnerPayoutAmount = Math.max(0, finalAmount - commissionAmount)

          const rawPhone = dto.details?.contactInfo?.phone || ""
          const cleanPhone = rawPhone.replace(/[\s.-]/g, "")
          const customerName = dto.details?.contactInfo?.fullName || "Khách hàng STAYEA"
          const customerEmail = dto.details?.contactInfo?.email || null

          await execTx.insert(partnerOrdersTable).values({
            id: `pord-${crypto.randomUUID()}`,
            orderCode: `ORD-${bookingCode}`,
            partnerId: targetPartnerId,
            serviceId:
              supply?.service?.id || dto.details?.stayId ||
              dto.details?.experienceId ||
              dto.details?.packageId ||
              `srv-${crypto.randomUUID().slice(0, 8)}`,
            bookingId: newBooking?.id || bookingId,
            customerName,
            customerPhone: cleanPhone,
            customerEmail,
            serviceTitle: dto.title,
            serviceType: dto.bookingType,
            startDate: dto.startDate,
            endDate: dto.endDate,
            quantity: supply ? quantity : dto.guestCount ?? 1,
            unitPrice: Math.round(verifiedTotal / quantity).toString(),
            totalAmount: finalAmount.toString(),
            commissionAmount: commissionAmount.toString(),
            partnerPayoutAmount: dto.paymentMethod === "checkin" ? "0" : partnerPayoutAmount.toString(),
            status: (dto.paymentMethod === "checkin" || finalAmount === 0) && supply?.service ? "sent_to_partner" : "pending_admin",
            source: "direct_customer",
            customerNote: dto.details?.contactInfo?.note || "",
            adminNotes: `Đơn đặt dịch vụ trực tuyến từ website (Mã booking: ${bookingCode})`,
          })

          afterCommit.push(() => {
          // Realtime notification and event emission
          if (this.eventEmitter) {
            this.eventEmitter.emit("stayea.partner.order.created", {
              partnerId: targetPartnerId,
              bookingId: newBooking?.id || bookingId,
              bookingCode,
              serviceTitle: dto.title,
              customerName,
              totalAmount: finalAmount,
              startDate: dto.startDate,
              endDate: dto.endDate,
            })
          }

          if (this.notificationService) {
            void this.notificationService.createNotification(
              null,
              "Hệ thống STAYEA",
              {
                recipientType: "partner",
                recipientId: targetPartnerId,
                title: `🔔 Đơn đặt dịch vụ mới: ${bookingCode}`,
                message: `Khách hàng ${customerName} vừa đặt dịch vụ "${dto.title}". Số tiền: ${Number(finalAmount).toLocaleString("vi-VN")} VND. Vui lòng xác nhận!`,
                type: "order",
                priority: "urgent",
                actionUrl: "/hub?tab=orders",
                metadata: {
                  bookingCode,
                  serviceTitle: dto.title,
                  finalAmount,
                  customerPhone: cleanPhone,
                },
              }
            ).catch((err) => this.logger.warn(`Failed to send partner notification: ${err.message}`))
          }
          })
        }
      }

      if (supply?.service) {
        await dispatchPartnerOrder(tx)
      } else {
        try {
          if (typeof (tx as any).transaction === "function") {
            await (tx as any).transaction(async (savepointTx: typeof tx) => dispatchPartnerOrder(savepointTx))
          } else {
            await dispatchPartnerOrder(tx)
          }
        } catch (orderErr) {
          this.logger.warn(`[StayeaBooking] Optional partner order dispatch failed (rolled back savepoint): ${orderErr}`)
        }
      }

      afterCommit.push(() => {
      if (this.eventEmitter) {
        this.eventEmitter.emit("stayea.booking.created", {
          id: newBooking?.id || bookingId,
          bookingCode,
          userId,
          title: dto.title,
          bookingType: dto.bookingType,
          destination: dto.destination,
          totalAmount: finalAmount,
          startDate: dto.startDate,
          endDate: dto.endDate,
          status: newBooking?.status || "pending",
        })
      }

      })
      return newBooking && { ...newBooking, transfer: finalAmount > 0 && dto.paymentMethod === "vietqr" ? bookingTransfer(bookingCode, finalAmount) : undefined }
    })
    for (const publish of afterCommit) {
      try { publish() } catch (error) { this.logger.warn(`Booking notification failed: ${error}`) }
    }
    return result
  }

  /**
   * Find user bookings with optional status or type filter
   */
  async findUserBookings(userId: string, query: BookingQueryDto, _userEmail?: string) {
    // Match strictly by authenticated userId to prevent unauthenticated guest bookings
    // from injecting spoofed records into another user's booking history via contactInfo.email.
    const conditions = [eq(stayeaBookingsTable.userId, userId)]

    if (query.status && query.status !== "all") {
      conditions.push(eq(stayeaBookingsTable.status, query.status as any))
    }

    if (query.bookingType) {
      conditions.push(eq(stayeaBookingsTable.bookingType, query.bookingType as any))
    }

    // Resolve legacy bookings too. A cover must belong to the booked item, even after archival.
    const details = stayeaBookingsTable.details
    const serviceId = sql<string>`case
      when ${stayeaBookingsTable.bookingType} in ('stay','combo') then ${details}->>'stayId'
      when ${stayeaBookingsTable.bookingType} = 'transport' then coalesce(${details}->>'serviceId', ${details}->>'stayId', ${details}->'metadata'->>'catalogItemId')
      when ${stayeaBookingsTable.bookingType} = 'experience' then coalesce(${details}->>'experienceId', ${details}->>'serviceId')
      when ${stayeaBookingsTable.bookingType} = 'package' then coalesce(${details}->>'packageId', ${details}->>'serviceId')
    end`
    const items = await this.db
      .select({
        ...getTableColumns(stayeaBookingsTable),
        imageUrl: sql<string | null>`coalesce(nullif(${partnerServicesTable.images}->>0, ''),
          ${stayeaAccommodationsTable.imageUrl}, ${stayeaExperiencesTable.imageUrl}, ${stayeaPackagesTable.imageUrl})`,
      })
      .from(stayeaBookingsTable)
      .leftJoin(partnerServicesTable, eq(partnerServicesTable.id, serviceId))
      .leftJoin(stayeaAccommodationsTable, and(inArray(stayeaBookingsTable.bookingType, ["stay", "combo"]), eq(stayeaAccommodationsTable.id, serviceId)))
      .leftJoin(stayeaExperiencesTable, and(eq(stayeaBookingsTable.bookingType, "experience"), eq(stayeaExperiencesTable.id, serviceId)))
      .leftJoin(stayeaPackagesTable, and(eq(stayeaBookingsTable.bookingType, "package"), eq(stayeaPackagesTable.id, serviceId)))
      .where(and(...conditions))
      .orderBy(desc(stayeaBookingsTable.createdAt))
      .limit(query.limit ?? 20)
      .offset(query.offset ?? 0)

    return {
      items,
      count: items.length,
      limit: query.limit ?? 20,
      offset: query.offset ?? 0,
    }
  }

  /**
   * Find all bookings for Admin Management with pagination, search, status filter
   */
  async findAllBookingsForAdmin(query: BookingQueryDto & { search?: string; excludeFlightDesk?: string }) {
    const conditions = []
    if (query.excludeFlightDesk === "true") {
      conditions.push(sql`(${stayeaBookingsTable.bookingType} <> 'flight' OR ${stayeaBookingsTable.details}->'metadata'->'flight' IS NULL)`)
    }

    if (query.status && query.status !== "all") {
      conditions.push(eq(stayeaBookingsTable.status, query.status as any))
    }

    if (query.bookingType) {
      conditions.push(eq(stayeaBookingsTable.bookingType, query.bookingType as any))
    }

    if (query.search) {
      const term = `%${query.search.trim()}%`
      conditions.push(
        or(
          ilike(stayeaBookingsTable.bookingCode, term),
          ilike(stayeaBookingsTable.title, term),
          ilike(stayeaBookingsTable.destination, term)
        )
      )
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined

    const items = await this.db
      .select({
        ...getTableColumns(stayeaBookingsTable),
        commissionEarned: sql<string>`(select coalesce(sum(${partnerOrdersTable.commissionAmount}), 0) from ${partnerOrdersTable}
          where ${partnerOrdersTable.bookingId} = ${stayeaBookingsTable.id} and ${partnerOrdersTable.status} = 'completed')`,
      })
      .from(stayeaBookingsTable)
      .where(whereClause)
      .orderBy(desc(stayeaBookingsTable.createdAt))
      .limit(query.limit ?? 50)
      .offset(query.offset ?? 0)

    return {
      items,
      count: items.length,
      limit: query.limit ?? 50,
      offset: query.offset ?? 0,
    }
  }

  /**
   * Get booking details by ID or bookingCode (for authenticated user)
   */
  async findBookingById(userId: string, idOrCode: string) {
    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(
        and(
          eq(stayeaBookingsTable.userId, userId),
          or(
            eq(stayeaBookingsTable.id, idOrCode),
            eq(stayeaBookingsTable.bookingCode, idOrCode)
          )
        )
      )
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${idOrCode} not found`,
      })
    }

    return booking
  }

  /**
   * Get booking details by ID or bookingCode (for Admin)
   */
  async findBookingByIdForAdmin(idOrCode: string) {
    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(
        or(
          eq(stayeaBookingsTable.id, idOrCode),
          eq(stayeaBookingsTable.bookingCode, idOrCode)
        )
      )
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${idOrCode} not found`,
      })
    }

    return booking
  }

  /**
   * Cancel an active booking
   */
  async cancelBooking(userId: string, id: string) {
    return this.db.transaction(async tx => {
    const [booking] = await tx
      .select()
      .from(stayeaBookingsTable)
      .where(
        and(
          eq(stayeaBookingsTable.userId, userId),
          eq(stayeaBookingsTable.id, id)
        )
      )
      .limit(1).for("update")

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${id} not found`,
      })
    }

    if (booking.bookingType === "flight" && booking.details.metadata?.flight && booking.paymentStatus === "paid") throw new ConflictException("Vui lòng liên hệ phòng vé để xử lý đơn đã thanh toán.")
    if (!["pending", "confirmed"].includes(booking.status)) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: `Không thể hủy đơn đặt ở trạng thái ${booking.status}`,
      })
    }

    const [active] = await tx.select({ id: partnerOrdersTable.id }).from(partnerOrdersTable)
      .where(and(eq(partnerOrdersTable.bookingId, booking.id), eq(partnerOrdersTable.status, "in_progress"))).limit(1)
    if (active) throw new ConflictException("Dịch vụ đang thực hiện. Vui lòng liên hệ đối tác để kết thúc đơn.")
    const [updated] = await tx
      .update(stayeaBookingsTable)
      .set({
        status: "cancelled",
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(stayeaBookingsTable.id, id),
          ne(stayeaBookingsTable.status, "cancelled"),
          ne(stayeaBookingsTable.status, "completed")
        )
      )
      .returning()

    if (updated) {
      await restoreRedemption(tx, booking)
      // Cancel linked partner order if not yet completed
      await tx
        .update(partnerOrdersTable)
        .set({
          status: "cancelled",
          updatedAt: new Date(),
          adminNotes: `Khách hàng đã hủy đặt chỗ (${booking.bookingCode})`,
        })
        .where(
          and(
            eq(partnerOrdersTable.bookingId, booking.id),
            ne(partnerOrdersTable.status, "completed")
          )
        )

    }

    if (this.eventEmitter && updated) {
      this.eventEmitter.emit("stayea.booking.updated", updated)
    }

    return updated
    })
  }

  /**
   * Update booking status (used by payment callback or admin)
   * Automatically synchronizes status across stayeaBookingsTable and partnerOrdersTable
   */
  async updateStatus(id: string, status: "pending" | "confirmed" | "completed" | "cancelled" | "refunded") {
    return this.db.transaction(async tx => {
      const [current] = await tx.select().from(stayeaBookingsTable).where(or(eq(stayeaBookingsTable.id, id), eq(stayeaBookingsTable.bookingCode, id))).limit(1).for("update")
      if (!current) throw new NotFoundException("Không tìm thấy đơn.")
      if (current.bookingType === "flight" && current.details.metadata?.flight) throw new ConflictException("Vui lòng xử lý đơn tại mục Phòng vé.")
      if (status === current.status) return current
      const transitions: Record<string, string[]> = { pending: ["confirmed", "cancelled"], confirmed: ["completed", "cancelled", "refunded"], completed: ["refunded"], cancelled: ["refunded"] }
      if (!transitions[current.status]?.includes(status)) throw new ConflictException("Không thể chuyển trạng thái đơn.")
      if (status === "confirmed" && current.paymentStatus !== "paid" && current.paymentMethod !== "checkin") throw new ConflictException("Đơn chưa thanh toán.")
      const [inService] = await tx.select({ id: partnerOrdersTable.id }).from(partnerOrdersTable).where(and(eq(partnerOrdersTable.bookingId, current.id), eq(partnerOrdersTable.status, "in_progress"))).limit(1)
      if (inService) throw new ConflictException("Cần kết thúc bàn giao tại đối tác.")
    const [updated] = await tx
      .update(stayeaBookingsTable)
      .set({
        status,
        updatedAt: new Date(),
      })
      .where(eq(stayeaBookingsTable.id, current.id))
      .returning()

    if (!updated) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: `Booking ${id} not found`,
      })
    }

    // Automatically synchronize status with partner orders table
    {
      let partnerStatus: "pending_admin" | "admin_approved" | "sent_to_partner" | "partner_accepted" | "completed" | "cancelled" | null = null
      if (status === "confirmed") {
        partnerStatus = "sent_to_partner"
      } else if (status === "completed") {
        partnerStatus = "completed"
      } else if (status === "cancelled" || status === "refunded") {
        partnerStatus = "cancelled"
      }

      if (partnerStatus) {
        // If transitioning to sent_to_partner, ONLY update orders that are still pending_admin or admin_approved.
        // DO NOT downgrade orders that are already partner_accepted, in_progress, or completed!
        const whereClause = partnerStatus === "sent_to_partner"
          ? and(
            or(
              eq(partnerOrdersTable.bookingId, updated.id),
              eq(partnerOrdersTable.orderCode, `ORD-${updated.bookingCode}`)
            ),
            inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved", "sent_to_partner"])
          )
          : or(
            eq(partnerOrdersTable.bookingId, updated.id),
            eq(partnerOrdersTable.orderCode, `ORD-${updated.bookingCode}`)
          )

        await tx
          .update(partnerOrdersTable)
          .set({
            status: partnerStatus,
            updatedAt: new Date(),
            adminNotes: `Đơn đã được Quản trị viên STAYEA xác nhận chuyển sang trạng thái: "${status}"`,
          })
          .where(whereClause)
      }
    }
    if ((status === "cancelled" || status === "refunded") && !["cancelled", "refunded"].includes(current.status)) await restoreRedemption(tx, current)
    if (this.eventEmitter && updated) {
      this.eventEmitter.emit("stayea.booking.updated", updated)
      this.eventEmitter.emit("stayea.partner.order.updated", {
        bookingId: updated.id,
        bookingCode: updated.bookingCode,
        status,
      })
    }

    return updated
    })
  }

  /**
   * Automated cron worker running every minute to release expired pending reservations (SEC-004)
   * Any booking with status 'pending' whose expiration timestamp has passed will be marked 'cancelled'
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async releaseExpiredBookings(): Promise<{ releasedCount: number }> {
    const nowIso = new Date().toISOString()

    return this.db.transaction(async tx => {
    // Only one PM2 cluster worker executes the expiry sweep each minute
    if (typeof (tx as any).execute === "function") {
      const lockRes = await tx.execute(
        sql`SELECT pg_try_advisory_xact_lock(hashtextextended('cron:release-expired-bookings', 0)) AS acquired`
      )
      const acquired = (lockRes as any)?.rows?.[0]?.acquired
      if (acquired === false) {
        return { releasedCount: 0 }
      }
    }
    const expiredBookings = await tx.update(stayeaBookingsTable).set({ status: "cancelled", updatedAt: new Date() })
      .where(
        and(
          eq(stayeaBookingsTable.status, "pending"),
          eq(stayeaBookingsTable.paymentStatus, "unpaid"),
          sql`(${stayeaBookingsTable.details}->'metadata'->>'expiresAt') IS NOT NULL`,
          sql`(${stayeaBookingsTable.details}->'metadata'->>'expiresAt') < ${nowIso}`
        )
      )

      .returning()

    if (expiredBookings.length === 0) {
      return { releasedCount: 0 }
    }

    for (const booking of expiredBookings) await restoreRedemption(tx, booking)
    const ids = expiredBookings.map((b) => b.id)

    await tx
      .update(partnerOrdersTable)
      .set({
        status: "cancelled",
        updatedAt: new Date(),
        adminNotes: "Đơn đặt hết hạn thanh toán sau 15 phút",
      })
      .where(
        and(
          inArray(partnerOrdersTable.bookingId, ids),
          inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved", "sent_to_partner"])
        )
      )

    this.logger.log(
      `Released ${ids.length} expired reservations: ${expiredBookings.map((b) => b.bookingCode).join(", ")}`
    )

    return { releasedCount: ids.length }
    })
  }

  /**
   * Real-time financial aggregation & revenue trends for Admin Control Plane
   */
  async getRevenueAnalytics(days = 7) {
    const windowDays = Math.max(1, Math.min(days, 90))
    const startDate = dayjs().subtract(windowDays - 1, "day").startOf("day")

    // Fetch all bookings in range
    const bookings = await this.db
      .select({
        id: stayeaBookingsTable.id,
        createdAt: stayeaBookingsTable.createdAt,
        finalAmount: stayeaBookingsTable.finalAmount,
        currency: stayeaBookingsTable.currency,
        status: stayeaBookingsTable.status,
        paymentStatus: stayeaBookingsTable.paymentStatus,
        serviceType: stayeaBookingsTable.bookingType,
      })
      .from(stayeaBookingsTable)
      .where(sql`${stayeaBookingsTable.createdAt} >= ${startDate.toDate()}`)
      .orderBy(asc(stayeaBookingsTable.createdAt))

    // Build day buckets map for continuous timeline
    const bucketsMap = new Map<
      string,
      {
        date: string
        fullDate: string
        totalRevenue: number
        paidRevenue: number
        bookingCount: number
      }
    >()

    for (let i = 0; i < windowDays; i++) {
      const d = startDate.add(i, "day")
      const key = d.format("YYYY-MM-DD")
      bucketsMap.set(key, {
        date: d.format("DD/MM"),
        fullDate: d.format("DD/MM/YYYY"),
        totalRevenue: 0,
        paidRevenue: 0,
        bookingCount: 0,
      })
    }

    let grandTotal = 0
    let grandPaid = 0
    let grandPending = 0

    const categoryMap = new Map<string, number>()
    const statusMap = new Map<string, number>()

    for (const b of bookings) {
      const bDate = dayjs(b.createdAt).format("YYYY-MM-DD")
      const amt = b.status === "cancelled" || b.status === "refunded" ? 0 : Number(b.finalAmount) || 0
      const isPaid = b.paymentStatus === "paid"

      grandTotal += amt
      if (isPaid) grandPaid += amt
      else grandPending += amt

      const bucket = bucketsMap.get(bDate)
      if (bucket) {
        bucket.totalRevenue += amt
        if (isPaid) bucket.paidRevenue += amt
        bucket.bookingCount += 1
      }

      // Categories
      const cat = b.serviceType || "stay"
      categoryMap.set(cat, (categoryMap.get(cat) || 0) + amt)

      // Status
      const st = b.status || "pending"
      statusMap.set(st, (statusMap.get(st) || 0) + 1)
    }

    const fmtVnd = (num: number) =>
      new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(num)

    const timeline = Array.from(bucketsMap.values()).map((p) => ({
      date: p.date,
      fullDate: p.fullDate,
      revenue: p.totalRevenue / 1_000_000,
      rawRevenue: p.totalRevenue,
      paidRevenue: p.paidRevenue,
      totalRevenue: p.totalRevenue,
      bookingCount: p.bookingCount,
      displayAmount: fmtVnd(p.totalRevenue),
      totalFormatted: fmtVnd(p.totalRevenue),
      paidFormatted: fmtVnd(p.paidRevenue),
    }))

    const [earned] = await this.db.select({ amount: sql<string>`coalesce(sum(${partnerOrdersTable.commissionAmount}), 0)` })
      .from(partnerOrdersTable).where(and(eq(partnerOrdersTable.status, "completed"), gte(partnerOrdersTable.updatedAt, startDate.toDate())))
    const platformCommission = Number(earned?.amount ?? 0)

    return {
      windowDays,
      timeline,
      kpis: {
        totalBookings: bookings.length,
        totalRevenue: grandTotal,
        totalRevenueFormatted: fmtVnd(grandTotal),
        paidRevenue: grandPaid,
        paidRevenueFormatted: fmtVnd(grandPaid),
        pendingRevenue: grandPending,
        pendingRevenueFormatted: fmtVnd(grandPending),
        platformCommission,
        platformCommissionFormatted: fmtVnd(platformCommission),
      },
      categoryBreakdown: Array.from(categoryMap.entries()).map(([cat, val]) => ({
        category: cat,
        value: val,
        formattedValue: fmtVnd(val),
        percent: grandTotal > 0 ? Math.round((val / grandTotal) * 100) : 0,
      })),
      statusBreakdown: Array.from(statusMap.entries()).map(([st, count]) => ({
        status: st,
        count,
        percent: bookings.length > 0 ? Math.round((count / bookings.length) * 100) : 0,
      })),
    }
  }

  /**
   * Return curated Phú Quốc transport zones, vehicle classes, and fixed route rate table
   */
  getTransportRoutes() {
    const zonesById = new Map(PHU_QUOC_ZONES.map((z) => [z.id, z]))
    return {
      zones: PHU_QUOC_ZONES,
      vehicles: Object.entries(VEHICLE_CLASS_CONFIG).map(([id, cfg]) => ({
        id,
        ...cfg,
      })),
      popularRoutes: POPULAR_PHU_QUOC_ROUTES.map((r) => ({
        pickupZone: zonesById.get(r.a),
        dropoffZone: zonesById.get(r.b),
        distanceKm: r.distanceKm,
        durationMin: r.durationMin,
        fares: r.fares,
      })),
      addonPrices: STAYEA_AIRPORT_TRANSFER_ADDON_PRICES,
    }
  }

  /**
   * Authoritative server-side route fare calculator
   */
  async quoteSupply(id: string, kind: "stay" | "transport", start: string, end: string, guests: number, quantity = 1) {
    if (!id || !["stay", "transport"].includes(kind) || !Number.isSafeInteger(guests) || guests < 1) throw new BadRequestException("Thông tin dịch vụ không hợp lệ.")
    if (quantity !== 1 && kind !== "transport") throw new BadRequestException("Mỗi đơn lưu trú áp dụng cho một phòng hoặc căn.")
    return this.db.transaction(async tx => {
      const { amount } = await checkSupply(tx, id, kind, start, end, guests, quantity)
      return { amount }
    })
  }

  quoteTransport(dto: TransportQuoteDto) {
    return calculateTransportQuote({
      pickupZone: dto.pickupZone,
      dropoffZone: dto.dropoffZone,
      vehicleType: dto.vehicleType,
      tripType: dto.tripType,
      pickupTime: dto.pickupTime,
    })
  }

  /**
   * Public E-Ticket & booking status lookup requiring BOTH booking code and matching contact phone/email
   */
  async lookupPublicBooking(bookingCode: string, contact: string) {
    const cleanCode = (bookingCode || "").trim().toUpperCase()
    const rawContact = (contact || "").trim()
    if (!cleanCode || !rawContact) {
      throw new BadRequestException({
        code: ErrorCode.BAD_REQUEST,
        message: "Vui lòng nhập đầy đủ mã đặt chỗ và số điện thoại hoặc email liên hệ",
      })
    }

    const [booking] = await this.db
      .select()
      .from(stayeaBookingsTable)
      .where(eq(stayeaBookingsTable.bookingCode, cleanCode))
      .limit(1)

    if (!booking) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: "Không tìm thấy đơn đặt chỗ khớp với mã đơn và thông tin liên hệ",
      })
    }

    const contactInfo = (booking.details as any)?.contactInfo || {}
    const storedEmail = String(contactInfo.email || "").trim().toLowerCase()
    const storedPhoneDigits = String(contactInfo.phone || "").replace(/\D/g, "")
    const inputLower = rawContact.toLowerCase()
    const inputDigits = rawContact.replace(/\D/g, "")

    const emailMatches = Boolean(storedEmail && inputLower.includes("@") && storedEmail === inputLower)
    const phoneMatches = Boolean(
      storedPhoneDigits.length >= 6 &&
      inputDigits.length >= 6 &&
      (storedPhoneDigits === inputDigits ||
        (inputDigits.length >= 4 && storedPhoneDigits.endsWith(inputDigits)))
    )

    const validPhone = booking.bookingType === "flight"
      ? Boolean(storedPhoneDigits && phoneDigits(rawContact) === storedPhoneDigits) : phoneMatches
    if (!emailMatches && !validPhone) {
      throw new NotFoundException({
        code: ErrorCode.RESOURCE_NOT_FOUND,
        message: "Không tìm thấy đơn đặt chỗ khớp với mã đơn và thông tin liên hệ",
      })
    }

    const [partnerOrder] = await this.db
      .select({
        orderCode: partnerOrdersTable.orderCode,
        status: partnerOrdersTable.status,
      })
      .from(partnerOrdersTable)
      .where(eq(partnerOrdersTable.bookingId, booking.id))
      .limit(1)

    const maskedPhone = storedPhoneDigits.length >= 4 ? `***${storedPhoneDigits.slice(-4)}` : ""

    return {
      id: booking.id,
      bookingCode: booking.bookingCode,
      bookingType: booking.bookingType,
      title: booking.title,
      destination: booking.destination,
      startDate: booking.startDate,
      endDate: booking.endDate,
      guestCount: booking.guestCount,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      paymentMethod: booking.paymentMethod,
      totalAmount: Number(booking.totalAmount),
      discountAmount: Number(booking.discountAmount || 0),
      finalAmount: Number(booking.finalAmount),
      currency: booking.currency,
      customerName: contactInfo.fullName || "Quý khách STAYEA",
      maskedPhone,
      flight: flightStatus(booking),
      partnerOrderCode: partnerOrder?.orderCode || null,
      partnerOrderStatus: partnerOrder?.status || null,
      driverInfo: (booking.details as any)?.driverInfo || null,
      detailsSummary: {
        roomType: (booking.details as any)?.roomType || null,
        ratePlan: (booking.details as any)?.ratePlan || null,
        airportTransferAddon: (booking.details as any)?.airportTransferAddon || null,
        transportQuote: (booking.details as any)?.transportQuote || null,
      },
      createdAt: booking.createdAt,
    }
  }
}

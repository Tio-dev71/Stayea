import { isExpiredHold } from "../payment/booking-transfer.js"
import { partnerCommission } from "../booking/partner-commission.js"
import { restoreRedemption } from "../booking/restore-redemption.js"
import { businessDate, checkSupply, isDailyUnit, fleetCapacity, physicalCapacity, calendarTime, occupiedUnits, lockSupply } from "../booking/service-availability.js"
import { randomUUID } from "node:crypto"
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from "@nestjs/common"
import { EventEmitter2 } from "@nestjs/event-emitter"
import type { OnModuleInit } from "@nestjs/common"
import {
  fleetVehiclesTable,
  rentalHandoversTable,
  partnerInventoryTable,
  partnerOrdersTable,
  partnerProfilesTable,
  partnerServicesTable,
  stayeaAccommodationsTable,
  stayeaBookingsTable,
  stayeaExperiencesTable,
  usersTable,
} from "@workspace/database"
import { and, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"

import { DB_TOKEN } from "@/app/database/db.port"
import type {
  AdminApproveOrderDto,
  AdminCreatePartnerDto,
  AdminUpdatePartnerStatusDto,
  AdminUpdateServiceStatusDto,
  BulkUpdateInventoryDto,
  CreateDraftOrderDto,
  CreatePartnerServiceDto,
  PartnerOrderRespondDto,
  RegisterPartnerDto,
  UpdatePartnerProfileDto,
  UpdatePartnerServiceDto,
} from "@/modules/stayea/partner/dtos/partner.dto"

import type { DrizzleDb } from "@/app/database/db.port"

function generateUid(prefix: string) {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 12)}`
}

function toSlug(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

@Injectable()
export class StayeaPartnerService implements OnModuleInit {
  constructor(
    @Inject(DB_TOKEN) private readonly db: DrizzleDb,
    @Optional() private readonly eventEmitter?: EventEmitter2
  ) {}

  async onModuleInit() {
    await this.syncAllExistingPartnerServices()
  }

  async syncServiceToCatalog(service: typeof partnerServicesTable.$inferSelect, hostName?: string) {
    try {
      // Re-read under the same lock as deletion. A delayed sync must not republish an archived listing.
      await this.db.transaction(async tx => {
        await lockSupply(tx, service.id)
        const [current] = await tx.select().from(partnerServicesTable)
          .where(eq(partnerServicesTable.id, service.id))
        if (current) await this.writeCatalog(tx, current, hostName)
      })
    } catch (err) {
      console.error(`[StayeaPartnerService] Error syncing service ${service.id} to catalog:`, err)
    }
  }

  private async writeCatalog(tx: DrizzleDb, service: typeof partnerServicesTable.$inferSelect, hostName?: string) {
      if (service.status !== "active") {
        if (service.serviceType === "stay") {
          await tx.delete(stayeaAccommodationsTable).where(eq(stayeaAccommodationsTable.id, service.id))
        } else if (service.serviceType === "experience") {
          await tx.delete(stayeaExperiencesTable).where(eq(stayeaExperiencesTable.id, service.id))
        }
        return
      }
      const defaultStayImg = "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b"
      const defaultExpImg = "https://images.unsplash.com/photo-1544551763-46a013bb70d5"
      const images: string[] = Array.isArray(service.images) && service.images.length > 0
        ? service.images
        : []
      const attrs = (service.attributes as any) || {}

      if (service.serviceType === "stay") {
        const slug = `${toSlug(service.title || "villa")}-${service.id}`
        const cat = attrs.category || 
          (/homestay/i.test(service.title) ? "homestay" : /căn hộ|apartment/i.test(service.title) ? "apartment" : /khách sạn|hotel/i.test(service.title) ? "hotel" : "villa")
        const rawAmenities: string[] = Array.isArray(attrs.amenities) ? attrs.amenities : []
        const mappedAmenities = rawAmenities.map((a: string) => ({
          icon: "check",
          label: a,
        }))
        const img = images[0] || defaultStayImg

        await tx
          .insert(stayeaAccommodationsTable)
          .values({
            id: service.id,
            title: service.title,
            slug,
            location: service.location || "Phú Quốc",
            category: cat,
            pricePerNight: String(service.price),
            originalPrice: service.originalPrice ? service.originalPrice.toString() : null,
            rating: "0.00",
            reviewCount: 0,
            imageUrl: img,
            gallery: images.length > 0 ? images : [img],
            badge: "Đối tác xác thực",
            bedrooms: Number(attrs.bedrooms) || 1,
            bathrooms: Number(attrs.bathrooms) || 1,
            maxGuests: Number(attrs.maxGuests) || 2,
            amenities: mappedAmenities,
            isFeatured: true,
            hostName: hostName || "Đối tác STAYEA",
            description: service.description || "",
            cancellationPolicy: attrs.cancellationPolicy || null,
          })
          .onConflictDoUpdate({
            target: stayeaAccommodationsTable.id,
            set: {
              title: service.title,
              location: service.location || "Phú Quốc",
              category: cat,
              pricePerNight: String(service.price),
              originalPrice: service.originalPrice ? service.originalPrice.toString() : null,
              imageUrl: img,
              gallery: images.length > 0 ? images : [img],
              bedrooms: Number(attrs.bedrooms) || 1,
              bathrooms: Number(attrs.bathrooms) || 1,
              maxGuests: Number(attrs.maxGuests) || 2,
              amenities: mappedAmenities,
              description: service.description || "",
              hostName: hostName || "Đối tác STAYEA",
              updatedAt: new Date(),
            },
          })
      } else if (service.serviceType === "experience") {
        const slug = `${toSlug(service.title || "tour")}-${service.id}`
        const img = images[0] || defaultExpImg

        await tx
          .insert(stayeaExperiencesTable)
          .values({
            id: service.id,
            title: service.title,
            slug,
            location: service.location || "Phú Quốc",
            category: attrs.category || "tour",
            duration: attrs.duration || "1 ngày",
            rating: "5.00",
            reviewCount: 1,
            price: service.price ? service.price.toString() : "850000",
            originalPrice: service.originalPrice ? service.originalPrice.toString() : null,
            imageUrl: img,
            gallery: images.length > 0 ? images : [img],
            badge: "Tour trải nghiệm",
            departureSchedule: attrs.schedule || "Hàng ngày",
            groupSize: "1-15 khách",
            highlights: attrs.amenities || ["Hướng dẫn viên", "Nước suối"],
            included: ["Xe đưa đón", "Nước suối", "Bảo hiểm du lịch"],
            isFeatured: true,
            description: service.description || "",
          })
          .onConflictDoUpdate({
            target: stayeaExperiencesTable.id,
            set: {
              title: service.title,
              location: service.location || "Phú Quốc",
              price: service.price ? service.price.toString() : "850000",
              originalPrice: service.originalPrice ? service.originalPrice.toString() : null,
              imageUrl: img,
              gallery: images.length > 0 ? images : [img],
              description: service.description || "",
              updatedAt: new Date(),
            },
          })
      }
  }

  async syncAllExistingPartnerServices() {
    let lockAcquired = false
    try {
      // Only one PM2 worker runs startup catalog sync at a time to avoid 4-worker lock contention
      if (typeof (this.db as any).execute === "function") {
        const lockRes = await this.db.execute(
          sql`SELECT pg_try_advisory_lock(hashtextextended('boot:sync-partner-catalog', 0)) AS acquired`
        )
        lockAcquired = Boolean((lockRes as any)?.rows?.[0]?.acquired)
        if (!lockAcquired) {
          return
        }
      }

      // Strictly join approved partners so suspended/rejected partners are NEVER re-published on API restart
      const rows = await this.db
        .select({
          service: partnerServicesTable,
          partner: partnerProfilesTable,
        })
        .from(partnerServicesTable)
        .innerJoin(
          partnerProfilesTable,
          eq(partnerServicesTable.partnerId, partnerProfilesTable.id)
        )
        .where(
          and(
            eq(partnerServicesTable.status, "active"),
            eq(partnerProfilesTable.status, "approved")
          )
        )

      for (const { service: s, partner: p } of rows) {
        const hostName = p.contactName || p.businessName || "Đối tác STAYEA"

        await this.syncServiceToCatalog(s, hostName)

        // Ensure 30-day inventory exists with service's total units capacity
        try {
          const existingInv = await this.db
            .select()
            .from(partnerInventoryTable)
            .where(eq(partnerInventoryTable.serviceId, s.id))
            .limit(1)

          if (existingInv.length === 0) {
            const totalUnits = Math.max(
              1,
              Number((s.attributes as any)?.totalUnits) ||
              Number((s.attributes as any)?.capacity) ||
              (s.serviceType === "experience" ? 20 : 1)
            )
            const today = new Date()
            const initialDates = []
            for (let i = 0; i < 30; i++) {
              const d = new Date(today)
              d.setDate(today.getDate() + i)
              const dateStr = d.toISOString().split("T")[0] || d.toISOString().slice(0, 10)
              initialDates.push({
                id: generateUid("inv"),
                partnerId: s.partnerId,
                serviceId: s.id,
                date: dateStr,
                totalSlots: totalUnits,
                bookedSlots: 0,
                isAvailable: true,
                priceOverride: null,
                note: null,
              })
            }
            await this.db.insert(partnerInventoryTable).values(initialDates).onConflictDoNothing()
          }
        } catch {}
      }
      console.log(`[StayeaPartnerService] Synced ${rows.length} active approved-partner services to catalog tables.`)
    } catch (err) {
      console.error("[StayeaPartnerService] Error syncing existing services:", err)
    } finally {
      if (lockAcquired && typeof (this.db as any).execute === "function") {
        await this.db
          .execute(sql`SELECT pg_advisory_unlock(hashtextextended('boot:sync-partner-catalog', 0))`)
          .catch(() => {})
      }
    }
  }

  // ==========================================
  // 1. PARTNER PROFILE MANAGEMENT
  // ==========================================

  /**
   * Resolve and strictly verify that the caller owns the requested partnerId
   * (unless the caller holds the ADMIN role). Never falls back to another partner.
   */
  async resolveAuthorizedPartnerId(
    userId: string | undefined,
    userRoles: string[] | undefined,
    requestedPartnerId?: string
  ): Promise<string> {
    if (!userId) {
      throw new UnauthorizedException("Vui lòng đăng nhập tài khoản Đối tác")
    }

    const isAdmin = Array.isArray(userRoles) && userRoles.includes("ADMIN")

    if (requestedPartnerId && requestedPartnerId.trim().length > 0) {
      const targetId = requestedPartnerId.trim()
      const [partner] = await this.db
        .select()
        .from(partnerProfilesTable)
        .where(eq(partnerProfilesTable.id, targetId))
        .limit(1)

      if (!partner) {
        throw new NotFoundException(`Không tìm thấy hồ sơ đối tác "${targetId}"`)
      }

      if (!isAdmin && partner.userId !== userId) {
        throw new ForbiddenException("Bạn không có quyền truy cập hồ sơ đối tác này")
      }

      return partner.id
    }

    const profile = await this.getProfileByUserId(userId)
    if (!profile) {
      throw new ForbiddenException("Tài khoản chưa liên kết hồ sơ đối tác STAYEA")
    }

    return profile.id
  }

  async getProfileByUserId(userId: string) {
    const [profile] = await this.db
      .select()
      .from(partnerProfilesTable)
      .where(eq(partnerProfilesTable.userId, userId))
      .orderBy(desc(partnerProfilesTable.createdAt))
      .limit(1)

    return profile || null
  }

  async getAllProfilesByUserId(userId: string) {
    return this.db
      .select()
      .from(partnerProfilesTable)
      .where(eq(partnerProfilesTable.userId, userId))
      .orderBy(desc(partnerProfilesTable.createdAt))
  }

  async getProfileById(id: string, db: DrizzleDb = this.db) {
    const [profile] = await db
      .select()
      .from(partnerProfilesTable)
      .where(eq(partnerProfilesTable.id, id))
      .limit(1)

    if (!profile) {
      throw new NotFoundException(`Partner with ID "${id}" not found`)
    }
    return profile
  }

  async registerPartner(userId: string, dto: RegisterPartnerDto) {
    const partnerId = generateUid("ptn")

    const [newProfile] = await this.db
      .insert(partnerProfilesTable)
      .values({
        id: partnerId,
        userId,
        businessName: dto.businessName,
        businessType: dto.businessType,
        contactName: dto.contactName,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        city: dto.city || "Phú Quốc",
        taxId: dto.taxId,
        bankName: dto.bankName,
        bankAccount: dto.bankAccount,
        bankAccountHolder: dto.bankAccountHolder,
        status: "pending",
        commissionRate: "10.00",
        rating: "0.00",
        totalOrders: 0,
        metadata: {},
      })
      .returning()

    // Elevate user role to PARTNER if they were USER
    await this.db
      .update(usersTable)
      .set({ role: "PARTNER" })
      .where(and(eq(usersTable.id, userId), eq(usersTable.role, "USER")))

    this.eventEmitter?.emit("stayea.partner.updated", {
      partnerId: newProfile?.id,
      status: "pending",
      action: "created",
    })

    return newProfile
  }

  async updateProfile(userId: string, dto: UpdatePartnerProfileDto) {
    const profile = await this.getProfileByUserId(userId)
    if (!profile) {
      throw new NotFoundException("Chưa tìm thấy hồ sơ đối tác")
    }

    const [updated] = await this.db
      .update(partnerProfilesTable)
      .set({
        ...(dto.businessName ? { businessName: dto.businessName } : {}),
        ...(dto.contactName ? { contactName: dto.contactName } : {}),
        ...(dto.phone ? { phone: dto.phone } : {}),
        ...(dto.email ? { email: dto.email } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.city ? { city: dto.city } : {}),
        ...(dto.taxId !== undefined ? { taxId: dto.taxId } : {}),
        ...(dto.bankName !== undefined ? { bankName: dto.bankName } : {}),
        ...(dto.bankAccount !== undefined ? { bankAccount: dto.bankAccount } : {}),
        ...(dto.bankAccountHolder !== undefined
          ? { bankAccountHolder: dto.bankAccountHolder }
          : {}),
      })
      .where(eq(partnerProfilesTable.id, profile.id))
      .returning()

    return updated
  }

  async getAllPartnersForAdmin(query?: { search?: string; status?: string; type?: string }) {
    let conditions = []

    if (query?.status) {
      conditions.push(eq(partnerProfilesTable.status, query.status as any))
    }
    if (query?.type) {
      conditions.push(eq(partnerProfilesTable.businessType, query.type as any))
    }
    if (query?.search) {
      const s = `%${query.search}%`
      conditions.push(
        or(
          ilike(partnerProfilesTable.businessName, s),
          ilike(partnerProfilesTable.contactName, s),
          ilike(partnerProfilesTable.phone, s),
          ilike(partnerProfilesTable.email, s)
        )
      )
    }

    const partners = await this.db
      .select()
      .from(partnerProfilesTable)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(partnerProfilesTable.createdAt))

    if (!partners.length) return []

    // Aggregate orders, services, and fleet counts directly in PostgreSQL via GROUP BY
    // instead of loading entire tables into Node.js memory.
    const partnerIds = partners.map((p) => p.id)
    const [orderStats, serviceStats, fleetStats] = await Promise.all([
      this.db
        .select({
          partnerId: partnerOrdersTable.partnerId,
          totalOrders: sql<number>`count(*)::int`,
          completedOrders: sql<number>`count(*) FILTER (WHERE ${partnerOrdersTable.status} = 'completed')::int`,
          totalRevenue: sql<number>`coalesce(sum(CASE WHEN ${partnerOrdersTable.status} NOT IN ('cancelled', 'partner_rejected') THEN ${partnerOrdersTable.totalAmount}::numeric ELSE 0 END), 0)::float8`,
          partnerEarned: sql<number>`coalesce(sum(CASE WHEN ${partnerOrdersTable.status} NOT IN ('cancelled', 'partner_rejected') THEN ${partnerOrdersTable.partnerPayoutAmount}::numeric ELSE 0 END), 0)::float8`,
          completedEarned: sql<number>`coalesce(sum(CASE WHEN ${partnerOrdersTable.status} = 'completed' THEN ${partnerOrdersTable.partnerPayoutAmount}::numeric ELSE 0 END), 0)::float8`,
        })
        .from(partnerOrdersTable)
        .where(inArray(partnerOrdersTable.partnerId, partnerIds))
        .groupBy(partnerOrdersTable.partnerId),
      this.db
        .select({
          partnerId: partnerServicesTable.partnerId,
          servicesCount: sql<number>`count(*)::int`,
        })
        .from(partnerServicesTable)
        .where(and(inArray(partnerServicesTable.partnerId, partnerIds), ne(partnerServicesTable.status, "archived")))
        .groupBy(partnerServicesTable.partnerId),
      this.db
        .select({
          partnerId: partnerServicesTable.partnerId,
          fleetTotalCount: sql<number>`count(*)::int`,
          fleetVerifiedCount: sql<number>`count(*) FILTER (WHERE ${fleetVehiclesTable.verifiedAt} IS NOT NULL)::int`,
        })
        .from(fleetVehiclesTable)
        .innerJoin(partnerServicesTable, eq(partnerServicesTable.id, fleetVehiclesTable.serviceId))
        .where(and(inArray(partnerServicesTable.partnerId, partnerIds), ne(partnerServicesTable.status, "archived")))
        .groupBy(partnerServicesTable.partnerId),
    ])

    const orderMap = new Map(orderStats.map((r) => [r.partnerId, r]))
    const serviceMap = new Map(serviceStats.map((r) => [r.partnerId, r]))
    const fleetMap = new Map(fleetStats.map((r) => [r.partnerId, r]))

    return partners.map((p) => {
      const o = orderMap.get(p.id)
      const s = serviceMap.get(p.id)
      const f = fleetMap.get(p.id)
      const fleetTotalCount = Number(f?.fleetTotalCount ?? 0)
      const fleetVerifiedCount = Number(f?.fleetVerifiedCount ?? 0)
      const fleetPendingCount = Math.max(0, fleetTotalCount - fleetVerifiedCount)
      const totalRevenue = Number(o?.totalRevenue ?? 0)
      const partnerEarned = Number(o?.partnerEarned ?? 0)
      const completedEarned = Number(o?.completedEarned ?? 0)
      const totalOrders = Number(o?.totalOrders ?? 0)
      const completedOrdersCount = Number(o?.completedOrders ?? 0)
      const servicesCount = Number(s?.servicesCount ?? 0)

      return {
        ...p,
        totalRevenue,
        revenue: totalRevenue,
        partnerEarned,
        completedEarned,
        totalOrders,
        ordersCount: totalOrders,
        completedOrdersCount,
        propertiesCount: servicesCount,
        servicesCount,
        fleetTotalCount,
        fleetVerifiedCount,
        fleetPendingCount,
      }
    })
  }

  async adminUpdatePartnerStatus(id: string, dto: AdminUpdatePartnerStatusDto) {
    const partner = await this.getProfileById(id)
    const [updated] = await this.db
      .update(partnerProfilesTable)
      .set({
        status: dto.status,
        ...(dto.commissionRate !== undefined
          ? { commissionRate: dto.commissionRate.toFixed(2) }
          : {}),
        ...(dto.adminNotes || dto.rentalCommissionPerDay !== undefined
          ? {
              metadata: {
                ...(partner.metadata || {}),
                ...(dto.adminNotes ? { adminNotes: dto.adminNotes } : {}),
                ...(dto.rentalCommissionPerDay !== undefined ? { rentalCommissionPerDay: dto.rentalCommissionPerDay } : {}),
                reviewedAt: new Date().toISOString(),
              },
            }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(partnerProfilesTable.id, partner.id))
      .returning()

    if (dto.status !== "approved") {
      const partnerSvcs = await this.db
        .select({ id: partnerServicesTable.id })
        .from(partnerServicesTable)
        .where(eq(partnerServicesTable.partnerId, partner.id))
      const svcIds = partnerSvcs.map((s) => s.id)
      if (svcIds.length > 0) {
        await this.db
          .delete(stayeaAccommodationsTable)
          .where(inArray(stayeaAccommodationsTable.id, svcIds))
          .catch(() => {})
        await this.db
          .delete(stayeaExperiencesTable)
          .where(inArray(stayeaExperiencesTable.id, svcIds))
          .catch(() => {})
      }
    }

    this.eventEmitter?.emit("stayea.partner.updated", {
      partnerId: partner.id,
      status: dto.status,
      action: "status_updated",
    })

    return updated
  }

  async adminCreatePartner(dto: AdminCreatePartnerDto) {
    const partnerId = generateUid("ptn")
    const userId = generateUid("usr_partner")

    const [newProfile] = await this.db
      .insert(partnerProfilesTable)
      .values({
        id: partnerId,
        userId,
        businessName: dto.businessName,
        businessType: dto.businessType || "homestay",
        contactName: dto.contactName,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
        city: dto.city || "Phú Quốc",
        taxId: dto.taxId,
        bankName: dto.bankName,
        bankAccount: dto.bankAccount,
        bankAccountHolder: dto.bankAccountHolder,
        status: dto.status || "approved",
        commissionRate: (dto.commissionRate || 10).toFixed(2),
        rating: "0.00",
        totalOrders: 0,
        metadata: {},
      })
      .returning()

    return newProfile
  }

  // ==========================================
  // 2. PARTNER SERVICES (HOMESTAYS, CARS, TOURS)
  // ==========================================

  async getPartnerServices(partnerId: string) {
    return this.db
      .select()
      .from(partnerServicesTable)
      .where(and(eq(partnerServicesTable.partnerId, partnerId), ne(partnerServicesTable.status, "archived")))
      .orderBy(desc(partnerServicesTable.createdAt))
  }

  async getAllActiveServices(query?: {
    type?: string
    search?: string
    location?: string
    partnerId?: string
  }) {
    const approvedPartners = await this.db
      .select({ id: partnerProfilesTable.id })
      .from(partnerProfilesTable)
      .where(eq(partnerProfilesTable.status, "approved"))
    const approvedPartnerIds = approvedPartners.map((partner) => partner.id)
    if (approvedPartnerIds.length === 0) return []
    const conditions = [
      eq(partnerServicesTable.status, "active"),
      inArray(partnerServicesTable.partnerId, approvedPartnerIds),
    ]

    if (query?.partnerId) {
      conditions.push(eq(partnerServicesTable.partnerId, query.partnerId))
    }
    if (query?.type) {
      const t = query.type.toLowerCase()
      const mapped =
        t === "homestay" || t === "villa" || t === "stay"
          ? "stay"
          : t === "tour" || t === "experience"
            ? "experience"
            : t === "car" || t === "transport"
              ? "transport"
              : t
      conditions.push(eq(partnerServicesTable.serviceType, mapped as any))
    }
    if (query?.location) {
      conditions.push(ilike(partnerServicesTable.location, `%${query.location}%`))
    }
    if (query?.search) {
      const s = `%${query.search}%`
      conditions.push(
        sql`(${partnerServicesTable.title} ILIKE ${s} OR coalesce(${partnerServicesTable.description}, '') ILIKE ${s} OR ${partnerServicesTable.location} ILIKE ${s})`
      )
    }

    return this.db
      .select()
      .from(partnerServicesTable)
      .where(and(...conditions))
      .orderBy(desc(partnerServicesTable.createdAt))
  }

  async createService(
    partnerId: string,
    dto: CreatePartnerServiceDto
  ) {
    const profile = await this.getProfileById(partnerId)

    const serviceId = generateUid("svc")
    const isPartnerApproved = profile.status === "approved"
    const serviceStatus =
      dto.status === "inactive" ? "inactive" : isPartnerApproved ? (dto.status ?? "active") : "pending_approval"

    const [service] = await this.db
      .insert(partnerServicesTable)
      .values({
        id: serviceId,
        partnerId,
        serviceType: dto.serviceType,
        title: dto.title,
        description: dto.description || "",
        location: dto.location,
        price: dto.price.toString(),
        originalPrice: dto.originalPrice ? dto.originalPrice.toString() : null,
        unit: dto.unit || (dto.serviceType === "transport" ? "ngày" : "đêm"),
        images: dto.images || [],
        attributes: { ...dto.attributes, ...(dto.serviceType === "transport" && isDailyUnit(dto.unit || "ngày") ? { requiresVerifiedFleet: true } : {}) },
        status: serviceStatus,
      })
      .returning()

    if (!service) {
      throw new Error("Không thể khởi tạo dịch vụ")
    }

    // Automatically sync into public catalog only if active and approved
    if (serviceStatus === "active" && isPartnerApproved) {
      await this.syncServiceToCatalog(
        service,
        profile?.contactName || profile?.businessName
      )
    }

    // Auto-initialize 30 days of inventory using totalUnits capacity
    try {
      const totalUnits = Math.max(
        1,
        Number((dto.attributes as any)?.totalUnits) ||
        Number((dto.attributes as any)?.capacity) ||
        (dto.serviceType === "experience" ? 20 : 1)
      )
      const today = new Date()
      const initialDates = []
      for (let i = 0; i < 30; i++) {
        const d = new Date(today)
        d.setDate(today.getDate() + i)
        const dateStr = d.toISOString().split("T")[0] || d.toISOString().slice(0, 10)
        initialDates.push({
          id: generateUid("inv"),
          partnerId,
          serviceId: service.id,
          date: dateStr,
          totalSlots: totalUnits,
          bookedSlots: 0,
          isAvailable: true,
          priceOverride: null,
          note: null,
        })
      }
      await this.db.insert(partnerInventoryTable).values(initialDates).onConflictDoNothing()
    } catch (invErr) {
      console.error(`[StayeaPartnerService] Failed to auto-initialize inventory for service ${service.id}:`, invErr)
    }

    this.eventEmitter?.emit("stayea.service.updated", {
      partnerId,
      serviceId: service.id,
      status: service.status,
      action: "created",
    })

    return service
  }

  async updateService(
    partnerId: string,
    serviceId: string,
    dto: UpdatePartnerServiceDto
  ) {
    if (!partnerId) {
      throw new ForbiddenException("Không xác định được quyền đối tác")
    }
    const [existing] = await this.db
      .select()
      .from(partnerServicesTable)
      .where(
        and(
          eq(partnerServicesTable.id, serviceId),
          eq(partnerServicesTable.partnerId, partnerId),
          ne(partnerServicesTable.status, "archived")
        )
      )
      .limit(1)

    if (!existing) {
      throw new NotFoundException("Không tìm thấy dịch vụ hoặc bạn không có quyền sửa")
    }

    if (dto.status === "active" && (await this.getProfileById(partnerId)).status !== "approved") throw new BadRequestException("Hồ sơ đối tác chưa được xác minh.")
    const [updated] = await this.db
      .update(partnerServicesTable)
      .set({
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.location ? { location: dto.location } : {}),
        ...(dto.price !== undefined ? { price: dto.price.toString() } : {}),
        ...(dto.originalPrice !== undefined
          ? { originalPrice: dto.originalPrice ? dto.originalPrice.toString() : null }
          : {}),
        ...(dto.unit ? { unit: dto.unit } : {}),
        ...(dto.images ? { images: dto.images } : {}),
        ...(dto.attributes ? { attributes: { ...dto.attributes, requiresVerifiedFleet: existing.attributes.requiresVerifiedFleet === true } } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      })
      .where(
        and(
          eq(partnerServicesTable.id, serviceId),
          eq(partnerServicesTable.partnerId, partnerId),
          ne(partnerServicesTable.status, "archived")
        )
      )
      .returning()

    if (!updated) throw new NotFoundException("Dịch vụ đã được gỡ.")
    // Automatically sync update into catalog (or remove if inactive/pending)
    if (updated) {
      await this.syncServiceToCatalog(updated)
      this.eventEmitter?.emit("stayea.service.updated", {
        partnerId,
        serviceId: updated.id,
        status: updated.status,
        action: "updated",
      })
    }

    return updated
  }

  async adminDeleteService(serviceId: string) {
    const [service] = await this.db.select({ partnerId: partnerServicesTable.partnerId })
      .from(partnerServicesTable).where(eq(partnerServicesTable.id, serviceId))
    if (!service) throw new NotFoundException("Không tìm thấy dịch vụ.")
    return this.deleteService(service.partnerId, serviceId)
  }

  async deleteService(partnerId: string, serviceId: string) {
    if (!partnerId) {
      throw new ForbiddenException("Không xác định được quyền đối tác")
    }
    const changed = await this.db.transaction(async tx => {
      await lockSupply(tx, serviceId)
      const [service] = await tx.select().from(partnerServicesTable)
        .where(and(eq(partnerServicesTable.id, serviceId), eq(partnerServicesTable.partnerId, partnerId)))
        .for("update")
      if (!service) throw new NotFoundException("Không tìm thấy dịch vụ hoặc bạn không có quyền xóa.")
      if (service.status === "archived") return false

      if (service.serviceType === "transport") {
        const [busy] = await tx.select({ id: fleetVehiclesTable.id }).from(fleetVehiclesTable)
          .leftJoin(rentalHandoversTable, and(
            eq(rentalHandoversTable.vehicleId, fleetVehiclesTable.id),
            isNull(rentalHandoversTable.returnedAt),
          ))
          .where(and(eq(fleetVehiclesTable.serviceId, serviceId), or(
            eq(fleetVehiclesTable.status, "rented"),
            sql`${rentalHandoversTable.vehicleId} IS NOT NULL`,
          ))).limit(1)
        if (busy) throw new ConflictException("Có xe chưa trả. Hãy hoàn tất biên bản trả xe trước khi xóa dịch vụ.")
      }

      const [order] = await tx.select({ id: partnerOrdersTable.id }).from(partnerOrdersTable)
        .leftJoin(stayeaBookingsTable, eq(stayeaBookingsTable.id, partnerOrdersTable.bookingId))
        .where(and(eq(partnerOrdersTable.serviceId, serviceId),
          // Legacy cancellations can leave a pending queue row. Never ignore an actual handover.
          or(isNull(stayeaBookingsTable.id), inArray(stayeaBookingsTable.status, ["pending", "confirmed"]),
            inArray(partnerOrdersTable.status, ["sent_to_partner", "partner_accepted", "in_progress"])),
          inArray(partnerOrdersTable.status, ["pending_admin", "admin_approved", "sent_to_partner", "partner_accepted", "in_progress"]),
        )).limit(1)
      const details = stayeaBookingsTable.details
      const [booking] = await tx.select({ id: stayeaBookingsTable.id }).from(stayeaBookingsTable)
        .where(and(inArray(stayeaBookingsTable.status, ["pending", "confirmed"]), or(
          and(inArray(stayeaBookingsTable.bookingType, ["stay", "combo"]), sql`${details}->>'stayId' = ${serviceId}`),
          and(inArray(stayeaBookingsTable.bookingType, ["experience", "combo"]), sql`coalesce(${details}->>'experienceId', ${details}->>'serviceId') = ${serviceId}`),
          and(eq(stayeaBookingsTable.bookingType, "transport"), sql`coalesce(${details}->>'serviceId', ${details}->>'stayId', ${details}->'metadata'->>'catalogItemId') = ${serviceId}`),
          and(eq(stayeaBookingsTable.bookingType, "package"), sql`coalesce(${details}->>'packageId', ${details}->>'serviceId') = ${serviceId}`),
        ))).limit(1)
      const [reserved] = await tx.select({ id: partnerInventoryTable.id }).from(partnerInventoryTable)
        .where(and(eq(partnerInventoryTable.serviceId, serviceId), gte(partnerInventoryTable.date, businessDate()),
          sql`${partnerInventoryTable.bookedSlots} > 0`)).limit(1)
      if (order || booking || reserved) {
        throw new ConflictException("Dịch vụ còn đơn hoặc lịch đã đặt. Hãy tạm dừng mở bán và xử lý các đơn trước khi xóa.")
      }

      // Keep fleet identity, contracts, PMS links and order history for reconciliation.
      await tx.update(partnerServicesTable).set({ status: "archived" })
        .where(eq(partnerServicesTable.id, serviceId))
      await this.writeCatalog(tx, { ...service, status: "archived" })
      await tx.update(partnerInventoryTable).set({ isAvailable: false })
        .where(and(eq(partnerInventoryTable.serviceId, serviceId), gte(partnerInventoryTable.date, businessDate())))
      return true
    })
    if (changed) this.eventEmitter?.emit("stayea.service.updated", {
      partnerId, serviceId, status: "archived", action: "deleted",
    })
    return { success: true, deletedId: serviceId }
  }

  // ==========================================
  // 3. INVENTORY & AVAILABILITY
  // ==========================================

  async getInventory(serviceId: string, startDate?: string, endDate?: string) {
    const [svc] = await this.db.select().from(partnerServicesTable).where(eq(partnerServicesTable.id, serviceId)).limit(1)
    if (!svc || svc.status === "archived") return []
    let conditions = [eq(partnerInventoryTable.serviceId, serviceId)]

    if (startDate) {
      conditions.push(gte(partnerInventoryTable.date, startDate))
    }
    if (endDate) {
      conditions.push(lte(partnerInventoryTable.date, endDate))
    }

    const rows = await this.db
      .select()
      .from(partnerInventoryTable)
      .where(and(...conditions))
      .orderBy(partnerInventoryTable.date)
    const first = startDate || rows[0]?.date
    const last = endDate || rows.at(-1)?.date
    if (!first || !last) return rows
    const from = calendarTime(first)
    const to = calendarTime(last)
    if (to < from || to - from > 366 * 86400000) {
      if (!startDate && !endDate) {
        const used = await occupiedUnits(this.db, serviceId, first, last)
        return rows.map(row => ({ ...row, bookedSlots: row.bookedSlots + used(row.date) }))
      }
      throw new BadRequestException("Khoảng lịch không hợp lệ.")
    }
    const used = await occupiedUnits(this.db, serviceId, first, last)
    const fleet = svc.serviceType === "transport" ? await fleetCapacity(this.db, serviceId, svc.attributes.requiresVerifiedFleet === true) : svc.serviceType === "stay" ? await physicalCapacity(this.db, serviceId, svc.partnerId, first, last) : () => Infinity
    const records = new Map(rows.map(row => [row.date, row]))
    return Array.from({ length: (to - from) / 86400000 + 1 }, (_, i) => {
      const date = new Date(from + i * 86400000).toISOString().slice(0, 10)
      const row = records.get(date)
      return { ...row, date, fleetCapacity: Number.isFinite(fleet(date)) ? fleet(date) : undefined, isAvailable: row?.isAvailable ?? true,
        totalSlots: row?.totalSlots ?? Number((svc.attributes as any)?.totalUnits ?? (svc.attributes as any)?.capacity ?? 1),
        bookedSlots: (row?.bookedSlots ?? 0) + used(date) }
    })
  }

  async bulkUpdateInventory(partnerId: string, dto: BulkUpdateInventoryDto) {
    return this.db.transaction(async tx => {
      await lockSupply(tx, dto.serviceId)
    const [service] = await tx
      .select()
      .from(partnerServicesTable)
      .where(
        and(
          eq(partnerServicesTable.id, dto.serviceId),
          eq(partnerServicesTable.partnerId, partnerId)
        )
      )
      .limit(1)

    if (!service || service.status === "archived") {
      throw new NotFoundException("Dịch vụ không tồn tại hoặc không thuộc đối tác")
    }

    if (!dto.dates.length) return []
    const dates = dto.dates.map(item => {
      calendarTime(item.date)
      return item.date
    }).toSorted()
    const used = await occupiedUnits(tx, dto.serviceId, dates[0]!, dates[dates.length - 1]!)
    const existing = await tx.select({ date: partnerInventoryTable.date, bookedSlots: partnerInventoryTable.bookedSlots })
      .from(partnerInventoryTable)
      .where(and(eq(partnerInventoryTable.serviceId, dto.serviceId), inArray(partnerInventoryTable.date, dates)))
    const externalBookings = new Map(existing.map(row => [row.date, row.bookedSlots]))
    const defaultSlots = Number(service.attributes.totalUnits ?? service.attributes.capacity ?? 1)
    const results = []
    for (const item of dto.dates) {
      const occupied = used(item.date) + (externalBookings.get(item.date) ?? 0)
      if (item.totalSlots !== undefined && (!Number.isSafeInteger(item.totalSlots) || item.totalSlots < occupied)) {
        throw new BadRequestException(`Số lượng mở bán ngày ${item.date} thấp hơn số lượng đã đặt hoặc không hợp lệ.`)
      }
      if (item.priceOverride != null && (!Number.isSafeInteger(item.priceOverride) || item.priceOverride <= 0)) {
        throw new BadRequestException("Giá riêng theo ngày phải là số nguyên dương.")
      }
      const invId = generateUid("inv")
      const [upserted] = await tx
        .insert(partnerInventoryTable)
        .values({
          id: invId,
          partnerId,
          serviceId: dto.serviceId,
          date: item.date,
          totalSlots: item.totalSlots ?? defaultSlots,
          bookedSlots: 0,
          isAvailable: item.isAvailable ?? true,
          priceOverride: item.priceOverride ? item.priceOverride.toString() : null,
          note: item.note || null,
        })
        .onConflictDoUpdate({
          target: [partnerInventoryTable.serviceId, partnerInventoryTable.date],
          set: {
            ...(item.totalSlots !== undefined ? { totalSlots: item.totalSlots } : {}),
            ...(item.isAvailable !== undefined ? { isAvailable: item.isAvailable } : {}),
            ...(item.priceOverride !== undefined
              ? {
                  priceOverride: item.priceOverride
                    ? item.priceOverride.toString()
                    : null,
                }
              : {}),
            ...(item.note !== undefined ? { note: item.note } : {}),
          },
        })
        .returning()

      results.push(upserted)
    }

    return results
    }).then((results) => {
      if (results.length > 0) {
        this.eventEmitter?.emit("stayea.inventory.updated", {
          partnerId,
          serviceId: dto.serviceId,
        })
      }
      return results
    })
  }

  // ==========================================
  // 4. ORDERS WORKFLOW (AI AGENT -> ADMIN -> PARTNER)
  // ==========================================

  /**
   * Step 1: AI Agent or Customer creates draft order -> enters `pending_admin` queue.
   */
  async createDraftOrder(dto: CreateDraftOrderDto) {
    // Validate customer phone: strip whitespace, hyphens, dots
    const cleanPhone = (dto.customerPhone || "").replace(/[\s.-]/g, "")
    const vnPhoneRegex = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/
    if (!vnPhoneRegex.test(cleanPhone)) {
      throw new BadRequestException(
        `Số điện thoại không hợp lệ ("${dto.customerPhone}"). Vui lòng cung cấp số di động Việt Nam hợp lệ (ví dụ: 0912345678 hoặc +84912345678).`
      )
    }

    // Validate start date: must not be in the past
    const todayStr = businessDate()
    if (dto.startDate && dto.startDate < todayStr) {
      throw new BadRequestException(
        `Ngày bắt đầu dịch vụ ("${dto.startDate}") không thể ở trong quá khứ. Vui lòng chọn ngày từ hôm nay (${todayStr}) trở đi.`
      )
    }

    return this.db.transaction(async tx => {
    let targetPartnerId = dto.partnerId
    let verifiedUnitPrice = Math.max(0, Number(dto.unitPrice) || 0)
    const quantity = Math.max(1, Number(dto.quantity) || 1)
    let verifiedTotalAmount = Math.max(0, Number(dto.totalAmount) || 0)

    let dailyRental = false
    if (dto.serviceId) {
      await lockSupply(tx, dto.serviceId)
      const [service] = await tx
        .select()
        .from(partnerServicesTable)
        .where(eq(partnerServicesTable.id, dto.serviceId))
        .limit(1)
      if (!service || service.status !== "active" || service.serviceType !== dto.serviceType) throw new NotFoundException("Dịch vụ không tồn tại hoặc sai loại.")
      if (!Number.isSafeInteger(quantity) || quantity < 1) throw new BadRequestException("Số lượng không hợp lệ.")
      if (service.serviceType === "stay" || service.serviceType === "transport") {
        dailyRental = service.serviceType === "transport" && isDailyUnit(service.unit)
        const supply = await checkSupply(tx, service.id, service.serviceType, dto.startDate, dto.endDate || dto.startDate, 1, quantity)
        verifiedTotalAmount = supply.amount
        verifiedUnitPrice = Number(service.price)
        targetPartnerId = service.partnerId
      } else {
        targetPartnerId = service.partnerId
        verifiedUnitPrice = Number(service.price)
        let units = quantity
        if (dto.startDate && dto.endDate) {
          const ms = new Date(dto.endDate).getTime() - new Date(dto.startDate).getTime()
          const diffDays = Math.round(ms / 86_400_000)
          if (Number.isFinite(diffDays) && diffDays > 0) {
            units = service.serviceType === "experience" ? quantity : diffDays * quantity
          }
        }
        verifiedTotalAmount = verifiedUnitPrice * units
      }
    }

    const partner = await this.getProfileById(targetPartnerId, tx)
    const orderId = generateUid("pord")
    const orderCode = `STY-ORD-${Date.now().toString().slice(-6)}-${randomUUID().slice(0, 4).toUpperCase()}`

    const vehicleDays = quantity * Math.max(1, (Date.parse(dto.endDate || dto.startDate) - Date.parse(dto.startDate)) / 86400000)
    const commissionAmount = partnerCommission(partner, dailyRental, vehicleDays, verifiedTotalAmount)


    const lines = dailyRental ? quantity : 1
    const orders = await tx
      .insert(partnerOrdersTable)
      .values(Array.from({ length: lines }, (_, i) => ({
        id: i === 0 ? orderId : generateUid("pord"),
        orderCode: i === 0 ? orderCode : orderCode + "-" + (i + 1),
        partnerId: partner.id,
        serviceId: dto.serviceId,
        customerName: dto.customerName,
        customerPhone: cleanPhone,
        customerEmail: dto.customerEmail || null,
        serviceTitle: dto.serviceTitle,
        serviceType: dto.serviceType,
        startDate: dto.startDate,
        endDate: dto.endDate || null,
        quantity: dailyRental ? 1 : quantity,
        unitPrice: verifiedUnitPrice.toString(),
        totalAmount: (verifiedTotalAmount / lines).toString(),
        commissionAmount: (Math.round(commissionAmount * (i + 1) / lines) - Math.round(commissionAmount * i / lines)).toString(),
        partnerPayoutAmount: (verifiedTotalAmount / lines - (Math.round(commissionAmount * (i + 1) / lines) - Math.round(commissionAmount * i / lines))).toString(),
        status: "pending_admin" as const,
        source: dto.source || "direct_customer",
        adminNotes: dto.adminNotes || null,
      })))
      .returning()

    return { ...orders[0]!, relatedOrderCodes: orders.slice(1).map(row => row.orderCode) }
    })
  }

  /**
   * Admin view: see all orders with status filtering
   */
  async getAdminOrders(query?: { status?: string; search?: string; partnerId?: string }) {
    let conditions = []

    if (query?.partnerId) {
      conditions.push(eq(partnerOrdersTable.partnerId, query.partnerId))
    }
    if (query?.search) {
      const s = `%${query.search}%`
      conditions.push(
        or(
          ilike(partnerOrdersTable.orderCode, s),
          ilike(partnerOrdersTable.customerName, s),
          ilike(partnerOrdersTable.customerPhone, s),
          ilike(partnerOrdersTable.serviceTitle, s)
        )
      )
    }

    const rows = await this.db
      .select({
        order: partnerOrdersTable,
        bookingStatus: stayeaBookingsTable.status,
        paymentStatus: stayeaBookingsTable.paymentStatus,
        paymentMethod: stayeaBookingsTable.paymentMethod,
        bookingTitle: stayeaBookingsTable.title,
        bookingDestination: stayeaBookingsTable.destination,
        bookingGuestCount: stayeaBookingsTable.guestCount,
        bookingDetails: stayeaBookingsTable.details,
        serviceDbTitle: partnerServicesTable.title,
        serviceLocation: partnerServicesTable.location,
        serviceAttributes: partnerServicesTable.attributes,
        serviceImages: partnerServicesTable.images,
        partnerFacilityName: partnerProfilesTable.businessName,
        partnerFacilityAddress: partnerProfilesTable.address,
      })
      .from(partnerOrdersTable)
      .leftJoin(stayeaBookingsTable, eq(partnerOrdersTable.bookingId, stayeaBookingsTable.id))
      .leftJoin(partnerServicesTable, eq(partnerOrdersTable.serviceId, partnerServicesTable.id))
      .leftJoin(partnerProfilesTable, eq(partnerOrdersTable.partnerId, partnerProfilesTable.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(partnerOrdersTable.createdAt))

    return rows.map((r) => {
      const details = (r.bookingDetails as any) || {}
      const awaiting = ["pending_admin", "admin_approved"].includes(r.order.status)
      const ended = r.bookingStatus && ["cancelled", "completed", "refunded"].includes(r.bookingStatus)
      const expired = r.bookingStatus === "pending" && isExpiredHold({ status: r.bookingStatus, details: r.bookingDetails })
      const status = awaiting && ended
        ? (r.bookingStatus === "completed" ? "completed" : "cancelled")
        : r.order.status
      return {
        ...r.order,
        status,
        expired,
        canPreapprove: status === "pending_admin" && !expired && r.bookingStatus === "pending" &&
          r.paymentStatus === "unpaid" && r.paymentMethod === "vietqr" && typeof details.metadata?.expiresAt === "string",
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        bookingStatus: r.bookingStatus,

        customerNote: r.order.customerNote || details?.contactInfo?.note || "",
        propertyName: r.bookingTitle || r.partnerFacilityName || r.serviceDbTitle || r.order.serviceTitle,
        facilityName: r.partnerFacilityName || "",
        propertyLocation: r.serviceLocation || r.bookingDestination || r.partnerFacilityAddress || "Phú Quốc",
        roomType: details?.roomType || r.serviceDbTitle || r.order.serviceTitle,
        nightCount: details?.nightCount || null,
        guestCount: r.bookingGuestCount || r.order.quantity || 1,
        roomAttributes: r.serviceAttributes || null,
        serviceImages: r.serviceImages || [],
      }
    }).filter(order => !query?.status || order.status === query.status)
  }

  /**
   * Step 2: Admin approves order -> status becomes `sent_to_partner`
   */
  async adminApproveOrder(orderId: string, dto?: AdminApproveOrderDto) {
    return this.db.transaction(async tx => {
      const [order] = await tx
        .select()
        .from(partnerOrdersTable)
        .where(eq(partnerOrdersTable.id, orderId))
        .limit(1)

      if (!order) {
        throw new NotFoundException("Đơn hàng không tồn tại")
      }

      if (order.status !== "pending_admin") {
        throw new BadRequestException(
          `Không thể duyệt đơn này vì trạng thái hiện tại là: "${order.status}"`
        )
      }

      const preapprove = dto?.preapprove === true
      if (preapprove && (!order.bookingId || dto?.reassignPartnerId)) {
        throw new BadRequestException("Chỉ duyệt trước đơn VietQR đã giữ chỗ.")
      }
      if (order.bookingId) {
        const [booking] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, order.bookingId)).limit(1).for("update")
        if (!booking || !["pending", "confirmed"].includes(booking.status)) throw new BadRequestException("Đơn đặt đã kết thúc.")
        if (isExpiredHold(booking)) throw new BadRequestException("Đơn giữ chỗ đã hết hạn.")
        if (preapprove) {
          if (booking.status !== "pending" || booking.paymentStatus !== "unpaid" || booking.paymentMethod !== "vietqr" ||
              typeof booking.details?.metadata?.expiresAt !== "string") {
            throw new ConflictException("Trạng thái thanh toán đã thay đổi. Vui lòng tải lại đơn.")
          }
          // Payment confirmation dispatches admin_approved orders. Never extend the hold or mark it paid here.
          const [approved] = await tx.update(partnerOrdersTable)
            .set({ status: "admin_approved", adminNotes: "Đã duyệt trước, chờ thanh toán VietQR." })
            .where(and(eq(partnerOrdersTable.id, orderId), eq(partnerOrdersTable.status, "pending_admin")))
            .returning()
          if (!approved) throw new ConflictException("Trạng thái đơn đã thay đổi.")
          return approved
        }
        if (booking.paymentStatus !== "paid" && booking.paymentMethod !== "checkin") throw new BadRequestException("Đơn đang chờ thanh toán.")
      }

      let targetPartnerId = order.partnerId
      let commissionAmount = order.commissionAmount
      let partnerPayoutAmount = order.partnerPayoutAmount

      if (dto?.reassignPartnerId && dto.reassignPartnerId !== order.partnerId) {
        const [owned] = await tx.select({ id: partnerServicesTable.id }).from(partnerServicesTable).where(eq(partnerServicesTable.id, order.serviceId)).limit(1)
        if (owned) throw new BadRequestException("Đơn đã giữ chỗ theo dịch vụ cụ thể. Vui lòng đặt lại đúng dịch vụ khi đổi nhà cung cấp.")
        const reassignedPartner = await this.getProfileById(dto.reassignPartnerId, tx)
        if (reassignedPartner.status !== "approved") {
          throw new BadRequestException("Đối tác được điều phối phải ở trạng thái đã duyệt (approved)")
        }
        targetPartnerId = reassignedPartner.id
        const total = Number(order.totalAmount || 0)
        const rate = Number.parseFloat(reassignedPartner.commissionRate || "10.00") / 100
        const comm = Math.round(total * rate)
        commissionAmount = comm.toString()
        partnerPayoutAmount = (total - comm).toString()
      }

      const [updated] = await tx
        .update(partnerOrdersTable)
        .set({
          status: "sent_to_partner",
          partnerId: targetPartnerId,
          commissionAmount,
          partnerPayoutAmount,
          adminNotes: dto?.adminNotes || order.adminNotes,
        })
        .where(and(eq(partnerOrdersTable.id, orderId), eq(partnerOrdersTable.status, "pending_admin")))
        .returning()

      if (!updated) throw new BadRequestException("Trạng thái đơn đã thay đổi.")

      if (order.bookingId) {
        await tx
          .update(stayeaBookingsTable)
          .set({ status: "confirmed", updatedAt: new Date() })
          .where(eq(stayeaBookingsTable.id, order.bookingId))

      }

      return updated
    })
  }

  /**
   * Step 2b: Admin cancels or rejects an order
   */
  async adminRejectOrder(orderId: string, reason?: string, expectedStatus?: string) {
    return this.db.transaction(async tx => {
      const [order] = await tx
        .select()
        .from(partnerOrdersTable)
        .where(eq(partnerOrdersTable.id, orderId))
        .limit(1)

      if (!order) {
        throw new NotFoundException("Đơn hàng không tồn tại")
      }

      if (expectedStatus && expectedStatus !== order.status) throw new ConflictException("Trạng thái đơn đã thay đổi. Vui lòng kiểm tra lại.")
      if (!["pending_admin", "admin_approved", "sent_to_partner"].includes(order.status)) throw new BadRequestException("Đơn đã bắt đầu thực hiện hoặc đã kết thúc.")
      const [linkedBooking] = order.bookingId ? await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, order.bookingId)).for("update") : []
      const alreadyClosed = linkedBooking && ["cancelled", "refunded"].includes(linkedBooking.status)
      if (linkedBooking?.status === "completed" || (alreadyClosed && order.status === "sent_to_partner")) {
        throw new BadRequestException("Đơn đặt đã kết thúc.")
      }
      const [updated] = await tx
        .update(partnerOrdersTable)
        .set({
          status: "cancelled",
          adminNotes: reason
            ? `Admin từ chối đơn: ${reason}`
            : order.adminNotes || "Admin đã từ chối duyệt đơn.",
        })
        .where(and(eq(partnerOrdersTable.id, orderId), eq(partnerOrdersTable.status, order.status)))
        .returning()
      if (!updated) throw new BadRequestException("Trạng thái đơn đã thay đổi.")

      if (linkedBooking && !alreadyClosed) {
        await tx
          .update(stayeaBookingsTable)
          .set({ status: "cancelled", updatedAt: new Date() })
          .where(eq(stayeaBookingsTable.id, linkedBooking.id))
        await restoreRedemption(tx, linkedBooking)
      }
      return updated
    })
  }

  /**
   * Partner view: see orders dispatched to them
   */
  async getPartnerOrders(partnerId: string, status?: string) {
    let conditions = [
      eq(partnerOrdersTable.partnerId, partnerId),
      // Partners see all orders related to their property or service
      inArray(partnerOrdersTable.status, [
        "pending_admin",
        "sent_to_partner",
        "partner_accepted",
        "partner_rejected",
        "in_progress",
        "completed",
        "cancelled",
      ]),
    ]

    if (status) {
      conditions.push(eq(partnerOrdersTable.status, status as any))
    }

    const rows = await this.db
      .select({
        order: partnerOrdersTable,
        bookingTitle: stayeaBookingsTable.title,
        bookingDestination: stayeaBookingsTable.destination,
        bookingGuestCount: stayeaBookingsTable.guestCount,
        bookingDetails: stayeaBookingsTable.details,
        serviceDbTitle: partnerServicesTable.title,
        serviceLocation: partnerServicesTable.location,
        serviceAttributes: partnerServicesTable.attributes,
        serviceImages: partnerServicesTable.images,
        partnerFacilityName: partnerProfilesTable.businessName,
        partnerFacilityAddress: partnerProfilesTable.address,
      })
      .from(partnerOrdersTable)
      .leftJoin(stayeaBookingsTable, eq(partnerOrdersTable.bookingId, stayeaBookingsTable.id))
      .leftJoin(partnerServicesTable, eq(partnerOrdersTable.serviceId, partnerServicesTable.id))
      .leftJoin(partnerProfilesTable, eq(partnerOrdersTable.partnerId, partnerProfilesTable.id))
      .where(and(...conditions))
      .orderBy(desc(partnerOrdersTable.createdAt))

    return rows.map((r) => {
      const details = (r.bookingDetails as any) || {}
      return {
        ...r.order,
        customerNote: r.order.customerNote || details?.contactInfo?.note || "",
        propertyName: r.bookingTitle || r.partnerFacilityName || r.serviceDbTitle || r.order.serviceTitle,
        facilityName: r.partnerFacilityName || "",
        propertyLocation: r.serviceLocation || r.bookingDestination || r.partnerFacilityAddress || "Phú Quốc",
        roomType: details?.roomType || r.serviceDbTitle || r.order.serviceTitle,
        nightCount: details?.nightCount || null,
        guestCount: r.bookingGuestCount || r.order.quantity || 1,
        roomAttributes: r.serviceAttributes || null,
        serviceImages: r.serviceImages || [],
      }
    })
  }

  /**
   * Step 3: Partner accepts or rejects order
   */
  async partnerRespondOrder(
    partnerId: string,
    orderId: string,
    dto: PartnerOrderRespondDto
  ) {
    if (!partnerId) {
      throw new ForbiddenException("Không xác định được quyền đối tác")
    }
    return this.db.transaction(async tx => {
    // 1. Find the order by primary key id or order_code scoped to partner
    const [order] = await tx
      .select()
      .from(partnerOrdersTable)
      .where(
        and(
          eq(partnerOrdersTable.partnerId, partnerId),
          or(
            eq(partnerOrdersTable.id, orderId),
            eq(partnerOrdersTable.orderCode, orderId)
          )
        )
      )
      .limit(1)

    if (!order) {
      throw new NotFoundException("Đơn hàng không tồn tại hoặc không thuộc quyền quản lý")
    }

    if (order.bookingId) {
      const [booking] = await tx.select().from(stayeaBookingsTable).where(eq(stayeaBookingsTable.id, order.bookingId)).limit(1).for("update")
      if (!booking || ["cancelled", "refunded", "completed"].includes(booking.status)) throw new BadRequestException("Đơn đã kết thúc.")
      const expiry = (booking.details?.metadata as { expiresAt?: string })?.expiresAt
      if (booking.status === "pending" && expiry && Date.parse(expiry) <= Date.now()) throw new BadRequestException("Đơn giữ chỗ đã hết hạn.")
      if (dto.action === "accept" && booking.paymentStatus !== "paid" && booking.paymentMethod !== "checkin") {
        throw new BadRequestException("Đơn đang chờ thanh toán.")
      }
    }
    // 2. Idempotency: if already accepted and action is accept, return smoothly
    if (dto.action === "accept" && (order.status === "partner_accepted" || order.status === "in_progress")) {
      return order
    }

    if (order.status !== "sent_to_partner" && order.status !== "pending_admin") {
      throw new BadRequestException(
        `Chỉ đơn hàng đang ở trạng thái 'sent_to_partner' mới có thể tiếp nhận hoặc từ chối`
      )
    }

    if (dto.action === "reject") {
      const rejectReason = dto.note || "Đối tác báo hết phòng/xe"
      const [updated] = await tx
        .update(partnerOrdersTable)
        .set({
          // Rebound back to Admin Queue so the order is never trapped or lost!
          status: "pending_admin",
          rejectionReason: rejectReason,
          partnerNotes: `Đối tác từ chối nhận khách: ${rejectReason}`,
          adminNotes: `⚠️ ĐỐI TÁC TỪ CHỐI (Lý do: "${rejectReason}"). Cần Admin đổi đối tác khác để điều phối lại!`,
          updatedAt: new Date(),
        })
        .where(and(eq(partnerOrdersTable.id, order.id), eq(partnerOrdersTable.status, order.status)))
        .returning()

      if (this.eventEmitter && updated) {
        this.eventEmitter.emit("stayea.partner.order.updated", {
          orderId: order.id,
          orderCode: order.orderCode,
          partnerId: order.partnerId,
          status: updated.status,
          bookingId: order.bookingId,
        })
      }

      return updated
    }

    const hasDriverInfo = Boolean(dto.driverName || dto.driverPhone || dto.vehiclePlate)
    const driverText = hasDriverInfo
      ? `Tài xế/Nhân viên: ${dto.driverName || "Đang cập nhật"}${dto.driverPhone ? ` (${dto.driverPhone})` : ""}${dto.vehiclePlate ? ` · Biển số: ${dto.vehiclePlate}` : ""}`
      : null
    const mergedPartnerNotes =
      [dto.note, driverText].filter(Boolean).join(" | ") ||
      order.partnerNotes ||
      "Đối tác đã tiếp nhận đơn và sẵn sàng phục vụ."

    const [updated] = await tx
      .update(partnerOrdersTable)
      .set({
        status: "partner_accepted",
        partnerNotes: mergedPartnerNotes,
        rejectionReason: null,
        updatedAt: new Date(),
      })
      .where(and(eq(partnerOrdersTable.id, order.id), eq(partnerOrdersTable.status, order.status)))
      .returning()

    if (!updated) throw new BadRequestException("Trạng thái đơn đã thay đổi.")
    // Increment partner completed/accepted order counter
    await tx
      .update(partnerProfilesTable)
      .set({
        totalOrders: sql`${partnerProfilesTable.totalOrders} + 1`,
      })
      .where(eq(partnerProfilesTable.id, order.partnerId))

    if (order.bookingId) {
      if (hasDriverInfo) {
        const [existingBooking] = await tx
          .select({ details: stayeaBookingsTable.details })
          .from(stayeaBookingsTable)
          .where(eq(stayeaBookingsTable.id, order.bookingId))
          .limit(1)
        const nextDetails = {
          ...((existingBooking?.details as Record<string, any>) || {}),
          driverInfo: {
            driverName: dto.driverName || null,
            driverPhone: dto.driverPhone || null,
            vehiclePlate: dto.vehiclePlate || null,
            assignedAt: new Date().toISOString(),
          },
        }
        await tx
          .update(stayeaBookingsTable)
          .set({ status: "confirmed", details: nextDetails as any, updatedAt: new Date() })
          .where(eq(stayeaBookingsTable.id, order.bookingId))

      } else {
        await tx
          .update(stayeaBookingsTable)
          .set({ status: "confirmed", updatedAt: new Date() })
          .where(eq(stayeaBookingsTable.id, order.bookingId))

      }
    }

    if (this.eventEmitter && updated) {
      this.eventEmitter.emit("stayea.partner.order.updated", {
        orderId: order.id,
        orderCode: order.orderCode,
        partnerId: order.partnerId,
        status: updated.status,
        bookingId: order.bookingId,
        driverInfo: hasDriverInfo
          ? {
              driverName: dto.driverName || null,
              driverPhone: dto.driverPhone || null,
              vehiclePlate: dto.vehiclePlate || null,
            }
          : null,
      })
    }

    return updated
    })
  }

  /**
   * Step 4: Admin or Partner marks order completed
   */
  async completeOrder(orderId: string) {
    return this.db.transaction(async tx => {
      const [current] = await tx.select().from(partnerOrdersTable).where(eq(partnerOrdersTable.id, orderId)).limit(1)
      if (!current) throw new NotFoundException("Đơn hàng không tồn tại")
      if (current.status === "completed") return current
      const [service] = await tx.select().from(partnerServicesTable).where(eq(partnerServicesTable.id, current.serviceId)).limit(1)
      if (service?.serviceType === "transport" && isDailyUnit(service.unit)) {
        throw new BadRequestException("Ghi nhận trả xe trong sổ bàn giao trước khi tất toán.")
      }
      if (current.bookingId) {
        const [booking] = await tx.update(stayeaBookingsTable).set({ status: "completed", updatedAt: new Date() })
          .where(and(eq(stayeaBookingsTable.id, current.bookingId), eq(stayeaBookingsTable.status, "confirmed"))).returning()
        if (!booking) throw new BadRequestException("Đơn đặt chưa xác nhận hoặc đã kết thúc.")
      }
      const [updated] = await tx.update(partnerOrdersTable).set({ status: "completed" })
        .where(and(eq(partnerOrdersTable.id, orderId), inArray(partnerOrdersTable.status, ["partner_accepted", "in_progress"]))).returning()
      if (!updated) throw new BadRequestException("Chỉ hoàn tất đơn đã được đối tác tiếp nhận.")
      return updated
    })
  }

  // ==========================================
  // 5. PARTNER DASHBOARD KPI SUMMARY
  // ==========================================

  async getPartnerSummary(partnerId: string) {
    const profile = await this.getProfileById(partnerId)
    const services = await this.getPartnerServices(partnerId)
    const orders = await this.getPartnerOrders(partnerId)

    const pendingOrders = orders.filter((o) => o.status === "sent_to_partner")
    const acceptedOrders = orders.filter(
      (o) => o.status === "partner_accepted" || o.status === "in_progress"
    )
    const completedOrders = orders.filter((o) => o.status === "completed")

    const totalRevenue = completedOrders.reduce(
      (acc, o) => acc + Number.parseFloat(o.partnerPayoutAmount || "0"),
      0
    )
    const pendingRevenue = acceptedOrders.reduce(
      (acc, o) => acc + Number.parseFloat(o.partnerPayoutAmount || "0"),
      0
    )

    return {
      partner: profile,
      metrics: {
        totalServices: services.length,
        activeServices: services.filter((s) => s.status === "active").length,
        totalOrders: orders.length,
        newPendingOrdersCount: pendingOrders.length,
        inProgressOrdersCount: acceptedOrders.length,
        completedOrdersCount: completedOrders.length,
        totalRevenue,
        pendingRevenue,
      },
      recentOrders: orders.slice(0, 5),
    }
  }

  // ==========================================
  // 6. ADMIN CATALOG MODERATION
  // ==========================================

  async adminGetAllServices(query?: {
    status?: string
    partnerId?: string
    type?: string
    search?: string
  }) {
    const conditions = [ne(partnerServicesTable.status, "archived")]
    if (query?.status) {
      conditions.push(eq(partnerServicesTable.status, query.status as any))
    }
    if (query?.partnerId) {
      conditions.push(eq(partnerServicesTable.partnerId, query.partnerId))
    }
    if (query?.type) {
      const t = query.type.toLowerCase()
      const mapped =
        t === "homestay" || t === "villa" || t === "stay"
          ? "stay"
          : t === "tour" || t === "experience"
            ? "experience"
            : t === "car" || t === "transport"
              ? "transport"
              : t
      conditions.push(eq(partnerServicesTable.serviceType, mapped as any))
    }
    if (query?.search) {
      const s = `%${query.search.trim()}%`
      conditions.push(
        sql`(${partnerServicesTable.title} ILIKE ${s} OR coalesce(${partnerServicesTable.description}, '') ILIKE ${s} OR ${partnerServicesTable.location} ILIKE ${s})`
      )
    }

    return this.db
      .select({
        id: partnerServicesTable.id,
        partnerId: partnerServicesTable.partnerId,
        serviceType: partnerServicesTable.serviceType,
        title: partnerServicesTable.title,
        description: partnerServicesTable.description,
        location: partnerServicesTable.location,
        price: partnerServicesTable.price,
        originalPrice: partnerServicesTable.originalPrice,
        unit: partnerServicesTable.unit,
        images: partnerServicesTable.images,
        attributes: partnerServicesTable.attributes,
        status: partnerServicesTable.status,
        createdAt: partnerServicesTable.createdAt,
        updatedAt: partnerServicesTable.updatedAt,
        partnerBusinessName: partnerProfilesTable.businessName,
        partnerContactName: partnerProfilesTable.contactName,
        partnerPhone: partnerProfilesTable.phone,
        partnerStatus: partnerProfilesTable.status,
      })
      .from(partnerServicesTable)
      .leftJoin(
        partnerProfilesTable,
        eq(partnerServicesTable.partnerId, partnerProfilesTable.id)
      )
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(partnerServicesTable.createdAt))
  }

  async adminUpdateServiceStatus(
    id: string,
    dto: AdminUpdateServiceStatusDto
  ) {
    const updated = await this.db.transaction(async tx => {
      await lockSupply(tx, id)
      const [service] = await tx.update(partnerServicesTable)
        .set({ status: dto.status, updatedAt: new Date() })
        .where(and(eq(partnerServicesTable.id, id), ne(partnerServicesTable.status, "archived")))
        .returning()
      if (!service) throw new NotFoundException("Dịch vụ không tồn tại hoặc đã được gỡ.")
      const partner = await this.getProfileById(service.partnerId, tx)
      if (dto.status === "active" && partner.status !== "approved") {
        throw new ConflictException("Cần duyệt hồ sơ đối tác trước khi mở bán.")
      }
      await this.writeCatalog(tx, service, partner.businessName)
      return service
    })

    if (updated) {
      this.eventEmitter?.emit("stayea.service.updated", {
        partnerId: updated.partnerId,
        serviceId: updated.id,
        status: updated.status,
        action: "admin_status_updated",
      })
    }

    return updated
  }
}

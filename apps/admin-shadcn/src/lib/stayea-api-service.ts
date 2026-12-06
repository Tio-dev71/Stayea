// Mock data types and services for Stayea
import {
  getToken,
  setToken,
  getRefreshToken,
  setRefreshToken,
  getUser,
  setUser,
  clearAllAuth,
} from "@/lib/token"

/**
 * STAYEA API SERVICE
 * ------------------
 * Centralized API service connecting Frontend components with NestJS Backend.
 * Seamlessly calls /api/stayea endpoints (proxied to http://localhost:3000 in dev)
 * with graceful fallback to cached catalog data when backend is temporarily offline.
 */

export interface AccommodationItem {
  id: string
  title: string
  slug: string
  location: string
  category: "villa" | "resort" | "apartment" | "hotel" | "beachfront"
  pricePerNight: string | number
  originalPrice?: string | number
  rating: string | number
  reviewCount: number
  imageUrl: string
  gallery?: string[]
  badge?: string
  bedrooms?: number
  bathrooms?: number
  maxGuests?: number
  amenities?: { icon: string; label: string }[]
  isFeatured?: boolean
  hostName?: string
  description?: string
  cancellationPolicy?: string
}

export interface ExperienceItem {
  id: string
  title: string
  slug: string
  location: string
  category: "tour" | "island" | "snorkeling" | "diving" | "cruise" | "food" | "spa"
  duration: string
  rating: string | number
  reviewCount: number
  price: string | number
  originalPrice?: string | number
  imageUrl: string
  gallery?: string[]
  badge?: string
  departureSchedule?: string
  groupSize?: string
  highlights?: string[]
  included?: string[]
  isFeatured?: boolean
  description?: string
}

export interface PackageItem {
  id: string
  title: string
  slug: string
  destination: string
  duration: string
  rating: string | number
  reviewCount: number
  price: string | number
  originalPrice?: string | number
  imageUrl: string
  badge?: string
  audience: "couple" | "family" | "luxury" | "wellness" | "all"
  includedServices?: string[]
  isFeatured?: boolean
  description?: string
}

export interface CreateBookingPayload {
  requestId?: string
  bookingType: "stay" | "flight" | "experience" | "package" | "combo" | "transport"
  title: string
  destination: string
  startDate: string
  endDate: string
  guestCount?: number
  totalAmount: number
  voucherCode?: string
  paymentMethod?: string
  details?: {
    expectedBaseAmount?: number
    stayId?: string
    roomType?: string
    ratePlan?: string
    ratePlanId?: string
    adultCount?: number
    childCount?: number
    childAges?: number[]
    childSurcharges?: number
    nightCount?: number
    flightId?: string
    flightNumber?: string
    seatClass?: string
    experienceId?: string
    packageId?: string
    serviceId?: string
    referralCode?: string
    airportTransferAddon?: "sedan_4" | "suv_7" | null
    transportQuote?: {
      pickupZone?: string
      dropoffZone?: string
      vehicleType?: string
      tripType?: "one_way" | "round_trip"
      pickupTime?: string
      flightNumber?: string
    }
    contactInfo?: { fullName: string; email: string; phone: string; note?: string }
    metadata?: Record<string, unknown>
  }
}

export interface FleetVehicle {
  verifiedAt?: string | null
  id: string
  plate: string
  status: "available" | "rented" | "maintenance"
  registrationReference: string
  insuranceUntil: string
  serviceId?: string
  serviceTitle?: string
}

export interface AdminFleetQueueItem extends FleetVehicle {
  partnerId: string
  partnerName: string
  partnerStatus: string
  serviceId: string
  serviceTitle: string
  verifiedBy?: string | null
}

export interface BookingResult {
  transfer?: { amount: number; qrCodeUrl: string; paymentInstructions: { bankName: string; accountNumber: string; accountName: string; transferContent: string } }
  success: boolean
  id?: string
  bookingCode: string
  title: string
  status: string
  totalAmount: number
  isLiveDb?: boolean
  message?: string
}

export interface DestinationSuggestion {
  id: string
  name: string
  region: string
  description: string
  category: "center" | "beach" | "island" | "cultural" | "nature"
  accommodationsCount: number
  experiencesCount: number
}

export const PHU_QUOC_DESTINATIONS: DestinationSuggestion[] = [
  {
    id: "duong-dong",
    name: "Dương Đông",
    region: "Trung tâm Phú Quốc",
    description: "Trung tâm sầm uất, Chợ đêm, Dinh Cậu & ẩm thực hải sản",
    category: "center",
    accommodationsCount: 128,
    experiencesCount: 45,
  },
  {
    id: "bai-truong",
    name: "Bãi Trường",
    region: "Dương Tơ, Phú Quốc",
    description: "Bãi biển dài 20km tuyệt đẹp, tổ hợp resort 5 sao & ngắm hoàng hôn",
    category: "beach",
    accommodationsCount: 94,
    experiencesCount: 28,
  },
  {
    id: "an-thoi",
    name: "An Thới & Hòn Thơm",
    region: "Nam đảo Phú Quốc",
    description: "Cảng du thuyền, cáp treo vượt biển 3 dây, lặn ngắm san hô",
    category: "island",
    accommodationsCount: 65,
    experiencesCount: 52,
  },
  {
    id: "bai-khem",
    name: "Bãi Khem & Mũi Ông Đội",
    region: "Nam đảo Phú Quốc",
    description: "Bãi cát trắng mịn như kem, resort siêu sang JW Marriott & Premier Village",
    category: "beach",
    accommodationsCount: 42,
    experiencesCount: 18,
  },
  {
    id: "ganh-dau",
    name: "Gành Dầu & Bãi Dài",
    region: "Bắc đảo Phú Quốc",
    description: "Quần thể giải trí VinWonders, Grand World - thành phố không ngủ, Safari",
    category: "nature",
    accommodationsCount: 58,
    experiencesCount: 36,
  },
  {
    id: "ong-lang",
    name: "Ông Lang & Cửa Cạn",
    region: "Tây Bắc đảo Phú Quốc",
    description: "Bờ biển thanh bình, chèo SUP trên sông & hoàng hôn biển vắng",
    category: "beach",
    accommodationsCount: 38,
    experiencesCount: 15,
  },
  {
    id: "ham-ninh",
    name: "Làng chài Hàm Ninh",
    region: "Đông đảo Phú Quốc",
    description: "Làng chài cổ xưa nhất đảo, đón bình minh & thưởng thức ghẹ Hàm Ninh",
    category: "cultural",
    accommodationsCount: 22,
    experiencesCount: 12,
  },
  {
    id: "rach-vem",
    name: "Rạch Vẹm",
    region: "Bắc đảo Phú Quốc",
    description: "Vương quốc sao biển tự nhiên, nhà bè hải sản trên làn nước trong vắt",
    category: "nature",
    accommodationsCount: 14,
    experiencesCount: 20,
  },
]

export interface PmsRoomType {
  id: string
  partnerId: string
  serviceId?: string | null
  name: string
  code: string
  basePrice: string | number
  hourlyPrice?: string | number
  maxOccupancy: number
  maxAdults: number
  maxChildren: number
  amenities: string[]
  description?: string | null
  createdAt?: string
}

export interface PmsRoom {
  id: string
  partnerId: string
  roomTypeId: string
  roomNumber: string
  floor: string
  status: "vacant_clean" | "vacant_dirty" | "occupied" | "reserved" | "maintenance"
  housekeepingStatus: "clean" | "dirty" | "cleaning" | "inspecting"
  housekeepingAssignedTo?: string | null
  housekeepingUpdatedAt?: string | null
  note?: string | null
  roomTypeName?: string
  roomTypeCode?: string
  basePrice?: string | number
  maxOccupancy?: number
}

export interface PmsReservation {
  id: string
  partnerId: string
  bookingId?: string | null
  roomId?: string | null
  roomTypeId: string
  reservationCode: string
  channel: "direct_walkin" | "direct_phone" | "stayea_marketplace" | "ota_other"
  status: "pending" | "confirmed" | "checked_in" | "checked_out" | "cancelled" | "no_show"
  guestName: string
  guestPhone: string
  guestEmail?: string | null
  guestIdNumber?: string | null
  guestCount: number
  adultsCount: number
  childrenCount: number
  expectedCheckIn: string
  expectedCheckOut: string
  actualCheckIn?: string | null
  actualCheckOut?: string | null
  roomRate: string | number
  depositAmount: string | number
  depositPaymentMethod?: string | null
  specialRequests?: string | null
  internalNotes?: string | null
  checkedInBy?: string | null
  checkedOutBy?: string | null
  roomNumber?: string
  roomTypeName?: string
  folioId?: string
  folioTotal?: string | number
  folioPaid?: string | number
  folioRemaining?: string | number
  createdAt: string
}

export interface PmsFolioItem {
  id: string
  folioId: string
  serviceItemId?: string | null
  description: string
  quantity: string | number
  unitPrice: string | number
  amount: string | number
  itemType: "room_charge" | "minibar" | "laundry" | "fnb" | "spa" | "surcharge" | "discount" | "custom"
  isCancelled: boolean
  cancellationReason?: string | null
  cancelledAt?: string | null
  cancelledBy?: string | null
  note?: string | null
  recordedBy: string
  recordedAt: string
}

export interface PmsFolioPayment {
  id: string
  folioId: string
  amount: string | number
  paymentMethod: "cash" | "bank_transfer" | "credit_card" | "stayea_prepaid"
  isDeposit: boolean
  referenceCode?: string | null
  note?: string | null
  recordedBy: string
  recordedAt: string
}

export interface PmsFolio {
  id: string
  reservationId: string
  partnerId: string
  folioNumber: string
  roomCharges: string | number
  serviceCharges: string | number
  surcharges: string | number
  discountAmount: string | number
  totalAmount: string | number
  paidAmount: string | number
  remainingBalance: string | number
  status: "open" | "closed" | "cancelled"
  closedAt?: string | null
  closedBy?: string | null
  createdAt: string
  updatedAt: string
}

export interface PmsFolioDetails {
  folio: PmsFolio
  items: PmsFolioItem[]
  payments: PmsFolioPayment[]
  reservation: PmsReservation
}

export interface PmsServiceItem {
  id: string
  partnerId: string
  category: "minibar_drink" | "minibar_food" | "laundry" | "fnb" | "spa" | "transport" | "surcharge" | "other"
  name: string
  code: string
  unit: string
  sellingPrice: string | number
  costPrice?: string | number | null
  trackInventory: boolean
  currentStock: number
  minStockAlert: number
  isActive: boolean
}

export interface PmsInventoryTransaction {
  id: string
  partnerId: string
  itemId: string
  transactionType: "in" | "out_sale" | "out_loss" | "adjustment"
  quantity: number
  unitCost?: string | number | null
  previousStock: number
  newStock: number
  referenceFolioId?: string | null
  reason: string
  performedBy: string
  createdAt: string
  itemName?: string
  itemCode?: string
  itemUnit?: string
}

export interface PmsOperationalReports {
  roomsSummary: {
    totalRooms: number
    occupiedRooms: number
    vacantClean: number
    vacantDirty: number
    reserved: number
    maintenance: number
    occupancyRate: number
  }
  todayOperations: {
    inHouse: number
    arrivalsToday: number
    departuresToday: number
  }
  financialSummary: {
    totalRoomRevenue: number
    totalServiceRevenue: number
    totalSurcharges: number
    totalDiscounts: number
    totalRevenue: number
    totalCollected: number
    totalReceivables: number
  }
  lowStockItems: PmsServiceItem[]
}

class StayeaApiService {
  private baseUrl = "/api/stayea"

  /**
   * Search accommodations with query parameters
   */
  async getAccommodations(params?: {
    category?: string
    search?: string
    minPrice?: number
    maxPrice?: number
    limit?: number
    offset?: number
  }): Promise<{ items: AccommodationItem[]; count: number }> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.category) searchParams.set("category", params.category)
      if (params?.search) searchParams.set("search", params.search)
      if (params?.minPrice) searchParams.set("minPrice", String(params.minPrice))
      if (params?.maxPrice) searchParams.set("maxPrice", String(params.maxPrice))
      if (params?.limit) searchParams.set("limit", String(params.limit))
      if (params?.offset) searchParams.set("offset", String(params.offset))

      const url = `${this.baseUrl}/accommodations${searchParams.toString() ? `?${searchParams.toString()}` : ""}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const data = json.data || json
      if (Array.isArray(data)) {
        return { items: data, count: data.length }
      }
      return {
        items: Array.isArray(data?.items) ? data.items : [],
        count: data?.count || (Array.isArray(data?.items) ? data.items.length : 0),
      }
    } catch {
      return { items: [], count: 0 }
    }
  }

  /**
   * Search experiences with query parameters
   */
  async getExperiences(params?: {
    category?: string
    search?: string
    duration?: string
    limit?: number
    offset?: number
  }): Promise<{ items: ExperienceItem[]; count: number }> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.category) searchParams.set("category", params.category)
      if (params?.search) searchParams.set("search", params.search)
      if (params?.duration) searchParams.set("duration", params.duration)
      if (params?.limit) searchParams.set("limit", String(params.limit))

      const url = `${this.baseUrl}/experiences${searchParams.toString() ? `?${searchParams.toString()}` : ""}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const data = json.data || json
      if (Array.isArray(data)) {
        return { items: data, count: data.length }
      }
      return {
        items: Array.isArray(data?.items) ? data.items : [],
        count: data?.count || (Array.isArray(data?.items) ? data.items.length : 0),
      }
    } catch {
      return { items: [], count: 0 }
    }
  }

  /**
   * Search packages with query parameters
   */
  async getPackages(params?: {
    audience?: string
    search?: string
    duration?: string
    limit?: number
  }): Promise<{ items: PackageItem[]; count: number }> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.audience) searchParams.set("audience", params.audience)
      if (params?.search) searchParams.set("search", params.search)
      if (params?.duration) searchParams.set("duration", params.duration)
      if (params?.limit) searchParams.set("limit", String(params.limit))

      const url = `${this.baseUrl}/packages${searchParams.toString() ? `?${searchParams.toString()}` : ""}`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      const data = json.data || json
      if (Array.isArray(data)) {
        return { items: data, count: data.length }
      }
      return {
        items: Array.isArray(data?.items) ? data.items : [],
        count: data?.count || (Array.isArray(data?.items) ? data.items.length : 0),
      }
    } catch {
      return { items: [], count: 0 }
    }
  }

  async getCatalogItem(type: "stay" | "experience" | "package" | "transport", id: string): Promise<any | null> {
    try {
      if (type === "transport") {
        const services = await this.getCatalogServices({ type: "transport" })
        const service = services.find((entry: any) => entry.id === id)
        if (!service) return null
        const images = Array.isArray(service.images) ? service.images : []
        return { ...service, price: Number(service.price || 0), imageUrl: images[0] || "", gallery: images, rating: Number(service.rating || 0), reviewsCount: Number(service.reviewCount || 0) }
      }
      const collection = type === "stay" ? "accommodations" : type === "experience" ? "experiences" : "packages"
      const res = await fetch(`${this.baseUrl}/${collection}/${encodeURIComponent(id)}`)
      if (!res.ok) return null
      const json = await res.json()
      const item = json.data || json
      return { ...item, price: Number(item.price ?? item.pricePerNight ?? 0), rating: Number(item.rating || 0), reviewsCount: Number(item.reviewCount || 0) }
    } catch {
      return null
    }
  }

  /**
   * Search & autocomplete destination in Phu Quoc
   */
  searchDestinations(query: string): DestinationSuggestion[] {
    if (!query || !query.trim()) {
      return PHU_QUOC_DESTINATIONS
    }
    const q = query.toLowerCase().trim()
    return PHU_QUOC_DESTINATIONS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    )
  }

  private refreshPromise: Promise<boolean> | null = null

  async refreshAuthToken(): Promise<boolean> {
    const refreshToken = getRefreshToken()
    if (!refreshToken) return false

    try {
      const res = await fetch(`/api/auth/refresh-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      })

      if (!res.ok) return false

      const data = (await res.json()) as { accessToken?: string; refreshToken?: string; data?: { accessToken?: string; refreshToken?: string } }
      const accessToken = data.accessToken || data.data?.accessToken
      const newRefreshToken = data.refreshToken || data.data?.refreshToken

      if (accessToken) setToken(accessToken)
      if (newRefreshToken) setRefreshToken(newRefreshToken)
      return true
    } catch {
      return false
    }
  }

  async fetchWithAuth(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const token = getToken()
    const headers = new Headers(init?.headers || {})
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`)
    }
    if (!headers.has("Cache-Control")) {
      headers.set("Cache-Control", "no-cache, no-store")
    }
    if (init?.body && typeof init.body === "string" && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json")
    }

    let url = input
    const isGet = !init?.method || init.method.toUpperCase() === "GET"
    if (typeof input === "string" && isGet) {
      if (!input.includes("_t=")) {
        const sep = input.includes("?") ? "&" : "?"
        url = `${input}${sep}_t=${Date.now()}`
      }
    }

    let res = await fetch(url, { ...init, headers, cache: "no-store" })

    if (res.status === 401) {
      if (!this.refreshPromise) {
        this.refreshPromise = this.refreshAuthToken().finally(() => {
          this.refreshPromise = null
        })
      }
      const refreshed = await this.refreshPromise
      if (refreshed) {
        const newToken = getToken()
        if (newToken) {
          headers.set("Authorization", `Bearer ${newToken}`)
        }
        res = await fetch(url, { ...init, headers, cache: "no-store" })
      }
    }

    return res
  }

  /**
   * Helper to get Authorization headers from token
   */
  getAuthHeader(): Record<string, string> {
    const token = getToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  }

  /**
   * Create a booking through live NestJS API with database persistence and resilient fallback
   */
  async createBooking(payload: CreateBookingPayload): Promise<BookingResult> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/bookings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        const data = await res.json()
        const booking = data.data || data
        return {
          success: true,
          transfer: booking.transfer,
          id: booking.id,
          bookingCode: booking.bookingCode,
          title: booking.title || payload.title,
          status: booking.status || "confirmed",
          totalAmount: Number(booking.finalAmount ?? payload.totalAmount),
          isLiveDb: true,
          message: "Đơn đặt dịch vụ đã được ghi nhận trực tiếp vào hệ thống!",
        }
      }

      const errJson = await res.json().catch(() => ({}))
      const errMsg = errJson?.message || errJson?.detail || `Đặt dịch vụ không thành công (HTTP ${res.status})`
      return {
        success: false,
        bookingCode: "",
        title: payload.title,
        status: "failed",
        totalAmount: payload.totalAmount,
        isLiveDb: false,
        message: Array.isArray(errMsg) ? errMsg.join(", ") : String(errMsg),
      }
    } catch (err: any) {
      return {
        success: false,
        bookingCode: "",
        title: payload.title,
        status: "failed",
        totalAmount: payload.totalAmount,
        isLiveDb: false,
        message: err?.message || "Không thể kết nối đến máy chủ đặt chỗ",
      }
    }
  }

  /**
   * Real Authentication: Login with email & password via NestJS Auth
   */
  async login(email: string, pass: string): Promise<{ success: boolean; user?: any; token?: string; error?: string }> {
    try {
      clearAllAuth()
      const cleanEmail = email.trim().toLowerCase()
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password: pass }),
      })
      if (res.ok) {
        const data = await res.json()
        const token = data.accessToken || data.token
        const refreshToken = data.refreshToken
        const user = data.user
        if (token) {
          setToken(token)
          if (refreshToken) setRefreshToken(refreshToken)
          if (user) {
            setUser({
              id: user.id,
              email: user.email,
              name: user.name || user.displayName || user.email?.split("@")[0] || "Thành viên",
              displayName: user.displayName || null,
              role: user.role || "USER",
            })
          }
        }
        return { success: true, user: data.user, token }
      }
      const err = await res.json().catch(() => ({}))
      return { success: false, error: err.message || err.detail || "Tài khoản hoặc mật khẩu không chính xác" }
    } catch {
      return { success: false, error: "Không thể kết nối đến máy chủ xác thực" }
    }
  }

  /**
   * Real Authentication: Social Login (Google, GitHub, Facebook)
   */
  async socialLogin(
    provider: "google" | "github",
    email: string,
    name?: string,
    avatarUrl?: string
  ): Promise<{ success: boolean; user?: any; token?: string; error?: string }> {
    try {
      clearAllAuth()
      const res = await fetch("/api/auth/oauth/social-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, email, name, avatarUrl }),
      })
      if (res.ok) {
        const data = await res.json()
        const token = data.accessToken || data.token
        const refreshToken = data.refreshToken
        const user = data.user
        if (token) {
          setToken(token)
          if (refreshToken) setRefreshToken(refreshToken)
          if (user) {
            setUser({
              id: user.id,
              email: user.email,
              name: user.name || user.displayName || name || "Thành viên",
              displayName: user.displayName || null,
              role: user.role || "USER",
            })
          }
        }
        return { success: true, user: data.user, token }
      }
      const err = await res.json().catch(() => ({}))
      return { success: false, error: err.message || err.detail || "Đăng nhập mạng xã hội không thành công" }
    } catch {
      return { success: false, error: "Không thể kết nối đến máy chủ xác thực" }
    }
  }

  /**
   * Update current user profile in backend database
   */
  async updateProfile(dto: { displayName?: string; bio?: string; avatarUrl?: string }): Promise<any | null> {
    try {
      const res = await this.fetchWithAuth("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      })
      if (res.ok) {
        const data = await res.json()
        const updated = data.data || data
        if (updated) {
          const current = getUser()
          if (current) {
            setUser({
              ...current,
              displayName: updated.displayName || current.displayName,
              name: updated.displayName || updated.name || current.name,
              avatarUrl: updated.avatarUrl || current.avatarUrl,
            })
          }
        }
        return updated
      }
      return null
    } catch {
      return null
    }
  }

  /**
   * Real Authentication: Register a new customer
   */
  async register(email: string, pass: string, name: string): Promise<{ success: boolean; user?: any; token?: string; error?: string }> {
    try {
      clearAllAuth()
      const cleanEmail = email.trim().toLowerCase()
      const cleanName = name.trim() || cleanEmail.split("@")[0]
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, password: pass, name: cleanName }),
      })
      if (res.ok) {
        const data = await res.json()
        const token = data.accessToken || data.token
        const refreshToken = data.refreshToken
        const user = data.user || {
          id: data.id || data.userId,
          email: cleanEmail,
          name: cleanName,
          role: "USER",
        }
        if (token) {
          setToken(token)
          if (refreshToken) setRefreshToken(refreshToken)
          if (user) {
            setUser({
              id: user.id,
              email: user.email,
              name: user.name || user.displayName || cleanName,
              displayName: user.displayName || null,
              role: user.role || "USER",
            })
          }
        }
        return { success: true, user, token }
      }
      const err = await res.json().catch(() => ({}))
      return { success: false, error: err.message || err.detail || "Đăng ký không thành công" }
    } catch {
      return { success: false, error: "Không thể kết nối đến máy chủ" }
    }
  }

  /**
   * Get current authenticated user profile
   */
  async getProfile(): Promise<any | null> {
    try {
      const token = getToken()
      if (!token) return null
      const res = await this.fetchWithAuth("/api/profile")
      if (res.ok) {
        const data = await res.json()
        const profile = data.data || data
        if (profile && profile.id) {
          const current = getUser()
          setUser({
            id: profile.id,
            email: profile.email || current?.email || "",
            name: profile.displayName || profile.name || current?.name || "Thành viên",
            displayName: profile.displayName || null,
            avatarUrl: profile.avatarUrl || null,
            role: profile.role || current?.role || "USER",
          })
        }
        return profile
      }
      // Fallback to /api/auth/session
      const sessionRes = await this.fetchWithAuth("/api/auth/session")
      if (sessionRes.ok) {
        const sessionData = await sessionRes.json()
        const u = sessionData.user || {}
        return {
          id: u.id,
          name: u.name || u.displayName || u.email?.split("@")[0] || "Quý khách",
          displayName: u.displayName || u.name || null,
          email: u.email,
          role: u.role || "USER",
        }
      }
      return null
    } catch {
      return null
    }
  }

  /**
   * Get current user session info
   */
  async getSession(): Promise<any | null> {
    try {
      if (!getToken()) return null
      const res = await this.fetchWithAuth("/api/auth/session")
      if (res.ok) {
        return await res.json()
      }
      return null
    } catch {
      return null
    }
  }

  /**
   * Get user bookings from live NestJS API
   */
  async getUserBookings(category?: string): Promise<any[]> {
    try {
      const query = category && category !== "all" ? `?category=${encodeURIComponent(category)}` : ""
      const res = await this.fetchWithAuth(`${this.baseUrl}/bookings${query}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // safe fallback
    }
    return []
  }

  async cancelBooking(id: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/bookings/${encodeURIComponent(id)}/cancel`, {
        method: "PATCH",
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        return { success: true }
      }
      return { success: false, error: json.message || "Không thể hủy đơn đặt dịch vụ" }
    } catch {
      return { success: false, error: "Lỗi kết nối máy chủ khi hủy đơn" }
    }
  }

  async initiatePayment(payload: {
    bookingId: string
    gatewayProvider?: "vietqr" | "payos" | "vnpay" | "momo" | "credit_card"
    returnUrl?: string
    cancelUrl?: string
  }): Promise<any> {
    const res = await this.fetchWithAuth(`${this.baseUrl}/payments/initiate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json.message || "Không thể khởi tạo phiên thanh toán")
    }
    return json.data || json
  }

  /**
   * Get user favorites / wishlist from live NestJS API
   */
  async getUserFavorites(itemType?: string): Promise<any[]> {
    try {
      const query = itemType ? `?itemType=${encodeURIComponent(itemType)}` : ""
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/favorites${query}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // fallback
    }
    return []
  }

  /**
   * Add or toggle favorite
   */
  async addFavorite(item: {
    itemId: string
    itemType: string
    title: string
    imageUrl?: string
    price?: number
    location?: string
    rating?: number
  }): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/favorites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      })
      if (res.ok) return await res.json()
    } catch {
      // fallback
    }
    return null
  }

  /**
   * Remove favorite
   */
  async removeFavorite(idOrItemId: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/favorites/${encodeURIComponent(idOrItemId)}`, {
        method: "DELETE",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Get user trip plans
   */
  async getUserPlans(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/plans`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // fallback
    }
    return []
  }

  /**
   * Create customized trip plan
   */
  async createPlan(plan: {
    title: string
    destination: string
    startDate: string
    endDate: string
    days?: any[]
    budget?: number
    companions?: string
    note?: string
  }): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/plans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(plan),
      })
      if (res.ok) return await res.json()
    } catch {
      // fallback
    }
    return null
  }

  /**
   * Delete trip plan
   */
  async deletePlan(id: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/plans/${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Get user reviews
   */
  async getUserReviews(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/reviews`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // fallback
    }
    return []
  }

  /**
   * Submit new review
   */
  async createReview(review: {
    itemId: string
    itemType: string
    bookingId?: string
    serviceName: string
    rating: number
    title?: string
    content: string
    images?: string[]
  }): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(review),
      })
      if (res.ok) return await res.json()
    } catch {
      // fallback
    }
    return null
  }

  /**
   * Get user personal vouchers
   */
  async getUserVouchers(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/vouchers`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // fallback
    }
    return []
  }

  /**
   * Claim voucher
   */
  async claimVoucher(code: string): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/user/vouchers/claim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      })
      if (res.ok) return await res.json()
    } catch {
      // fallback
    }
    return null
  }

  /**
   * Logout customer & revoke credentials completely
   */
  async logout(): Promise<void> {
    const refreshToken = getRefreshToken()
    const headers = this.getAuthHeader()
    clearAllAuth()
    try {
      if (refreshToken) {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ refreshToken }),
        })
      }
    } catch {
      // ignore
    }
  }

  /**
   * Upload file to /api/upload/file
   */
  async uploadFile(file: File): Promise<{ success: boolean; url?: string; error?: string }> {
    try {
      const formData = new FormData()
      formData.append("file", file)
      const res = await this.fetchWithAuth("/api/upload/file", {
        method: "POST",
        body: formData,
      })
      if (res.ok) {
        const data = await res.json()
        return { success: true, url: data.url || data.path }
      }
      return { success: false, error: "Tải file thất bại" }
    } catch {
      return { success: false, error: "Không thể kết nối đến máy chủ tải file" }
    }
  }

  /**
   * Admin: Get all platform bookings
   */
  async getAllBookingsForAdmin(params?: { search?: string; status?: string }): Promise<any[]> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.search) searchParams.set("search", params.search)
      if (params?.status) searchParams.set("status", params.status)
      searchParams.set("_t", Date.now().toString())
      const res = await this.fetchWithAuth(`/api/stayea/bookings/admin/all?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Admin: Update booking status
   */
  async updateBookingStatus(id: string, status: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/bookings/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Admin: Create Accommodation Listing
   */
  async createAccommodation(dto: any): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/accommodations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      })
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Admin: Delete Accommodation
   */
  async deleteAccommodation(id: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/accommodations/${id}`, {
        method: "DELETE",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Admin: Get users list
   */
  async getUsers(params?: { search?: string; page?: number; pageSize?: number }): Promise<{ items: any[]; total: number }> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.search) searchParams.set("search", params.search)
      if (params?.page) searchParams.set("page", String(params.page))
      if (params?.pageSize) searchParams.set("pageSize", String(params.pageSize || 50))
      searchParams.set("_t", Date.now().toString())
      const res = await this.fetchWithAuth(`/api/users?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return {
          items: Array.isArray(data) ? data : data.items || data.data || [],
          total: data.total || (Array.isArray(data) ? data.length : 0),
        }
      }
    } catch {
      // ignore
    }
    return { items: [], total: 0 }
  }

  /**
   * Admin: Create new customer/user
   */
  async createUser(dto: { name: string; email: string; password?: string; role?: string }): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: dto.name,
          email: dto.email,
          password: dto.password,
          role: dto.role || "USER",
        }),
      })
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Admin: Delete user
   */
  async deleteUser(id: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/users/${id}`, {
        method: "DELETE",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Admin: Get partner orders approval queue
   */
  async getAdminOrdersQueue(params?: { status?: string; search?: string }): Promise<any[]> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.status) searchParams.set("status", params.status)
      if (params?.search) searchParams.set("search", params.search)
      const res = await this.fetchWithAuth(`/api/stayea/admin/partners/orders/queue?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Admin: Approve order and dispatch to partner
   */
  async adminApproveOrder(orderId: string, adminNotes?: string, reassignPartnerId?: string): Promise<any> {
    const res = await this.fetchWithAuth(`/api/stayea/admin/partners/orders/${orderId}/approve`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ adminNotes, reassignPartnerId }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json.message || json.detail || `Không thể phê duyệt đơn hàng (HTTP ${res.status})`)
    }
    return json.data || json
  }

  /**
   * Admin: Reject or cancel an order
   */
  async adminRejectOrder(orderId: string, reason?: string): Promise<boolean> {
    const res = await this.fetchWithAuth(`/api/stayea/admin/partners/orders/${orderId}/reject`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    })
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      throw new Error(json.message || json.detail || `Không thể từ chối đơn hàng (HTTP ${res.status})`)
    }
    return true
  }

  /**
   * Admin: Complete an order
   */
  async adminCompleteOrder(orderId: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/admin/partners/orders/${orderId}/complete`, {
        method: "PATCH",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Admin / Partner: Get all partners
   */
  async getAdminPartners(params?: { search?: string; status?: string; type?: string }): Promise<any[]> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.search) searchParams.set("search", params.search)
      if (params?.status) searchParams.set("status", params.status)
      if (params?.type) searchParams.set("type", params.type)
      const res = await this.fetchWithAuth(`/api/stayea/admin/partners?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }

    return []
  }

  /**
   * Upload image file to server (/api/upload/file)
   */
  async uploadImage(file: File): Promise<string | null> {
    try {
      const formData = new FormData()
      formData.append("file", file)
      const res = await this.fetchWithAuth(`/api/upload/file`, {
        method: "POST",
        body: formData,
      })
      if (!res.ok) return null
      const json = await res.json()
      const data = json.data || json
      return data.fileUrl || data.url || null
    } catch {
      return null
    }
  }

  /**
   * Register as partner / create partner profile
   */
  async registerPartner(dto: any): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/partner/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      })
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }

    return null
  }

  /**
   * Admin: Create a new partner profile
   */
  async adminCreatePartner(dto: any): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/admin/partners`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dto),
      })
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Admin: Update partner status or commission
   */
  async adminUpdatePartnerStatus(id: string, status: string, commissionRate?: number): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/admin/partners/${id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, commissionRate }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Partner Hub: Get orders
   */
  async getPartnerOrders(params?: { partnerId?: string; status?: string }): Promise<any[]> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.status) searchParams.set("status", params.status)
      if (params?.partnerId) searchParams.set("partnerId", params.partnerId)
      const res = await this.fetchWithAuth(`/api/stayea/partner/orders?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Partner Hub: Respond to order (with optional driver/concierge dispatch assignment)
   */
  async getAdminFleetQueue(): Promise<AdminFleetQueueItem[]> {
    const res = await this.fetchWithAuth(`/api/stayea/admin/partners/fleet/queue`, { cache: "no-store" })
    if (!res.ok) throw new Error((await this.extractErrorMessage(res)) || "Không tải được danh sách đội xe.")
    const json = await res.json()
    return json.data ?? json
  }

  async adminFleet(partnerId: string, vehicle?: FleetVehicle): Promise<FleetVehicle[]> {
    const url = `/api/stayea/admin/partners/${encodeURIComponent(partnerId)}/fleet`
    if (vehicle) {
      const saved = await this.fetchWithAuth(`${url}/${encodeURIComponent(vehicle.id)}/verify`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationReference: vehicle.registrationReference,
          insuranceUntil: vehicle.insuranceUntil,
        }),
      })
      if (!saved.ok) {
        throw new Error(
          (await this.extractErrorMessage(saved)) || "Không thể xác minh hồ sơ xe. Vui lòng tải lại."
        )
      }
    }
    const res = await this.fetchWithAuth(url, { cache: "no-store" })
    if (!res.ok) throw new Error((await this.extractErrorMessage(res)) || "Không tải được đội xe.")
    const json = await res.json()
    return json.data ?? json
  }

  async fleetRequest<T>(path: string, method = "GET", payload?: object, partnerId?: string): Promise<T> {
    const query = partnerId ? "?partnerId=" + encodeURIComponent(partnerId) : ""
    const res = await this.fetchWithAuth(`/api/stayea/partner/fleet/${path}${query}`, {
      method, headers: { "Content-Type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined,
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.detail || json.message || "Không thể cập nhật đội xe.")
    return json.data ?? json
  }

  async partnerRespondOrder(
    orderId: string,
    action: "accept" | "reject",
    reason?: string,
    partnerId?: string,
    driverInfo?: { driverName?: string; driverPhone?: string; vehiclePlate?: string }
  ): Promise<boolean> {
    try {
      const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/partner/orders/${orderId}/respond${q}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          note: reason,
          ...(driverInfo?.driverName ? { driverName: driverInfo.driverName } : {}),
          ...(driverInfo?.driverPhone ? { driverPhone: driverInfo.driverPhone } : {}),
          ...(driverInfo?.vehiclePlate ? { vehiclePlate: driverInfo.vehiclePlate } : {}),
        }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  async createPartnerService(payload: Record<string, unknown>): Promise<any | null> {
    try {
      const cleanPayload: Record<string, unknown> = {
        serviceType: payload.serviceType,
        title: payload.title,
        location: payload.location,
        price: Number(payload.price),
      }
      if (payload.partnerId) cleanPayload.partnerId = payload.partnerId
      if (payload.description) cleanPayload.description = String(payload.description)
      if (payload.originalPrice !== undefined && payload.originalPrice !== null && !isNaN(Number(payload.originalPrice))) {
        cleanPayload.originalPrice = Number(payload.originalPrice)
      }
      if (payload.unit) cleanPayload.unit = String(payload.unit)
      if (Array.isArray(payload.images)) cleanPayload.images = payload.images
      if (payload.status) cleanPayload.status = String(payload.status)
      if (payload.attributes && typeof payload.attributes === "object") {
        cleanPayload.attributes = payload.attributes
      }

      const res = await this.fetchWithAuth(`/api/stayea/partner/services`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanPayload),
      })
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        console.error("createPartnerService failed:", res.status, errJson)
        return null
      }
      const json = await res.json()
      return json.data || json
    } catch (err) {
      console.error("createPartnerService error:", err)
      return null
    }
  }

  async updatePartnerProfile(payload: Record<string, unknown>): Promise<any | null> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/partner/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  private async extractErrorMessage(res: Response): Promise<string | undefined> {
    try {
      const json = await res.json()
      const msg = json?.detail || json?.message || json?.error?.message
      if (Array.isArray(msg)) return msg.join(", ")
      if (typeof msg === "string" && msg.trim()) return msg.trim()
    } catch {
      // ignore non-JSON responses
    }
    return undefined
  }

  async updatePartnerService(
    id: string,
    payload: Record<string, unknown>,
    partnerId?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const query = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/partner/services/${encodeURIComponent(id)}${query}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) return { ok: true }
      return { ok: false, error: await this.extractErrorMessage(res) }
    } catch {
      return { ok: false }
    }
  }

  async deletePartnerService(
    id: string,
    partnerId?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const query = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/partner/services/${encodeURIComponent(id)}${query}`, {
        method: "DELETE",
      })
      if (res.ok) return { ok: true }
      return { ok: false, error: await this.extractErrorMessage(res) }
    } catch {
      return { ok: false }
    }
  }

  async getPartnerInventory(serviceId: string, startDate?: string, endDate?: string): Promise<any[]> {
    try {
      const params = new URLSearchParams({ serviceId })
      if (startDate) params.append("startDate", startDate)
      if (endDate) params.append("endDate", endDate)
      const res = await this.fetchWithAuth(`/api/stayea/partner/catalog/inventory?${params.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async bulkUpdatePartnerInventory(
    payload: {
      serviceId: string
      dates: { date: string; isAvailable?: boolean; priceOverride?: number; totalSlots?: number; note?: string }[]
    },
    partnerId?: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const query = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/partner/inventory/bulk${query}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) return { ok: true }
      return { ok: false, error: await this.extractErrorMessage(res) }
    } catch {
      return { ok: false }
    }
  }

  /**
   * Partner Hub: Get partner profile for currently logged-in user
   */
  async getPartnerProfile(): Promise<any | null> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/partner/profile`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data !== undefined ? json.data : json
        return data && typeof data === "object" && data.id ? data : null
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Partner Hub: Get all partner facilities/branches for currently logged-in user
   */
  async getMyPartnerProfiles(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/partner/my-profiles`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data !== undefined ? json.data : json
        if (Array.isArray(data)) {
          return data.filter((p) => p && p.id)
        }
        if (data && typeof data === "object" && data.id) {
          return [data]
        }
        return []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Catalog: Get services across partners
   */
  async getCatalogServices(params?: { type?: string; search?: string; location?: string }): Promise<any[]> {
    try {
      const searchParams = new URLSearchParams()
      if (params?.type) searchParams.set("type", params.type)
      if (params?.search) searchParams.set("search", params.search)
      if (params?.location) searchParams.set("location", params.location)
      const res = await fetch(`/api/stayea/partner/catalog/services?${searchParams.toString()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Validate a promotional coupon code
   */
  async validatePromo(code: string, subtotal?: number, category?: string) {
    try {
      const res = await fetch(`${this.baseUrl}/deals/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotal, category }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      return await res.json()
    } catch {
      return { isValid: false, message: "Không thể kiểm tra mã ưu đãi lúc này." }
    }
  }

  async getAdminPromotions(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/deals/admin`)
      if (!res.ok) return []
      const json = await res.json()
      const data = json.data || json
      return Array.isArray(data) ? data : data.items || []
    } catch {
      return []
    }
  }

  async createAdminPromotion(payload: Record<string, unknown>): Promise<any | null> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/deals/admin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  async updateAdminPromotion(id: string, payload: Record<string, unknown>): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/deals/admin/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Get active promotional deals & vouchers from backend
   */
  async getPromotions(category?: string): Promise<any[]> {
    try {
      const q = category ? `?category=${encodeURIComponent(category)}` : ""
      const res = await this.fetchWithAuth(`${this.baseUrl}/deals${q}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Club Loyalty: Get current user loyalty profile
   */
  async getClubProfile(): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/club/profile`)
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Club Loyalty: Get perks
   */
  async getClubPerks(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/club/perks`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Club Loyalty: Claim perk
   */
  async claimClubPerk(
    payload: string | { offerId: string; title: string; discount: string }
  ): Promise<any> {
    try {
      const body =
        typeof payload === "string"
          ? { offerId: payload, title: "Ưu đãi Stayea Club", discount: "-10%" }
          : payload
      const res = await this.fetchWithAuth(`/api/stayea/club/claim-perk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Club Loyalty: Points history
   */
  async getClubHistory(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/club/history`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Payments: Get saved payment methods
   */
  async getPaymentMethods(): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/payments/methods`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Payments: Add payment method
   */
  async addPaymentMethod(payload: any): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/payments/methods`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (res.ok) {
        return await res.json()
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Payments: Delete payment method
   */
  async deletePaymentMethod(id: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/payments/methods/${id}`, {
        method: "DELETE",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Payments: Set default payment method
   */
  async setDefaultPaymentMethod(id: string): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/payments/methods/${id}/default`, {
        method: "PATCH",
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Payouts: Partner requests payout withdrawal
   */
  async requestPartnerPayout(payload: {
    amount: number
    bankName?: string
    bankAccount?: string
    bankAccountHolder?: string
  }, partnerId?: string): Promise<{ success: boolean; message: string; payoutRequest?: any; availableBalance?: number }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/payments/payouts/request${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || "Không thể gửi yêu cầu quyết toán")
    }
    return json.data || json
  }

  /**
   * Payouts: Get partner settlement overview
   */
  async getPartnerPayoutOverview(partnerId?: string): Promise<{
    partner: any
    availableBalance: number
    totalEarned: number
    inProgressEarned?: number
    totalWithdrawn: number
    payoutRequests: any[]
  }> {
    try {
      const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/payments/payouts/overview${q}`)
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return {
      partner: null,
      availableBalance: 0,
      totalEarned: 0,
      totalWithdrawn: 0,
      payoutRequests: [],
    }
  }

  /**
   * Payouts: Admin lists all partner payout requests
   */
  async getAdminPayouts(status?: string): Promise<any[]> {
    try {
      const query = status ? `?status=${encodeURIComponent(status)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/payments/admin/payouts${query}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Payouts: Admin updates payout status
   */
  async updateAdminPayoutStatus(
    id: string,
    payload: { status: string; adminNotes?: string; transactionRef?: string }
  ): Promise<any> {
    const res = await this.fetchWithAuth(`/api/stayea/payments/admin/payouts/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || "Không thể cập nhật trạng thái quyết toán")
    }
    return json.data || json
  }

  /**
   * Analytics: Real-time revenue aggregation & trends
   */
  async getReconciliationReceipts(): Promise<Array<{ id: string; reference: string; amount: string; expected: string; bookingCode: string; receivedAt: string }>> {
    const response = await this.fetchWithAuth(`${this.baseUrl}/payments/admin/reconciliation`, { cache: "no-store" })
    if (!response.ok) throw new Error("Không thể tải danh sách chuyển khoản cần đối soát.")
    const body = await response.json()
    return body.data ?? body
  }

  async resolveReconciliationReceipt(
    id: string,
    payload: { resolution: "refunded" | "applied" | "dismissed"; note?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const response = await this.fetchWithAuth(
        `${this.baseUrl}/payments/admin/reconciliation/${encodeURIComponent(id)}/resolve`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      )
      if (response.ok) return { ok: true }
      return { ok: false, error: await this.extractErrorMessage(response) }
    } catch {
      return { ok: false }
    }
  }

  async getAdminRevenueAnalytics(days: number = 7): Promise<any> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/bookings/admin/analytics/revenue?days=${days}&_t=${Date.now()}`)
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  /**
   * Catalog Moderation: Admin list all partner services
   */
  async getAdminServices(params?: {
    status?: string
    partnerId?: string
    type?: string
    search?: string
  }): Promise<any[]> {
    try {
      const sp = new URLSearchParams()
      if (params?.status) sp.set("status", params.status)
      if (params?.partnerId) sp.set("partnerId", params.partnerId)
      if (params?.type) sp.set("type", params.type)
      if (params?.search) sp.set("search", params.search)
      sp.set("_t", Date.now().toString())
      const qs = sp.toString() ? `?${sp.toString()}` : ""

      const res = await this.fetchWithAuth(`/api/stayea/admin/partners/catalog/services${qs}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : data.items || []
      }
    } catch {
      // ignore
    }
    return []
  }

  /**
   * Catalog Moderation: Admin approve / suspend service listing
   */
  async updateAdminServiceStatus(
    id: string,
    status: "active" | "inactive" | "pending_approval",
    reason?: string
  ): Promise<any> {
    const res = await this.fetchWithAuth(`/api/stayea/admin/partners/catalog/services/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, reason }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || "Không thể cập nhật trạng thái dịch vụ")
    }
    return json.data || json
  }

  /**
   * Partner Governance: Admin approve / reject / suspend partner profile
   */
  async updateAdminPartnerStatus(
    id: string,
    payload: { status: string; commissionRate?: number; rentalCommissionPerDay?: number | null; adminNotes?: string }
  ): Promise<any> {
    const res = await this.fetchWithAuth(`/api/stayea/admin/partners/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.message || "Không thể cập nhật trạng thái đối tác")
    }
    return json.data || json
  }

  // ==========================================
  // Chat & Messaging API
  // ==========================================

  async getChatConversations(type?: string, search?: string): Promise<any[]> {
    try {
      const sp = new URLSearchParams()
      if (type && type !== "all") sp.set("type", type)
      if (search?.trim()) sp.set("search", search.trim())
      sp.set("_t", Date.now().toString())
      const qs = sp.toString() ? `?${sp.toString()}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/chat/conversations${qs}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return Array.isArray(data) ? data : []
      }
    } catch {
      // ignore
    }
    return []
  }

  async getChatMessages(
    conversationId: string,
    markReadBy?: "admin" | "participant",
    sessionId?: string
  ): Promise<{ conversation: any; messages: any[] }> {
    try {
      const params = new URLSearchParams()
      if (markReadBy) params.set("markReadBy", markReadBy)
      if (sessionId) params.set("sessionId", sessionId)
      params.set("_t", String(Date.now()))
      const headers: Record<string, string> = {}
      if (sessionId) headers["x-chat-session"] = sessionId
      const res = await this.fetchWithAuth(
        `/api/stayea/chat/conversations/${encodeURIComponent(conversationId)}/messages?${params.toString()}`,
        { headers }
      )
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return {
          conversation: data.conversation || null,
          messages: Array.isArray(data.messages) ? data.messages : [],
        }
      }
    } catch {
      // ignore
    }
    return { conversation: null, messages: [] }
  }

  async sendChatMessage(conversationId: string, payload: {
    content: string
    senderType?: "customer" | "partner" | "admin" | "ai"
    senderName?: string
    senderAvatar?: string
    senderId?: string
    sessionId?: string
    metadata?: any
  }): Promise<any> {
    const { sessionId, ...bodyPayload } = payload
    const headers: Record<string, string> = { "Content-Type": "application/json" }
    if (sessionId) headers["x-chat-session"] = sessionId
    const qs = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""
    const res = await this.fetchWithAuth(
      `/api/stayea/chat/conversations/${encodeURIComponent(conversationId)}/messages${qs}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify(bodyPayload),
      }
    )
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể gửi tin nhắn")
    return json.data || json
  }

  async startCustomerChat(payload: {
    sessionId?: string
    customerName?: string
    customerPhone?: string
    customerEmail?: string
    initialMessage?: string
    metadata?: any
  }): Promise<{ conversation: any; messages: any[] }> {
    const res = await this.fetchWithAuth(`/api/stayea/chat/customer/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể khởi tạo cuộc hội thoại")
    const data = json.data || json
    return {
      conversation: data.conversation || null,
      messages: Array.isArray(data.messages) ? data.messages : [],
    }
  }

  async getPartnerChat(partnerId: string): Promise<{ conversation: any; messages: any[] }> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/chat/partner/${partnerId}?_t=${Date.now()}`)
      if (res.ok) {
        const json = await res.json()
        const data = json.data || json
        return {
          conversation: data.conversation || null,
          messages: Array.isArray(data.messages) ? data.messages : [],
        }
      }
    } catch {
      // ignore
    }
    return { conversation: null, messages: [] }
  }

  async sendPartnerChatMessage(partnerId: string, payload: {
    content: string
    senderType?: "partner" | "admin"
    senderName?: string
  }): Promise<any> {
    const res = await this.fetchWithAuth(`/api/stayea/chat/partner/${partnerId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể gửi tin nhắn đối tác")
    return json.data || json
  }

  /**
   * AI Prompt & System Config Management
   */
  async getAiConfig(): Promise<any> {
    try {
      const res = await this.fetchWithAuth("/api/stayea/ai/config")
      if (res.ok) {
        const json = await res.json()
        return json.data || json
      }
    } catch {
      // ignore
    }
    return null
  }

  async updateAiConfig(payload: Record<string, unknown>): Promise<any> {
    const res = await this.fetchWithAuth("/api/stayea/ai/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể cập nhật cấu hình AI Prompt")
    return json.data || json
  }

  async resetAiConfig(): Promise<any> {
    const res = await this.fetchWithAuth("/api/stayea/ai/config/reset", {
      method: "POST",
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể khôi phục prompt mặc định")
    return json.data || json
  }

  async testAiPrompt(payload: {
    message: string
    systemPrompt?: string
    model?: string
    temperature?: number
    autoInjectCatalog?: boolean
  }): Promise<{ reply: string; modelUsed: string; temperatureUsed: number; promptLength: number }> {
    const res = await this.fetchWithAuth("/api/stayea/ai/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Lỗi khi chạy thử nghiệm prompt AI")
    return json.data || json
  }

  // ==========================================
  // BLOG & ARTICLES MANAGEMENT
  // ==========================================

  async getBlogArticles(params?: { category?: string; search?: string; partnerId?: string }): Promise<any[]> {
    try {
      const q = new URLSearchParams()
      if (params?.category) q.set("category", params.category)
      if (params?.search) q.set("search", params.search)
      if (params?.partnerId) q.set("partnerId", params.partnerId)
      const res = await fetch(`${this.baseUrl}/blogs?${q.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async getBlogDetail(idOrSlug: string): Promise<any | null> {
    try {
      const res = await fetch(`${this.baseUrl}/blogs/${encodeURIComponent(idOrSlug)}`)
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  async getAdminBlogArticles(params?: { search?: string; status?: string; category?: string }): Promise<any[]> {
    try {
      const q = new URLSearchParams()
      if (params?.search) q.set("search", params.search)
      if (params?.status) q.set("status", params.status)
      if (params?.category) q.set("category", params.category)
      const res = await this.fetchWithAuth(`/api/stayea/blogs/admin/all?${q.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createAdminBlogArticle(payload: Record<string, unknown>): Promise<any | null> {
    const res = await this.fetchWithAuth("/api/stayea/blogs/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tạo bài viết blog")
    return json.data || json
  }

  async updateAdminBlogArticle(id: string, payload: Record<string, unknown>): Promise<any | null> {
    const res = await this.fetchWithAuth(`/api/stayea/blogs/admin/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể cập nhật bài viết blog")
    return json.data || json
  }

  async deleteAdminBlogArticle(id: string): Promise<boolean> {
    const res = await this.fetchWithAuth(`/api/stayea/blogs/admin/${id}`, {
      method: "DELETE",
    })
    return res.ok
  }

  async getPartnerBlogArticles(partnerId?: string): Promise<any[]> {
    try {
      const q = new URLSearchParams()
      if (partnerId) q.set("partnerId", partnerId)
      const res = await this.fetchWithAuth(`/api/stayea/blogs/partner/my?${q.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createPartnerBlogArticle(payload: Record<string, unknown>, partnerId?: string): Promise<any | null> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/blogs/partner${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể đăng bài viết blog")
    return json.data || json
  }

  async updatePartnerBlogArticle(id: string, payload: Record<string, unknown>, partnerId?: string): Promise<any | null> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/blogs/partner/${id}${q}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể cập nhật bài viết blog")
    return json.data || json
  }

  async deletePartnerBlogArticle(id: string, partnerId?: string): Promise<boolean> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/blogs/partner/${id}${q}`, {
      method: "DELETE",
    })
    return res.ok
  }

  // -------------------------------------------------------------
  // Notification Center APIs
  // -------------------------------------------------------------

  /**
   * Broadcast or send notification (Admin)
   */
  async broadcastNotification(payload: {
    recipientType: "all" | "all_partners" | "all_users" | "partner" | "user"
    recipientId?: string
    senderName?: string
    title: string
    message: string
    type?: "system" | "order" | "payout" | "promotion" | "announcement"
    priority?: "normal" | "high" | "urgent"
    actionUrl?: string
    metadata?: Record<string, unknown>
  }): Promise<any> {
    const res = await this.fetchWithAuth("/api/stayea/notifications/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể phát thông báo")
    return json.data || json
  }

  /**
   * Get notifications for a reader (Partner, User, or Admin)
   */
  async getMyNotifications(
    readerId: string,
    role: "user" | "partner" | "admin" = "user",
    limit = 30
  ): Promise<{ items: any[]; unreadCount: number; total: number }> {
    try {
      const q = new URLSearchParams({
        readerId,
        role,
        limit: String(limit),
      })
      const res = await this.fetchWithAuth(`/api/stayea/notifications/my?${q.toString()}`)
      if (!res.ok) return { items: [], unreadCount: 0, total: 0 }
      const json = await res.json()
      return json.data || json || { items: [], unreadCount: 0, total: 0 }
    } catch {
      return { items: [], unreadCount: 0, total: 0 }
    }
  }

  /**
   * Mark a single notification as read
   */
  async markNotificationRead(
    id: string,
    readerId: string,
    readerRole: "user" | "partner" | "admin" = "user"
  ): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/notifications/${id}/read`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerId, readerRole }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllNotificationsRead(
    readerId: string,
    readerRole: "user" | "partner" | "admin" = "user"
  ): Promise<boolean> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/notifications/read-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readerId, readerRole }),
      })
      return res.ok
    } catch {
      return false
    }
  }

  /**
   * Admin view: Get sent notifications broadcast history
   */
  async getAdminNotificationHistory(limit = 50): Promise<any[]> {
    try {
      const res = await this.fetchWithAuth(`/api/stayea/notifications/admin/history?limit=${limit}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  /**
   * Admin delete notification
   */
  async deleteNotification(id: string): Promise<boolean> {
    const res = await this.fetchWithAuth(`/api/stayea/notifications/admin/${id}`, {
      method: "DELETE",
    })
    return res.ok
  }

  // -------------------------------------------------------------
  // PMS (Property Management System) & Hotel Operations APIs
  // -------------------------------------------------------------

  async getPmsRoomTypes(partnerId?: string): Promise<PmsRoomType[]> {
    try {
      const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/pms/room-types${q}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createPmsRoomType(dto: Partial<PmsRoomType>, partnerId?: string): Promise<PmsRoomType> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/room-types${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tạo hạng phòng")
    return json.data || json
  }

  async getPmsRooms(
    partnerId?: string,
    query?: { floor?: string; status?: string; housekeepingStatus?: string }
  ): Promise<PmsRoom[]> {
    try {
      const sp = new URLSearchParams()
      if (partnerId) sp.set("partnerId", partnerId)
      if (query?.floor) sp.set("floor", query.floor)
      if (query?.status) sp.set("status", query.status)
      if (query?.housekeepingStatus) sp.set("housekeepingStatus", query.housekeepingStatus)
      const q = sp.toString() ? `?${sp.toString()}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/pms/rooms${q}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createPmsRoom(dto: Partial<PmsRoom>, partnerId?: string): Promise<PmsRoom> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/rooms${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tạo phòng")
    return json.data || json
  }

  async updatePmsRoomStatus(
    roomId: string,
    dto: { status?: string; housekeepingStatus?: string; housekeepingAssignedTo?: string; note?: string },
    partnerId?: string
  ): Promise<PmsRoom> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/rooms/${roomId}/status${q}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể cập nhật trạng thái phòng")
    return json.data || json
  }

  async getPmsReservations(
    partnerId?: string,
    query?: { status?: string; date?: string; roomId?: string }
  ): Promise<PmsReservation[]> {
    try {
      const sp = new URLSearchParams()
      if (partnerId) sp.set("partnerId", partnerId)
      if (query?.status) sp.set("status", query.status)
      if (query?.date) sp.set("date", query.date)
      if (query?.roomId) sp.set("roomId", query.roomId)
      const q = sp.toString() ? `?${sp.toString()}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/pms/reservations${q}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createPmsReservation(dto: any, partnerId?: string): Promise<PmsReservation> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tạo lượt đặt phòng")
    return json.data || json
  }

  async checkInPmsReservation(id: string, dto: any, partnerId?: string): Promise<PmsReservation> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations/${id}/check-in${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Nhận phòng thất bại")
    return json.data || json
  }

  async checkOutPmsReservation(
    id: string,
    dto: any,
    partnerId?: string
  ): Promise<{ reservation: PmsReservation; folio: PmsFolio }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations/${id}/check-out${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Trả phòng thất bại")
    return json.data || json
  }

  async transferPmsRoom(
    id: string,
    dto: { targetRoomId: string; reason: string },
    partnerId?: string
  ): Promise<PmsReservation> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations/${id}/transfer-room${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Đổi phòng thất bại")
    return json.data || json
  }

  async getPmsFolio(reservationId: string, partnerId?: string): Promise<PmsFolioDetails> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations/${reservationId}/folio${q}`)
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tải hóa đơn phòng")
    return json.data || json
  }

  async getPmsOrderFolio(orderId: string, partnerId?: string): Promise<PmsFolioDetails> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/orders/${orderId}/folio${q}`)
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tải hóa đơn phòng của đơn hàng")
    return json.data || json
  }

  async postPmsOrderFolioItem(
    orderId: string,
    dto: any,
    partnerId?: string
  ): Promise<{ item: PmsFolioItem; folio: PmsFolio }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/orders/${orderId}/folio/items${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể ghi nhận dịch vụ vào đơn hàng")
    return json.data || json
  }

  async postPmsFolioItem(
    reservationId: string,
    dto: any,
    partnerId?: string
  ): Promise<{ item: PmsFolioItem; folio: PmsFolio }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/reservations/${reservationId}/folio/items${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể ghi nhận dịch vụ vào phòng")
    return json.data || json
  }

  async cancelPmsFolioItem(
    folioItemId: string,
    reason: string,
    partnerId?: string
  ): Promise<{ cancelledItem: PmsFolioItem; folio: PmsFolio }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/folio-items/${folioItemId}/cancel${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể hủy dòng phí")
    return json.data || json
  }

  async recordPmsFolioPayment(
    folioId: string,
    dto: any,
    partnerId?: string
  ): Promise<{ payment: PmsFolioPayment; folio: PmsFolio }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/folios/${folioId}/payments${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể ghi nhận thanh toán")
    return json.data || json
  }

  async getPmsServiceItems(partnerId?: string, category?: string): Promise<PmsServiceItem[]> {
    try {
      const sp = new URLSearchParams()
      if (partnerId) sp.set("partnerId", partnerId)
      if (category) sp.set("category", category)
      const q = sp.toString() ? `?${sp.toString()}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/pms/service-items${q}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async createPmsServiceItem(dto: any, partnerId?: string): Promise<PmsServiceItem> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/service-items${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể tạo mặt hàng dịch vụ")
    return json.data || json
  }

  async adjustPmsStock(
    dto: any,
    partnerId?: string
  ): Promise<{ item: PmsServiceItem; transaction: PmsInventoryTransaction }> {
    const q = partnerId ? `?partnerId=${encodeURIComponent(partnerId)}` : ""
    const res = await this.fetchWithAuth(`/api/stayea/pms/inventory/adjust${q}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.message || "Không thể điều chỉnh tồn kho")
    return json.data || json
  }

  async getPmsInventoryTransactions(partnerId?: string, itemId?: string, limit = 40): Promise<any[]> {
    try {
      const sp = new URLSearchParams()
      if (partnerId) sp.set("partnerId", partnerId)
      if (itemId) sp.set("itemId", itemId)
      sp.set("limit", String(limit))
      const res = await this.fetchWithAuth(`/api/stayea/pms/inventory/transactions?${sp.toString()}`)
      if (!res.ok) return []
      const json = await res.json()
      return json.data || json || []
    } catch {
      return []
    }
  }

  async getPmsOperationalReports(
    partnerId?: string,
    fromDate?: string,
    toDate?: string
  ): Promise<PmsOperationalReports | null> {
    try {
      const sp = new URLSearchParams()
      if (partnerId) sp.set("partnerId", partnerId)
      if (fromDate) sp.set("fromDate", fromDate)
      if (toDate) sp.set("toDate", toDate)
      const q = sp.toString() ? `?${sp.toString()}` : ""
      const res = await this.fetchWithAuth(`/api/stayea/pms/reports/operational${q}`)
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json || null
    } catch {
      return null
    }
  }

  async getTransportRoutes(): Promise<{
    zones: Array<{ id: string; label: string; shortLabel: string }>
    vehicles: Array<{ id: string; label: string; examples: string; capacity: string; minFare: number }>
    popularRoutes: Array<{
      pickupZone?: { id: string; label: string; shortLabel: string }
      dropoffZone?: { id: string; label: string; shortLabel: string }
      distanceKm: number
      durationMin: number
      fares: Record<string, number>
    }>
    addonPrices: { sedan_4: number; suv_7: number }
  } | null> {
    try {
      const res = await fetch(`${this.baseUrl}/bookings/transport/routes`)
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  async quoteTransport(payload: {
    pickupZone: string
    dropoffZone: string
    vehicleType: string
    tripType?: "one_way" | "round_trip"
    pickupTime?: string
  }): Promise<{
    pickupZone: { id: string; label: string; shortLabel: string }
    dropoffZone: { id: string; label: string; shortLabel: string }
    vehicleType: string
    vehicleLabel: string
    vehicleExamples: string
    capacity: string
    tripType: "one_way" | "round_trip"
    distanceKm: number
    estimatedDurationMin: number
    oneWayFare: number
    nightSurcharge: number
    isNightTrip: boolean
    roundTripDiscount: number
    finalAmount: number
    tollIncluded: boolean
    freeWaitingMinutes: number
  } | null> {
    try {
      const res = await fetch(`${this.baseUrl}/bookings/transport/quote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  async lookupPublicBooking(code: string, contact: string): Promise<any | null> {
    const q = new URLSearchParams({
      code: code.trim().toUpperCase(),
      contact: contact.trim(),
    })
    const res = await fetch(`${this.baseUrl}/bookings/lookup?${q.toString()}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(json.message || "Không tìm thấy đơn đặt chỗ phù hợp.")
    }
    return json.data || json
  }

  async getClubReferralOverview(): Promise<{
    referralCode: string
    shareUrl: string
    commissionRatePercent: number
    referredDiscountPercent: number
    referredDiscountMaxVnd: number
    totalReferrals: number
    confirmedReferrals: number
    earnedCommissionPoints: number
    earnedCommissionVnd: number
    pendingCommissionPoints: number
    pendingCommissionVnd: number
    recentReferrals: Array<{
      id: string
      bookingCode: string
      title: string
      bookingType: string
      finalAmount: number
      status: string
      paymentStatus: string
      commissionPoints: number
      commissionVnd: number
      createdAt: string
    }>
  } | null> {
    try {
      const res = await this.fetchWithAuth(`${this.baseUrl}/club/referral/overview`)
      if (!res.ok) return null
      const json = await res.json()
      return json.data || json
    } catch {
      return null
    }
  }

  async validateReferralCode(code: string): Promise<{
    isValid: boolean
    referralCode?: string
    discountPercent?: number
    maxDiscountVnd?: number
    message?: string
  }> {
    try {
      const res = await fetch(
        `${this.baseUrl}/club/referral/validate?code=${encodeURIComponent(code.trim().toUpperCase())}`
      )
      if (!res.ok) return { isValid: false, message: "Không thể kiểm tra mã giới thiệu" }
      const json = await res.json()
      return json.data || json
    } catch {
      return { isValid: false, message: "Lỗi kết nối máy chủ" }
    }
  }
}

export const stayeaApi = new StayeaApiService()

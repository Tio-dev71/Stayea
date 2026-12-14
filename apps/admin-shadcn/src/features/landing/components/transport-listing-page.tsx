"use client"

import { BookingTransferPanel } from "./booking-transfer-panel"
import type { BookingResult } from "@/lib/stayea-api-service"
import { ELECTRIC_MOTORBIKE } from "@/lib/rental-vehicles"
import { bookingSearch } from "../booking-search"
import { useBookingSubmission } from "@/features/landing/use-booking-submission"
import * as React from "react"
import { ServicePhoto } from "@/components/service-photos"
import { LayoutGrid, List, ChevronDown, X, Car, Clock, CheckCircle2, MapPin, Ticket } from "lucide-react"
import { TransportHero } from "./transport-hero"
import type { InstantTransportQuoteSelection } from "./transport-hero"
import { TransportServiceTabs } from "./transport-service-tabs"
import { TransportFilterSidebar } from "./transport-filter-sidebar"
import type { TransportFilterState } from "./transport-filter-sidebar"
import { TransportCard } from "./transport-card"
import { TransportAdvisoryBanners } from "./transport-advisory-banners"
import { BookingLookupModal } from "./booking-lookup-modal"
import { stayeaApi } from "@/lib/stayea-api-service"
import type { TransportItem } from "@/features/landing/data/stayea-mock-data"

const INITIAL_FILTERS: TransportFilterState = {
  pricePreset: null,
  maxPrice: 5_000_000,
  selectedServiceTypes: [],
  selectedLocations: [],
  selectedAmenities: [],
  selectedSuitability: [],
  sortOption: "popular",
}

interface TransportListingPageProps {
  readonly onNavigate?: (item: string, subCategory?: string, itemData?: any) => void
  readonly initialTab?: string
}

export function TransportListingPage({ onNavigate, initialTab }: TransportListingPageProps = {}) {
  const submitBooking = useBookingSubmission()
  const handleViewDetail = React.useCallback((item: TransportItem) => {
    onNavigate?.("service-detail", undefined, { type: "transport", item })
  }, [onNavigate])
  const [activeTab, setActiveTab] = React.useState<string>(initialTab || "all")
  const [electricOnly, setElectricOnly] = React.useState(false)
  const [transportItems, setTransportItems] = React.useState<readonly TransportItem[]>([])

  React.useEffect(() => {
    let isMounted = true
    stayeaApi.getCatalogServices({ type: "transport" }).then((services) => {
      if (!isMounted) return
      setTransportItems(services.map((service: any) => {
        const title = String(service.title || "")
        const attrs = service.attributes || {}
        const vehicleTypeRaw = String(attrs.vehicleType || "")
        const combined = `${title} ${vehicleTypeRaw}`
        const isMotorbike =
          /xe máy|tay ga|xe số|motorbike|scooter|moto|wave|vision|air\s*blade|lead|vario|sirius|exciter|winner|pcx|nvx|\bsh\b|2 bánh/i.test(
            combined
          )
        // A rental delivered to the airport is still a motorbike rental.
        const airportTransfer = vehicleTypeRaw !== ELECTRIC_MOTORBIKE && /airport|sân bay|đưa đón/i.test(combined)
        const typeId: TransportItem["serviceTypeId"] = airportTransfer
          ? "airport-transfer"
          : isMotorbike
            ? "motorbike-rental"
            : attrs.hasDriver
              ? "private-driver"
              : "car-rental"
        const price = Number(service.price || 0)
        const images = Array.isArray(service.images) ? service.images : []
        const features = Array.isArray(attrs.amenities) ? attrs.amenities : []
        const cleanUnit = String(service.unit || "ngày").replace(/^\/\s*/, "")
        return {
          id: service.id,
          title,
          serviceType:
            isMotorbike && !/xe máy|tay ga|xe số/i.test(vehicleTypeRaw)
              ? "Thuê xe máy"
              : vehicleTypeRaw ||
                (typeId === "airport-transfer"
                  ? "Đưa đón sân bay"
                  : typeId === "motorbike-rental"
                    ? "Thuê xe máy"
                    : "Dịch vụ di chuyển"),
          serviceTypeId: typeId,
          location: service.location || "",
          description: service.description || "",
          rating: Number(service.rating || 0),
          reviewsCount: Number(service.reviewCount || 0),
          price,
          priceDisplay: `${price.toLocaleString("vi-VN")} đ`,
          priceUnit: `/ ${cleanUnit}`,
          features: features.map((feature: any) => ({ icon: "check", label: typeof feature === "string" ? feature : feature.label || feature.name || "" })),
          imageUrl: images[0] || "",
          gallery: images,
        }
      }))
    }).catch(() => {
      if (isMounted) setTransportItems([])
    })
    return () => { isMounted = false }
  }, [])

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const category = params.get("category") || initialTab || "all"
    setActiveTab(category)
    setElectricOnly(category === "motorbike-rental" && params.get("vehicle") === "electric")
  }, [initialTab])
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid")
  const [sortBy, setSortBy] = React.useState<string>("popular")
  const [itemsPerPage, setItemsPerPage] = React.useState<number>(12)
  const [selectedTransport, setSelectedTransport] = React.useState<TransportItem | null>(null)
  const [selectedQuoteBooking, setSelectedQuoteBooking] = React.useState<InstantTransportQuoteSelection | null>(null)
  const [popularRoutes, setPopularRoutes] = React.useState<any[]>([])
  const [lookupModalOpen, setLookupModalOpen] = React.useState(false)

  // Quick booking modal state (both route-quote & catalog vehicle)
  const [guestName, setGuestName] = React.useState("")
  const [guestPhone, setGuestPhone] = React.useState("")
  const [guestEmail, setGuestEmail] = React.useState("")
  const [guestFlightNumber, setGuestFlightNumber] = React.useState("")
  const [guestPaymentMethod, setGuestPaymentMethod] = React.useState<"vietqr" | "checkin">("vietqr")
  const [isSubmittingTransport, setIsSubmittingTransport] = React.useState(false)
  const [transportBookingResult, setTransportBookingResult] = React.useState<BookingResult | null>(null)
  const [transportBookingError, setTransportBookingError] = React.useState<string | null>(null)

  React.useEffect(() => {
    stayeaApi.getTransportRoutes().then((res) => {
      if (res?.popularRoutes) setPopularRoutes(res.popularRoutes)
    }).catch(() => {})
    stayeaApi.getProfile().then((u) => {
      if (u) {
        if (u.displayName || u.name) setGuestName(u.displayName || u.name)
        if (u.phone) setGuestPhone(u.phone)
        if (u.email) setGuestEmail(u.email)
      }
    }).catch(() => {})
  }, [])

  const openQuickRouteBook = (quote: InstantTransportQuoteSelection) => {
    setSelectedTransport(null)
    setTransportBookingResult(null)
    setTransportBookingError(null)
    setSelectedQuoteBooking(quote)
  }

  const handleSelectPopularRoute = async (
    route: any,
    vehicleType: "sedan_4" | "suv_7" | "limousine_16"
  ) => {
    const pickupZone = route.pickupZone?.id || "pqc_airport"
    const dropoffZone = route.dropoffZone?.id || "duong_dong"
    const pickupDate = bookingSearch(window.location.search).start
    const liveQuote = await stayeaApi.quoteTransport({
      pickupZone,
      dropoffZone,
      vehicleType,
      tripType: "one_way",
      pickupTime: "14:00",
    })
    openQuickRouteBook({
      pickupZone,
      pickupLabel: route.pickupZone?.label || route.pickupZone?.shortLabel || pickupZone,
      dropoffZone,
      dropoffLabel: route.dropoffZone?.label || route.dropoffZone?.shortLabel || dropoffZone,
      vehicleType,
      vehicleLabel:
        vehicleType === "sedan_4"
          ? "Xe 4 chỗ Sedan"
          : vehicleType === "suv_7"
            ? "Xe 7 chỗ SUV/MPV"
            : "Xe 16 chỗ Transit/Solati",
      tripType: "one_way",
      pickupDate,
      pickupTime: "14:00",
      distanceKm: liveQuote?.distanceKm ?? route.distanceKm,
      estimatedDurationMin: liveQuote?.estimatedDurationMin ?? route.durationMin,
      finalAmount: liveQuote?.finalAmount ?? route.fares[vehicleType],
      nightSurcharge: liveQuote?.nightSurcharge ?? 0,
      roundTripDiscount: liveQuote?.roundTripDiscount ?? 0,
    })
  }

  const handleConfirmTransportBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedQuoteBooking && !selectedTransport) return
    setIsSubmittingTransport(true)
    setTransportBookingError(null)
    try {
      const bookingTitle = selectedQuoteBooking
        ? `${selectedQuoteBooking.pickupLabel} → ${selectedQuoteBooking.dropoffLabel} (${selectedQuoteBooking.vehicleLabel})`
        : selectedTransport!.title
      const bookingDestination = selectedQuoteBooking
        ? selectedQuoteBooking.dropoffLabel
        : selectedTransport!.location || "Phú Quốc"
      const pickupDate =
        selectedQuoteBooking?.pickupDate || bookingSearch(window.location.search).start
      const totalAmount = selectedQuoteBooking
        ? selectedQuoteBooking.finalAmount
        : selectedTransport!.price

      const res = await submitBooking({
        bookingType: "transport",
        title: bookingTitle,
        destination: bookingDestination,
        startDate: pickupDate,
        endDate: pickupDate,
        guestCount: selectedQuoteBooking?.vehicleType === "limousine_16" ? 10 : selectedQuoteBooking?.vehicleType === "suv_7" ? 5 : 2,
        totalAmount,
        paymentMethod: guestPaymentMethod,
        details: {
          serviceId: selectedTransport?.id,
          flightNumber: guestFlightNumber.trim() || undefined,
          transportQuote: selectedQuoteBooking
            ? {
                pickupZone: selectedQuoteBooking.pickupZone,
                dropoffZone: selectedQuoteBooking.dropoffZone,
                vehicleType: selectedQuoteBooking.vehicleType,
                tripType: selectedQuoteBooking.tripType,
                pickupTime: selectedQuoteBooking.pickupTime,
                flightNumber: guestFlightNumber.trim() || undefined,
              }
            : undefined,
          contactInfo: {
            fullName: guestName.trim(),
            phone: guestPhone.trim(),
            email: guestEmail.trim(),
            note: guestFlightNumber.trim()
              ? `Chuyến bay/Giờ đón: ${guestFlightNumber.trim()}`
              : undefined,
          },
        },
      })

      if (res.success) {
        setTransportBookingResult({ ...res, title: bookingTitle })
      } else {
        setTransportBookingError(res.message || "Không thể đặt xe lúc này. Vui lòng thử lại.")
      }
    } catch (err: any) {
      setTransportBookingError(err?.message || "Đã xảy ra lỗi khi gửi yêu cầu đặt xe.")
    } finally {
      setIsSubmittingTransport(false)
    }
  }

  const [filters, setFilters] = React.useState<TransportFilterState>(INITIAL_FILTERS)
  const [currentPage, setCurrentPage] = React.useState(1)

  // Reset filters
  const handleResetFilters = React.useCallback(() => {
    setFilters(INITIAL_FILTERS)
    setActiveTab("all")
    setElectricOnly(false)
    setCurrentPage(1)
  }, [])

  // Sync tab change with service type filter
  function handleTabChange(tabId: string) {
    setActiveTab(tabId)
    setElectricOnly(false)
    setCurrentPage(1)
    if (tabId === "all") {
      setFilters((prev) => ({ ...prev, selectedServiceTypes: [] }))
    } else {
      setFilters((prev) => ({ ...prev, selectedServiceTypes: [tabId] }))
    }
  }

  // Filter & sort logic
  const filteredItems = React.useMemo(() => {
    const matched = transportItems.filter((item) => {
      // 1. Tab filter
      if (activeTab !== "all" && item.serviceTypeId !== activeTab) {
        return false
      }

      if (electricOnly && item.serviceType !== ELECTRIC_MOTORBIKE) return false

      // 2. Service type checkbox filter
      if (
        filters.selectedServiceTypes.length > 0 &&
        !filters.selectedServiceTypes.includes(item.serviceTypeId)
      ) {
        return false
      }

      // 3. Price preset
      if (filters.pricePreset === "under-500k" && item.price >= 500_000) {
        return false
      }
      if (
        filters.pricePreset === "500k-1m" &&
        (item.price < 500_000 || item.price > 1_000_000)
      ) {
        return false
      }
      if (
        filters.pricePreset === "1m-2m" &&
        (item.price < 1_000_000 || item.price > 2_000_000)
      ) {
        return false
      }
      if (filters.pricePreset === "above-2m" && item.price <= 2_000_000) {
        return false
      }

      // 4. Max price slider
      if (filters.maxPrice < 5_000_000 && item.price > filters.maxPrice) {
        return false
      }

      // 5. Location filter
      if (filters.selectedLocations.length > 0) {
        const hay = `${item.title} ${item.location} ${item.description || ""}`.toLowerCase()
        const matchedLoc = filters.selectedLocations.some((loc) => {
          const normalized = loc.toLowerCase().replaceAll("-", " ")
          return hay.includes(normalized) || (loc === "san-bay-phu-quoc" && hay.includes("sân bay"))
        })
        if (!matchedLoc) return false
      }

      // 6. Amenities filter
      if (filters.selectedAmenities.length > 0) {
        const amenHay = `${item.title} ${(item.features || []).join(" ")}`.toLowerCase()
        const matchedAm = filters.selectedAmenities.every((am) =>
          amenHay.includes(am.toLowerCase().replaceAll("-", " "))
        )
        if (!matchedAm) return false
      }

      return true
    })

    return matched.toSorted((a, b) => {
      const activeSort = filters.sortOption || sortBy
      if (activeSort === "price-low") return a.price - b.price
      if (activeSort === "price-high") return b.price - a.price
      if (activeSort === "rating") return b.rating - a.rating
      // default: keep curated design order from reference design
      return 0
    })
  }, [activeTab, electricOnly, filters, sortBy, transportItems])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = filteredItems.slice((safePage - 1) * itemsPerPage, safePage * itemsPerPage)

  return (
    <div className="w-full bg-[#f8fafc] min-h-screen pb-20">
      {/* 1. Hero Section with Instant Route Quote Engine */}
      <TransportHero
        onSearch={({ pickup, serviceType }) => {
          if (serviceType === "Đưa đón sân bay") {
            handleTabChange("airport-transfer")
          }
          if (pickup.includes("Sân bay")) {
            setFilters((prev) => ({
              ...prev,
              selectedLocations: ["san-bay-phu-quoc"],
            }))
          }
        }}
        onQuickQuoteBook={openQuickRouteBook}
        onOpenLookup={() => setLookupModalOpen(true)}
      />

      {/* 2. Main Container */}
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <a href="/flight-booking" className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-teal-50 px-5 py-4 text-sm font-bold text-teal-950 hover:bg-teal-100">
          Vé máy bay nội địa <span>Tìm chuyến bay →</span>
        </a>
        {/* Transparent Fixed Route Fare Matrix (taxinoibai.net pattern) */}
        {popularRoutes.length > 0 && (
          <div className="mb-8 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Car className="w-4 h-4 text-[#0c3b40]" />
                  <span>Bảng giá niêm yết theo tuyến Phú Quốc</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Giá trọn gói 1 chiều (đã bao gồm phí cầu đường & sân bay). Bấm trực tiếp vào mức giá để đặt nhanh trong 15 giây.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLookupModalOpen(true)}
                className="self-start sm:self-center inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0c3b40]"
              >
                <Ticket className="w-3.5 h-3.5" />
                <span>Tra cứu mã đặt xe</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/40">
                    <th className="py-3 px-4 font-bold">Tuyến đường di chuyển</th>
                    <th className="py-3 px-3 font-bold text-center">Quãng đường</th>
                    <th className="py-3 px-3 font-bold text-right">Xe 4 chỗ</th>
                    <th className="py-3 px-3 font-bold text-right">Xe 7 chỗ</th>
                    <th className="py-3 px-4 font-bold text-right">Xe 16 chỗ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {popularRoutes.slice(0, 7).map((route) => {
                    const routeKey = `${route.pickupZone?.id}-${route.dropoffZone?.id}`
                    return (
                      <tr key={routeKey} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-800">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                            <span>
                              {route.pickupZone?.shortLabel} ↔ {route.dropoffZone?.shortLabel}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center text-slate-500">
                          ~{route.distanceKm} km · {route.durationMin}p
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectPopularRoute(route, "sedan_4")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-[#0c3b40] text-[#0c3b40] hover:text-white font-bold transition-colors"
                          >
                            {Number(route.fares?.sedan_4 || 0).toLocaleString("vi-VN")} đ
                          </button>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectPopularRoute(route, "suv_7")}
                            className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-[#0c3b40] text-[#0c3b40] hover:text-white font-bold transition-colors"
                          >
                            {Number(route.fares?.suv_7 || 0).toLocaleString("vi-VN")} đ
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectPopularRoute(route, "limousine_16")}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-[#0A2239] text-slate-800 hover:text-white font-bold transition-colors"
                          >
                            {Number(route.fares?.limousine_16 || 0).toLocaleString("vi-VN")} đ
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Horizontal Service Tabs Pills */}
        <TransportServiceTabs
          activeTab={activeTab}
          onTabChange={handleTabChange}
        />

        {activeTab === "motorbike-rental" && (
          <label className="mb-4 inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-teal-900">
            <input
              type="checkbox"
              className="size-4 accent-teal-800"
              checked={electricOnly}
              onChange={(event) => {
                setElectricOnly(event.target.checked)
                setCurrentPage(1)
              }}
            />
            Chỉ hiện xe máy điện
          </label>
        )}

        {/* 2-Column Content: Sidebar (Left) + Listings Grid (Right) */}
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Sidebar Filter */}
          <TransportFilterSidebar
            filters={filters}
            onFiltersChange={setFilters}
            onResetFilters={handleResetFilters}
            items={transportItems}
          />

          {/* Right Main Listing Content */}
          <div className="flex-1 w-full min-w-0">
            {/* Listing Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
                  Có {filteredItems.length} dịch vụ di chuyển tại Phú Quốc
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-500 mt-0.5">
                  Đa dạng phương tiện, linh hoạt lựa chọn, phù hợp mọi hành trình của bạn.
                </p>
              </div>

              {/* View & Sort Controls */}
              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                {/* View Toggles: Lưới vs Danh sách */}
                <div className="flex items-center rounded-xl bg-slate-100 p-1 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      viewMode === "grid"
                        ? "bg-[#0A2239] text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Lưới</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      viewMode === "list"
                        ? "bg-[#0A2239] text-white shadow-2xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>Danh sách</span>
                  </button>
                </div>

                {/* Sắp xếp */}
                <div className="relative">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-2xs">
                    <span className="hidden md:inline">Sắp xếp:</span>
                    <select
                      aria-label="Sắp xếp dịch vụ di chuyển"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value)}
                      className="bg-transparent font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c3b40] rounded cursor-pointer pr-4 appearance-none"
                    >
                      <option value="popular">Phổ biến nhất</option>
                      <option value="price-low">Giá: Thấp đến cao</option>
                      <option value="price-high">Giá: Cao đến thấp</option>
                      <option value="rating">Đánh giá cao nhất</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>

                {/* Hiển thị */}
                <div className="relative hidden xl:block">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium bg-white border border-slate-200 rounded-xl px-3 py-1.5 shadow-2xs">
                    <span>Hiển thị:</span>
                    <select
                      aria-label="Số lượng hiển thị mỗi trang"
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value))
                        setCurrentPage(1)
                      }}
                      className="bg-transparent font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0c3b40] rounded cursor-pointer pr-4 appearance-none"
                    >
                      <option value={12}>12 / trang</option>
                      <option value={24}>24 / trang</option>
                      <option value={48}>48 / trang</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Cards Grid: Exactly 5 columns on large screens as reference design */}
            {filteredItems.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center my-6 space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  Không tìm thấy xe hoặc tuyến di chuyển phù hợp với bộ lọc hiện tại.
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Hãy thử thay đổi loại xe, khu vực đón hoặc mức giá để xem thêm lựa chọn sẵn có tại Phú Quốc.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-3 text-xs text-teal-600 font-bold hover:underline cursor-pointer"
                >
                  Đặt lại bộ lọc
                </button>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
                {paginatedItems.map((item) => (
                  <TransportCard
                    key={item.id}
                    item={item}
                    onSelect={(it) => handleViewDetail(it)}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {paginatedItems.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row items-center gap-4 hover:shadow-md transition-shadow"
                  >
                    <button type="button" aria-label={`Xem chi tiết ${item.title}`} onClick={() => handleViewDetail(item)}
                      className="relative w-full md:w-48 h-32 rounded-xl overflow-hidden shrink-0">
                      <ServicePhoto
                        src={item.imageUrl}
                        alt={item.title}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </button>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md">
                          {item.serviceType}
                        </span>
                        <span className="text-xs text-slate-500">{item.location}</span>
                      </div>
                      <h4 className="text-base font-bold text-slate-900">{item.title}</h4>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.description}</p>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0 w-full md:w-auto">
                      <div className="text-right">
                        <div className="text-base font-bold text-slate-900">{item.priceDisplay}</div>
                        <div className="text-xs text-slate-500">{item.priceUnit}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleViewDetail(item)}
                        className="px-4 py-2 rounded-xl bg-[#0c3b40] text-white text-xs font-semibold hover:bg-[#072528] transition-colors"
                      >
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination controls */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-200/80">
                <span className="text-xs text-slate-500 tabular-nums">
                  Trang {safePage} / {totalPages} ({filteredItems.length} dịch vụ)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Trang trước
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            )}

            {/* 4. Bottom Promotional & Trust Banners */}
            <TransportAdvisoryBanners />
          </div>
        </div>
      </main>

      {/* Unified 1-Step Transport Quick Booking Modal (Route Quote or Fleet Vehicle) */}
      {(selectedQuoteBooking || selectedTransport) && (
        <div className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain shadow-2xl border border-slate-100 relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => {
                setSelectedTransport(null)
                setSelectedQuoteBooking(null)
                setTransportBookingResult(null)
                setTransportBookingError(null)
              }}
              aria-label="Đóng hộp thoại đặt xe"
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {transportBookingResult ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-slate-900">Đã ghi nhận yêu cầu đặt xe</h3>
                  <p className="text-xs text-slate-600 mt-1">{transportBookingResult.title}</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5 text-left">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Mã đặt xe:</span>
                    <span className="font-mono font-extrabold text-[#0c3b40]">{transportBookingResult.bookingCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Tổng chi phí:</span>
                    <span className="font-extrabold text-slate-900">
                      {Number(transportBookingResult.totalAmount).toLocaleString("vi-VN")} đ
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Thanh toán:</span>
                    <span className="font-semibold text-slate-800">
                      {guestPaymentMethod === "vietqr" ? "Chuyển khoản VietQR" : "Trả tiền mặt cho tài xế"}
                    </span>
                  </div>
                </div>

                {guestPaymentMethod === "vietqr" && <BookingTransferPanel {...transportBookingResult} />}

                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuoteBooking(null)
                      setSelectedTransport(null)
                      setLookupModalOpen(true)
                    }}
                    className="flex-1 h-10 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Ticket className="w-4 h-4" />
                    <span>Mở E-Ticket QR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuoteBooking(null)
                      setSelectedTransport(null)
                    }}
                    className="h-10 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmTransportBooking} className="p-6 space-y-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-full">
                    <Car className="w-3.5 h-3.5" />
                    <span>{selectedQuoteBooking ? "Đặt xe trọn gói theo tuyến" : selectedTransport?.serviceType}</span>
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-2">
                    {selectedQuoteBooking
                      ? `${selectedQuoteBooking.pickupLabel} → ${selectedQuoteBooking.dropoffLabel}`
                      : selectedTransport?.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedQuoteBooking
                      ? `${selectedQuoteBooking.vehicleLabel} · ${selectedQuoteBooking.tripType === "round_trip" ? "Khứ hồi (-10%)" : "1 chiều"} · ${selectedQuoteBooking.pickupDate} lúc ${selectedQuoteBooking.pickupTime}`
                      : selectedTransport?.location}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-500">Giá trọn gói (không phụ thu)</div>
                    <div className="text-xl font-extrabold text-[#0c3b40]">
                      {Number(
                        selectedQuoteBooking ? selectedQuoteBooking.finalAmount : selectedTransport?.price || 0
                      ).toLocaleString("vi-VN")}{" "}
                      đ
                    </div>
                  </div>
                  {selectedQuoteBooking && (
                    <div className="text-right text-[11px] text-slate-500">
                      <div>~{selectedQuoteBooking.distanceKm} km</div>
                      <div>~{selectedQuoteBooking.estimatedDurationMin} phút</div>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Họ và tên *
                      </label>
                      <input
                        type="text"
                        required
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="Nguyễn Văn An"
                        className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Số điện thoại đón *
                      </label>
                      <input
                        type="tel"
                        required
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="0912 345 678"
                        className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Email nhận vé QR
                      </label>
                      <input
                        type="email"
                        value={guestEmail}
                        onChange={(e) => setGuestEmail(e.target.value)}
                        placeholder="email@example.com"
                        className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Số hiệu chuyến bay / Điểm đón cụ thể
                      </label>
                      <input
                        type="text"
                        value={guestFlightNumber}
                        onChange={(e) => setGuestFlightNumber(e.target.value)}
                        placeholder="VD: VN1823 / Cổng ra B"
                        className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setGuestPaymentMethod("vietqr")}
                      className={`p-2.5 rounded-xl border font-semibold transition-all ${
                        guestPaymentMethod === "vietqr"
                          ? "border-[#0c3b40] bg-[#0c3b40]/5 text-[#0c3b40]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      Chuyển khoản VietQR
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuestPaymentMethod("checkin")}
                      className={`p-2.5 rounded-xl border font-semibold transition-all ${
                        guestPaymentMethod === "checkin"
                          ? "border-[#0c3b40] bg-[#0c3b40]/5 text-[#0c3b40]"
                          : "border-slate-200 text-slate-600"
                      }`}
                    >
                      Trả trực tiếp tài xế
                    </button>
                  </div>
                </div>

                {transportBookingError && (
                  <p className="text-xs text-rose-600 font-medium">{transportBookingError}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingTransport}
                  className="w-full h-11 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] disabled:opacity-60"
                >
                  {isSubmittingTransport && <Clock className="w-4 h-4 animate-spin" />}
                  <span>{isSubmittingTransport ? "Đang điều phối xe..." : "Xác nhận đặt xe ngay"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      <BookingLookupModal
        open={lookupModalOpen}
        initialCode={transportBookingResult?.bookingCode}
        initialContact={guestPhone || guestEmail}
        onClose={() => setLookupModalOpen(false)}
      />
    </div>
  )
}

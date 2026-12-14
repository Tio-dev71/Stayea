"use client"

import * as React from "react"
import { LayoutGrid, List, ChevronDown, SlidersHorizontal, X } from "lucide-react"
import { StayHero } from "./stay-hero"
import { StayCategoryTabs } from "./stay-category-tabs"
import { StayFilterSidebar } from "./stay-filter-sidebar"
import type { StayFilterState } from "./stay-filter-sidebar"
import { StayCard } from "./stay-card"
import { StayPromoBanner } from "./stay-promo-banner"
import { stayeaApi } from "@/lib/stayea-api-service"
import type { StayAccommodationItem } from "@/features/landing/data/stayea-mock-data"

const INITIAL_FILTERS: StayFilterState = {
  priceMin: 0,
  priceMax: 20_000_000,
  types: [],
  locations: [],
  amenities: [],
  suitability: [],
  sortBy: "popular",
}

interface StayListingPageProps {
  readonly onNavigate?: (item: string, subCategory?: string, itemData?: any) => void
  readonly initialCategory?: string
}

export function StayListingPage({ onNavigate, initialCategory }: StayListingPageProps = {}) {
  const handleViewDetail = React.useCallback((item: StayAccommodationItem) => {
    onNavigate?.("service-detail", undefined, { type: "stay", item })
  }, [onNavigate])

  const normalizedInit = React.useMemo(() => {
    if (!initialCategory) return "all"
    if (initialCategory === "villa") return "villas"
    if (initialCategory === "apartment") return "apartments"
    if (initialCategory === "homestay") return "homestays"
    if (initialCategory === "hotel") return "hotels"
    if (initialCategory === "long-term") return "long-stay"
    return initialCategory
  }, [initialCategory])

  const [activeCategoryTab, setActiveCategoryTab] = React.useState<string>(normalizedInit)
  const [accommodations, setAccommodations] = React.useState<readonly StayAccommodationItem[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [currentPage, setCurrentPage] = React.useState(1)

  React.useEffect(() => {
    let isMounted = true
    setIsLoading(true)
    stayeaApi.getAccommodations({ search: new URLSearchParams(window.location.search).get("destination") || undefined }).then((res: any) => {
      if (!isMounted) return
      if (!res) {
        setIsLoading(false)
        return
      }
      const rawList = Array.isArray(res) ? res : res.items || []
      if (rawList.length === 0) {
        setAccommodations([])
        setIsLoading(false)
        return
      }
      const mapped: StayAccommodationItem[] = rawList.map((db: any) => {
        const cat = (db.category || "").toLowerCase()
        const titleLower = (db.title || "").toLowerCase()
        let categoryId: StayAccommodationItem["categoryId"] = "villas"
        let type: StayAccommodationItem["type"] = "Villa"
        if (cat === "villa" || cat === "villas" || titleLower.includes("villa")) {
          categoryId = "villas"
          type = "Villa"
        } else if (cat === "resort" || titleLower.includes("resort")) {
          categoryId = "hotels"
          type = "Resort"
        } else if (cat === "apartment" || cat === "apartments" || titleLower.includes("căn hộ") || titleLower.includes("apartment")) {
          categoryId = "apartments"
          type = "Căn hộ"
        } else if (cat === "homestay" || cat === "homestays" || titleLower.includes("homestay") || titleLower.includes("phòng")) {
          categoryId = "homestays"
          type = "Homestay"
        } else if (cat === "hotel" || cat === "hotels" || titleLower.includes("khách sạn")) {
          categoryId = "hotels"
          type = "Khách sạn"
        }

        let badgeVariant: "select" | "verified" | "bestseller" | "longstay" = "verified"
        if (db.badge?.toLowerCase().includes("choice") || db.badge?.toLowerCase().includes("select")) {
          badgeVariant = "select"
        } else if (db.badge?.toLowerCase().includes("hot") || db.badge?.toLowerCase().includes("bán chạy")) {
          badgeVariant = "bestseller"
        }

        const priceNum = Number(db.pricePerNight || 0)

        let area = "Phú Quốc"
        if (db.location?.includes("Bãi Khem")) area = "Bãi Khem"
        else if (db.location?.includes("Bãi Trường")) area = "Bãi Trường"
        else if (db.location?.includes("Mũi Ông Đội") || db.location?.includes("Ông Đội")) area = "Mũi Ông Đội"
        else if (db.location?.includes("An Thới")) area = "An Thới"
        else if (db.location?.includes("Dương Đông")) area = "Dương Đông"

        return {
          id: db.id,
          title: db.title,
          type,
          location: db.location,
          rating: Number(db.rating || 0),
          reviewsCount: Number(db.reviewCount || 0),
          pricePerNight: priceNum,
          formattedPrice: `${priceNum.toLocaleString("vi-VN")} đ`,
          imageUrl: db.imageUrl || "",
          gallery: db.gallery,
          badge: db.badge ? { text: db.badge, variant: badgeVariant } : undefined,
          categoryId,
          area,
          amenities: Array.isArray(db.amenities)
            ? db.amenities.map((a: any) => ({
                icon: a.icon || "sparkles",
                label: a.label || a.name || "",
              }))
            : [],
        }
      })
      setAccommodations(mapped)
      setIsLoading(false)
    }).catch(() => {
      if (isMounted) {
        setAccommodations([])
        setIsLoading(false)
      }
    })
    return () => {
      isMounted = false
    }
  }, [])

  React.useEffect(() => {
    if (normalizedInit) {
      setActiveCategoryTab(normalizedInit)
    }
  }, [normalizedInit])
  const [filters, setFilters] = React.useState<StayFilterState>(INITIAL_FILTERS)
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid")
  const [pageSize, setPageSize] = React.useState<number>(12)
  const [pageSizeOpen, setPageSizeOpen] = React.useState(false)
  const [mobileFilterOpen, setMobileFilterOpen] = React.useState(false)

  // Handle Tab Switch
  const handleSelectTab = (tabId: string) => {
    setActiveCategoryTab(tabId)
    setCurrentPage(1)
  }

  // Handle Filter Reset
  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS)
    setActiveCategoryTab("all")
    setCurrentPage(1)
  }

  // Filtered & Sorted items (apply ALL sidebar filters: price range, types, locations, amenities)
  const filteredItems = React.useMemo(() => {
    return accommodations.filter((item: StayAccommodationItem) => {
      // 1. Tab category filter
      if (activeCategoryTab === "villas" && item.categoryId !== "villas") return false
      if (activeCategoryTab === "apartments" && item.categoryId !== "apartments") return false
      if (activeCategoryTab === "homestays" && item.categoryId !== "homestays") return false
      if (activeCategoryTab === "hotels" && item.categoryId !== "hotels") return false
      if (activeCategoryTab === "long-stay" && item.categoryId !== "long-stay") return false
      if (activeCategoryTab === "verified" && item.badge?.variant !== "verified") return false
      if (activeCategoryTab === "select" && item.badge?.variant !== "select") return false

      // 2. Price range filter (min & max)
      if (filters.priceMin > 0 && item.pricePerNight < filters.priceMin) return false
      if (item.pricePerNight > filters.priceMax) return false

      // 3. Types filter
      if (filters.types.length > 0 && !filters.types.includes(item.categoryId)) {
        return false
      }

      // 4. Locations filter
      if (filters.locations.length > 0) {
        const hay = `${item.location || ""} ${item.area || ""}`.toLowerCase()
        const matchedLoc = filters.locations.some((loc) =>
          hay.includes(loc.toLowerCase().replaceAll("-", " ")) ||
          hay.includes(loc.toLowerCase())
        )
        if (!matchedLoc) return false
      }

      // 5. Amenities filter
      if (filters.amenities.length > 0) {
        const amenityText = (item.amenities || [])
          .map((a) => `${a.label} ${a.icon}`.toLowerCase())
          .join(" ")
        const matchedAmenity = filters.amenities.every((am) =>
          amenityText.includes(am.toLowerCase().replaceAll("-", " "))
        )
        if (!matchedAmenity) return false
      }

      return true
    }).toSorted((a, b) => {
      switch (filters.sortBy) {
        case "price-asc":
          return a.pricePerNight - b.pricePerNight
        case "price-desc":
          return b.pricePerNight - a.pricePerNight
        case "rating":
          return b.rating - a.rating
        default:
          return 0
      }
    })
  }, [accommodations, activeCategoryTab, filters])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  return (
    <div className="w-full bg-[#fbfcfd] min-h-screen">
      {/* 1. Hero Banner with integrated Search Widget */}
      <StayHero />

      {/* 2. Horizontal Category Tabs */}
      <StayCategoryTabs
        activeTab={activeCategoryTab}
        onSelectTab={handleSelectTab}
      />

      {/* 3. Main 2-Column Listing Layout */}
      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <div className="flex flex-col lg:flex-row gap-8 xl:gap-10 items-start">
          {/* Mobile Filter Toggle Button */}
          <div className="lg:hidden w-full flex items-center justify-between pb-3 border-b border-slate-200">
            <button
              type="button"
              onClick={() => setMobileFilterOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 shadow-xs"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#0c3b40]" />
              <span>Bộ lọc</span>
            </button>
            <span className="text-xs text-slate-500 font-medium">
              {filteredItems.length} lưu trú tại Phú Quốc
            </span>
          </div>

          {/* Desktop Filter Sidebar */}
          <div className="hidden lg:block">
            <StayFilterSidebar
              filters={filters}
              onFiltersChange={setFilters}
              onResetFilters={handleResetFilters}
              items={accommodations}
            />
          </div>

          {/* Mobile Drawer Filter Sidebar */}
          {mobileFilterOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-black/50 backdrop-blur-xs"
                onClick={() => setMobileFilterOpen(false)}
              />
              <div className="relative ml-auto w-full max-w-xs h-full bg-white p-5 overflow-y-auto shadow-2xl z-10 space-y-6">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <span className="font-bold text-base text-slate-900">Bộ lọc</span>
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(false)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <StayFilterSidebar
                  filters={filters}
                  onFiltersChange={setFilters}
                  onResetFilters={handleResetFilters}
                  items={accommodations}
                />
              </div>
            </div>
          )}

          {/* Right Column: Listing Results + Header + Promo Banner */}
          <div className="flex-1 min-w-0 w-full space-y-6">
            {/* Results Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-100">
              <h2 className="font-bold text-slate-900 text-lg sm:text-[19px] tracking-tight">
                Có {filteredItems.length} lưu trú tại Phú Quốc
              </h2>

              <div className="flex items-center gap-3 text-xs text-slate-500 font-medium select-none">
                <span className="hidden sm:inline">
                  Hiển thị {filteredItems.length === 0 ? 0 : 1} - {Math.min(pageSize, filteredItems.length)} của {filteredItems.length} kết quả
                </span>

                {/* View Mode Toggle: Grid / List */}
                <div className="flex items-center p-0.5 rounded-lg border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === "grid"
                        ? "bg-[#0c3b40] text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`p-1.5 rounded-md transition-colors ${
                      viewMode === "list"
                        ? "bg-[#0c3b40] text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                    aria-label="List view"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Page Size Select */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPageSizeOpen(!pageSizeOpen)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:border-slate-300 transition-colors"
                  >
                    <span>{pageSize} mỗi trang</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>

                  {pageSizeOpen && (
                    <div className="absolute top-full right-0 mt-1.5 w-32 bg-white rounded-xl shadow-lg border border-slate-100 py-1 z-20 animate-in fade-in zoom-in-95">
                      {[12, 24, 36].map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            setPageSize(size)
                            setPageSizeOpen(false)
                          }}
                          className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${
                            pageSize === size
                              ? "bg-teal-50 text-[#0c3b40] font-bold"
                              : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          {size} mỗi trang
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Accommodation Cards (4 columns x 3 rows on large desktop) */}
            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="rounded-2xl bg-white border border-slate-100 overflow-hidden animate-pulse">
                    <div className="aspect-[4/3] bg-slate-200/70" />
                    <div className="p-4 space-y-2.5">
                      <div className="h-4 bg-slate-200/80 rounded w-3/4" />
                      <div className="h-3 bg-slate-100 rounded w-1/2" />
                      <div className="h-4 bg-slate-200/80 rounded w-1/3 mt-3" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="py-16 text-center bg-white rounded-2xl border border-slate-100 p-8 space-y-2">
                <p className="text-slate-800 font-bold text-sm">
                  Không tìm thấy nơi lưu trú phù hợp với bộ lọc hiện tại.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Hãy thử mở rộng khoảng giá, bỏ bớt tiện ích hoặc chọn khu vực khác tại Phú Quốc.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-3 text-xs font-semibold text-[#0c3b40] hover:underline cursor-pointer"
                >
                  Xóa tất cả bộ lọc và thử lại
                </button>
              </div>
            ) : viewMode === "grid" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
                {paginatedItems.map((item) => (
                  <StayCard key={item.id} item={item} onSelect={() => handleViewDetail(item)} />
                ))}
              </div>
            ) : (
              <div className="space-y-4">
                {paginatedItems.map((item) => (
                  <StayCard key={item.id} item={item} isListView onSelect={() => handleViewDetail(item)} />
                ))}
              </div>
            )}

            {/* Pagination controls */}
            {!isLoading && totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-200/80">
                <span className="text-xs text-slate-500 tabular-nums">
                  Trang {safePage} / {totalPages} ({filteredItems.length} chỗ nghỉ)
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

            {/* Bottom Promo Banner (STAYEA VERIFIED) */}
            <StayPromoBanner />
          </div>
        </div>
      </main>
    </div>
  )
}

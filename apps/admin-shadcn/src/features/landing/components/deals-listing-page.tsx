"use client"

import * as React from "react"
import Image from "next/image"
import { X, Check, Copy, Flame, Clock, Sparkles, Ticket } from "lucide-react"
import { DealsHero } from "./deals-hero"
import { DealsCategoryTabs } from "./deals-category-tabs"
import { DealsPromoBanner } from "./deals-promo-banner"
import { DealsFeaturedSection } from "./deals-featured-section"
import { DealsCategoriesGrid } from "./deals-categories-grid"
import { DealsValueBar } from "./deals-value-bar"
import { stayeaApi } from "@/lib/stayea-api-service"
import type {
  DealsFeaturedCard,
  DealsCategoryItem,
} from "@/features/landing/data/stayea-mock-data"

export interface DealsListingPageProps {
  readonly onNavigate?: (route: string) => void
  readonly initialTab?: string
}

function getSecondsUntilMidnight(): number {
  const now = new Date()
  const end = new Date(now)
  end.setHours(23, 59, 59, 999)
  return Math.max(0, Math.floor((end.getTime() - now.getTime()) / 1000))
}

function formatCountdown(totalSecs: number) {
  const h = String(Math.floor(totalSecs / 3600)).padStart(2, "0")
  const m = String(Math.floor((totalSecs % 3600) / 60)).padStart(2, "0")
  const s = String(totalSecs % 60).padStart(2, "0")
  return { h, m, s }
}

export function DealsListingPage({ onNavigate, initialTab }: DealsListingPageProps = {}) {
  const [activeTab, setActiveTab] = React.useState<string>(initialTab || "all")
  const [livePromotions, setLivePromotions] = React.useState<any[]>([])
  const [claimedCodes, setClaimedCodes] = React.useState<Set<string>>(new Set())
  const [claimingCode, setClaimingCode] = React.useState<string | null>(null)
  const [dealToast, setDealToast] = React.useState<string | null>(null)
  const [countdownSecs, setCountdownSecs] = React.useState<number>(3600 * 3 + 45 * 60)

  React.useEffect(() => {
    setCountdownSecs(getSecondsUntilMidnight())
    const timer = setInterval(() => {
      setCountdownSecs((prev) => (prev > 0 ? prev - 1 : getSecondsUntilMidnight()))
    }, 1000)
    return () => clearInterval(timer)
  }, [])

  React.useEffect(() => {
    stayeaApi
      .getPromotions(activeTab === "all" ? undefined : activeTab)
      .then((promos) => {
        setLivePromotions(Array.isArray(promos) ? promos : [])
      })
      .catch(() => setLivePromotions([]))
  }, [activeTab])

  React.useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab)
    }
  }, [initialTab])

  const [selectedCard, setSelectedCard] = React.useState<DealsFeaturedCard | null>(null)
  const [selectedCategory, setSelectedCategory] = React.useState<DealsCategoryItem | null>(null)
  const [showClubModal, setShowClubModal] = React.useState<boolean>(false)
  const [copiedCode, setCopiedCode] = React.useState<boolean>(false)

  function showDealNotice(msg: string) {
    setDealToast(msg)
    setTimeout(() => setDealToast(null), 3000)
  }

  function handleCopyPromoCode(code: string) {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code)
      setCopiedCode(true)
      showDealNotice(`Đã sao chép mã ${code}`)
      setTimeout(() => setCopiedCode(false), 2000)
    }
  }

  async function handleClaimVoucher(code: string) {
    setClaimingCode(code)
    try {
      const saved = await stayeaApi.claimVoucher(code)
      if (saved) {
        setClaimedCodes((prev) => new Set([...prev, code]))
        showDealNotice(`Đã lưu mã ${code} vào Ví ưu đãi cá nhân!`)
      } else {
        handleCopyPromoCode(code)
        showDealNotice(`Đã sao chép mã ${code} — đăng nhập để lưu vào Ví ưu đãi!`)
      }
    } finally {
      setClaimingCode(null)
    }
  }

  const timeParts = formatCountdown(countdownSecs)

  return (
    <div className="w-full bg-[#f8fafc] min-h-screen pb-20">
      {dealToast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-[#0A2239] text-white px-4 py-3 rounded-xl shadow-xl text-xs font-semibold animate-in fade-in slide-in-from-bottom-3">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{dealToast}</span>
        </div>
      )}

      {/* 1. Deals Hero Section */}
      <DealsHero />

      {/* 2. Main Page Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Category Tabs Bar */}
        <DealsCategoryTabs
          activeTab={activeTab}
          onTabChange={(tabId) => {
            setActiveTab(tabId)
          }}
        />

        {/* Live Flash Sale Countdown Strip (vnego.vn pattern) */}
        <section className="mb-8 rounded-2xl bg-gradient-to-r from-[#0A2239] via-[#0c3b40] to-[#0E595F] text-white p-5 sm:p-6 shadow-md border border-teal-800/40">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/15">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                <Flame className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider">
                    FLASH SALE HÔM NAY
                  </span>
                  <span className="text-xs text-teal-200 font-medium">
                    Áp dụng trực tiếp khi thanh toán
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-extrabold mt-0.5">
                  Săn Voucher Giờ Vàng Phú Quốc ({livePromotions.length} mã đang mở)
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Clock className="w-4 h-4 text-amber-300" />
              <span className="text-xs text-slate-200 font-medium mr-1">Kết thúc sau:</span>
              <div className="flex items-center gap-1 font-mono text-xs font-extrabold">
                <span className="px-2 py-1 rounded-lg bg-white/15 border border-white/20">{timeParts.h}</span>
                <span>:</span>
                <span className="px-2 py-1 rounded-lg bg-white/15 border border-white/20">{timeParts.m}</span>
                <span>:</span>
                <span className="px-2 py-1 rounded-lg bg-white/15 border border-white/20 text-amber-300">{timeParts.s}</span>
              </div>
            </div>
          </div>

          {livePromotions.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-4">
              {livePromotions.map((promo: any) => {
                const isClaimed = claimedCodes.has(promo.code)
                const isPercent = promo.discountType === "percentage"
                const discountLabel = isPercent
                  ? `Giảm ${Number(promo.discountValue)}%`
                  : `Giảm ${Number(promo.discountValue).toLocaleString("vi-VN")}đ`
                const remaining =
                  promo.usageLimit != null
                    ? Math.max(0, Number(promo.usageLimit) - Number(promo.usedCount || 0))
                    : null

                return (
                  <div
                    key={promo.id}
                    className="rounded-xl bg-white text-slate-800 p-4 flex flex-col justify-between gap-3 shadow-xs border border-white/20"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-extrabold">
                          <Sparkles className="w-3 h-3" />
                          {discountLabel}
                        </span>
                        {remaining !== null && (
                          <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                            Còn {remaining} lượt
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-sm text-slate-900 line-clamp-1">{promo.title}</h3>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{promo.description}</p>
                      {Number(promo.minSpend || 0) > 0 && (
                        <p className="text-[10px] text-slate-400 mt-1">
                          Đơn tối thiểu: {Number(promo.minSpend).toLocaleString("vi-VN")} đ
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyPromoCode(promo.code)}
                        className="font-mono text-xs font-black text-[#0c3b40] bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
                      >
                        <Ticket className="w-3.5 h-3.5" />
                        <span>{promo.code}</span>
                      </button>

                      <button
                        type="button"
                        disabled={claimingCode === promo.code}
                        onClick={() => handleClaimVoucher(promo.code)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          isClaimed
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-[#0c3b40] hover:bg-[#072528] text-white"
                        }`}
                      >
                        {isClaimed ? "Đã lưu ví" : claimingCode === promo.code ? "Đang lưu..." : "Lưu mã"}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="pt-4 text-xs text-teal-100/90 flex items-center justify-between">
              <span>Hiện chưa có mã voucher riêng cho danh mục này — xem thêm ưu đãi nổi bật bên dưới.</span>
              {activeTab !== "all" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className="px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-semibold"
                >
                  Xem tất cả danh mục
                </button>
              )}
            </div>
          )}
        </section>

        {/* Promo Hero Banner + Staya Club Card */}
        <DealsPromoBanner
          onExploreClick={() => {
            const el = document.querySelector("#featured-deals")
            if (el) {
              el.scrollIntoView({ behavior: "smooth" })
            }
          }}
          onJoinClubClick={() => setShowClubModal(true)}
        />

        {/* Featured Deals Section */}
        <div id="featured-deals">
          <DealsFeaturedSection
            onCardSelect={(card) => setSelectedCard(card)}
            onViewAll={() => setActiveTab("all")}
          />
        </div>

        {/* Deals by Category Section */}
        <DealsCategoriesGrid
          onCategorySelect={(cat) => setSelectedCategory(cat)}
          onViewAll={() => setActiveTab("all")}
        />

        {/* Bottom 4 Trust Value Pillars */}
        <DealsValueBar />
      </div>

      {/* 1. Modal: Featured Deal Detail & Voucher Code */}
      {selectedCard && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100 relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => {
                setSelectedCard(null)
                setCopiedCode(false)
              }}
              className="absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-white/80 backdrop-blur-xs flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white shadow-2xs"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="aspect-16/9 w-full relative overflow-hidden">
              <Image
                src={selectedCard.imageUrl}
                alt={selectedCard.title}
                fill
                unoptimized
                className="object-cover"
              />
              <span
                className={`absolute top-4 left-4 px-2.5 py-1 rounded-md text-xs font-bold text-white shadow-xs ${selectedCard.discountColor}`}
              >
                {selectedCard.discount}
              </span>
            </div>

            <div className="p-6">
              <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2.5 py-0.5 rounded-md">
                {selectedCard.category}
              </span>

              <h3 className="text-lg font-bold text-slate-900 mt-2 mb-1">
                {selectedCard.title} {selectedCard.highlight ?? ""}
              </h3>
              <p className="text-xs text-slate-500 mb-5">{selectedCard.subtitle}</p>

              {/* Voucher Box */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between mb-5">
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                    Mã ưu đãi độc quyền
                  </div>
                  <div className="text-base font-black text-slate-900 font-mono tracking-wider">
                    STAYEA{selectedCard.discount.replaceAll(/[^0-9]/g, "")}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPromoCode(
                      `STAYEA${selectedCard.discount.replaceAll(/[^0-9]/g, "")}`
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Đã sao chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const cat = (selectedCard.category || "").toLowerCase()
                  const title = (selectedCard.title || "").toLowerCase()
                  setSelectedCard(null)
                  let targetRoute = "stay"
                  if (cat.includes("bay") || cat.includes("chuyển") || title.includes("bay")) {
                    targetRoute = "flight-booking"
                  } else if (cat.includes("tour") || cat.includes("gói") || title.includes("gói")) {
                    targetRoute = "packages"
                  } else if (cat.includes("nghiệm") || title.includes("trải nghiệm")) {
                    targetRoute = "experience"
                  }
                  if (onNavigate) {
                    onNavigate(targetRoute)
                  } else {
                    window.location.hash = targetRoute
                  }
                }}
                className="w-full h-11 rounded-xl bg-[#0A2239] hover:bg-[#071626] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                <span>Áp dụng và đặt ngay</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Category Selected Detail */}
      {selectedCategory && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 relative animate-in fade-in zoom-in-95 duration-200 text-center">
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>

            <div
              className={`w-12 h-12 rounded-2xl mx-auto flex items-center justify-center mb-3 ${selectedCategory.bgClass} ${selectedCategory.textClass}`}
            >
              <Check className="w-6 h-6" />
            </div>

            <h3 className="text-base font-bold text-slate-900 mb-1">
              Ưu đãi danh mục {selectedCategory.label}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              {selectedCategory.discountText} đang được kích hoạt cho các dịch vụ được tuyển chọn bởi STAYEA.
            </p>

            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="w-full h-10 rounded-xl bg-[#0A2239] text-white text-xs font-semibold"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}

      {/* 3. Modal: Staya Club Member Registration */}
      {showClubModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFF9F0] border border-[#FDE6C8] rounded-3xl max-w-md w-full p-6 shadow-2xl relative animate-in fade-in zoom-in-95 duration-200">
            <button
              type="button"
              onClick={() => setShowClubModal(false)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white flex items-center justify-center text-slate-600 hover:text-slate-900 shadow-2xs"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-3">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>

              <h3 className="text-lg font-extrabold text-slate-900 mb-1">
                Chào mừng bạn đến với Staya Club
              </h3>
              <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                Đặc quyền giảm thêm 10-15%, tích điểm nâng hạng phòng và hỗ trợ riêng 24/7 từ đội ngũ chăm sóc khách hàng STAYEA.
              </p>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowClubModal(false)}
                  className="flex-1 h-10 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowClubModal(false)
                    if (onNavigate) {
                      onNavigate("stayea-club")
                    } else {
                      window.location.hash = "stayea-club"
                    }
                  }}
                  className="flex-1 h-10 rounded-xl bg-[#0A2239] text-white text-xs font-semibold hover:bg-[#071626] transition-colors"
                >
                  Khám phá Club
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

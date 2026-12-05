"use client"

import Image from "next/image"
import { ArrowRight, Sparkles } from "lucide-react"

interface PackageCustomBannerProps {
  readonly onOpenBuilder?: () => void
}

export function PackageCustomBanner({ onOpenBuilder }: PackageCustomBannerProps = {}) {
  return (
    <div className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200/80 shadow-[0_4px_24px_rgba(0,0,0,0.04)] bg-gradient-to-r from-emerald-50/60 via-white/80 to-teal-50/60 p-6 sm:p-8 lg:p-10 my-10">
      {/* Background Tropical Palms Overlay */}
      <div className="absolute inset-0 z-0 pointer-events-none opacity-40">
        <Image
          src="/packages/custom-trip-banner-bg.jpg"
          alt="Thiết kế hành trình riêng Stayea"
          fill
          unoptimized
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-white via-white/80 to-transparent" />
      </div>

      {/* Content */}
      <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tự ghép Combo — Giảm ngay 10% trọn gói</span>
          </div>
          <h3 className="font-sans text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">
            Tự thiết kế Combo Phú Quốc theo lịch trình riêng
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Chọn Villa/Resort, Xe đón Sân bay PQC và Tour Cano 4 đảo trong 1 đơn hàng duy nhất để nhận ưu đãi gói tự động 10%.
          </p>
        </div>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenBuilder}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#0c3b40] hover:bg-[#072528] text-white text-xs sm:text-sm font-semibold shadow-sm transition-all hover:shadow active:scale-95 cursor-pointer"
          >
            <span>Thiết kế Combo ngay</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}

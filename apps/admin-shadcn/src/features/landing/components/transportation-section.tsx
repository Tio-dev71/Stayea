"use client"

import * as React from "react"
import Image from "next/image"
import { ArrowRight, MapPin } from "lucide-react"
import { stayeaApi } from "@/lib/stayea-api-service"
import { TRANSPORTATION_SERVICES } from "@/features/landing/data/stayea-mock-data"

interface TransportationSectionProps {
  readonly onNavigate?: (item: string, category?: string, payload?: any) => void
}

function stripMarkdown(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim()
}

export function TransportationSection({ onNavigate }: TransportationSectionProps = {}) {
  const [liveItems, setLiveItems] = React.useState<any[]>([])
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    stayeaApi
      .getCatalogServices({ type: "transport" })
      .then((services) => {
        if (!active) return
        if (Array.isArray(services) && services.length > 0) {
          setLiveItems(services.slice(0, 4))
        } else {
          setLiveItems([...TRANSPORTATION_SERVICES])
        }
      })
      .catch(() => {
        if (active) setLiveItems([...TRANSPORTATION_SERVICES])
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <section id="transportation" className="py-12 bg-slate-50/50">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-sans text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Dịch vụ di chuyển
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Di chuyển dễ dàng, an toàn và thoải mái trên khắp đảo Phú Quốc.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate?.("transport")}
            className="group inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#0c3b40] transition-colors active:scale-95 cursor-pointer"
          >
            <span>Xem tất cả dịch vụ</span>
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
          </button>
        </div>

        {/* 4 Landscape Cards Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="rounded-2xl overflow-hidden bg-white border border-slate-100 animate-pulse">
                <div className="aspect-[16/10] bg-slate-200/70" />
                <div className="p-3.5 space-y-2">
                  <div className="h-4 bg-slate-200/80 rounded w-3/4" />
                  <div className="h-3 bg-slate-100 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : liveItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-700">Chưa có dịch vụ di chuyển nào được đăng tải</p>
            <p className="text-xs text-slate-400">Các dịch vụ xe đưa đón sân bay và thuê xe tự lái tại Phú Quốc sẽ được hiển thị tại đây.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {liveItems.map((item) => {
              const imageUrl = item.imageUrl || (Array.isArray(item.images) ? item.images[0] : "") || "/phu-quoc/hero-phu-quoc.jpg"
              const price = Number(item.price || 0)
              const rawUnit = String(item.unit || "ngày").replace(/^\/\s*/, "")
              const desc = stripMarkdown(String(item.description || ""))
              const handleOpen = () => {
                if (item.id && price > 0) {
                  onNavigate?.("service-detail", undefined, {
                    type: "transport",
                    item: {
                      ...item,
                      imageUrl,
                      price,
                      priceDisplay: `${price.toLocaleString("vi-VN")} đ`,
                      priceUnit: rawUnit,
                    },
                  })
                } else {
                  onNavigate?.("transport")
                }
              }

              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={handleOpen}
                  className="group text-left cursor-pointer flex flex-col rounded-2xl overflow-hidden bg-white border border-slate-100 shadow-xs hover:shadow-lg hover:border-slate-200 transition-transform duration-300 hover:-translate-y-1"
                >
                  {/* Landscape Image */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                    <Image
                      src={imageUrl}
                      alt={item.title}
                      fill
                      unoptimized
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    />
                  </div>

                  {/* Text Info */}
                  <div className="p-3.5 flex flex-col flex-1 justify-between gap-2 w-full">
                    <div>
                      <h4 className="font-bold text-sm text-slate-800 group-hover:text-[#0c3b40] transition-colors line-clamp-1">
                        {item.title}
                      </h4>
                      {item.location && (
                        <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1 line-clamp-1">
                          <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{item.location}</span>
                        </p>
                      )}
                      {desc && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                          {desc}
                        </p>
                      )}
                    </div>
                    {price > 0 && (
                      <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between">
                        <span className="text-sm font-bold text-[#0c3b40] tabular-nums whitespace-nowrap">
                          {price.toLocaleString("vi-VN")} đ
                          <span className="text-[11px] font-normal text-slate-500"> / {rawUnit}</span>
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600 group-hover:text-[#0c3b40]">
                          Xem chi tiết →
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}

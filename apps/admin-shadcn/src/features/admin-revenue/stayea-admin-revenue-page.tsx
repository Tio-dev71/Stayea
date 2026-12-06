"use client"

import { useState, useEffect, useMemo } from "react"
import { Download } from "lucide-react"
import { toast } from "sonner"
import { stayeaApi } from "@/lib/stayea-api-service"
import { useStayeaRealtime } from "@/lib/stayea-realtime"
import { LiveStatusPill } from "@/components/live-status-pill"
import { StayeaAdminHeader } from "@/features/admin-dashboard/components/stayea-admin-header"
import { StayeaAdminSidebar } from "@/features/admin-dashboard/components/stayea-admin-sidebar"
import { StayeaAdminFooter } from "@/features/admin-dashboard/components/stayea-admin-footer"
import {
  MOCK_QUICK_ACTIONS,
} from "./stayea-admin-revenue-mock-data"
import type {
  RevenueOrderItem,
  RevenueKpiItem,
  RevenueCategorySlice,
  PaymentMethodItem,
  LocationRevenueItem,
  RevenueTimelinePoint,
} from "./stayea-admin-revenue-mock-data"
import { RevenueKpiCards } from "./components/revenue-kpi-cards"
import { RevenueCharts } from "./components/revenue-charts"
import { RevenueOrdersTable } from "./components/revenue-orders-table"
import { RevenueRightSidebar } from "./components/revenue-right-sidebar"


interface StayeaAdminRevenuePageProps {
  onNavigateLanding?: () => void
  onNavigateTab?: (tabId: string) => void
}

export function StayeaAdminRevenuePage({
  onNavigateLanding,
  onNavigateTab,
}: StayeaAdminRevenuePageProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)


  const [ordersList, setOrdersList] = useState<RevenueOrderItem[]>([])
  const [receipts, setReceipts] = useState<Awaited<ReturnType<typeof stayeaApi.getReconciliationReceipts>> | null>(null)
  const [receiptError, setReceiptError] = useState(false)
  const [resolvingReceiptId, setResolvingReceiptId] = useState<string | null>(null)
  const [revenueRevision, setRevenueRevision] = useState(0)
  const realtimeStatus = useStayeaRealtime(
    "admin",
    {
      "payment:updated": () => setRevenueRevision((v) => v + 1),
      "booking:created": () => setRevenueRevision((v) => v + 1),
      "booking:updated": () => setRevenueRevision((v) => v + 1),
    },
    { onSync: () => setRevenueRevision((v) => v + 1) }
  )
  const [realTimeline, setRealTimeline] = useState<RevenueTimelinePoint[]>([])
  const [revenueKpis, setRevenueKpis] = useState<RevenueKpiItem[]>([
    {
      id: "total-revenue",
      title: "Tổng doanh thu",
      value: "—",
      trendPercent: "",
      trendLabel: "30 ngày gần nhất",
      isPositive: true,
      icon: "wallet",
      colorTheme: "green",
    },
    {
      id: "paid-revenue",
      title: "Doanh thu đã thanh toán",
      value: "—",
      trendPercent: "",
      trendLabel: "30 ngày gần nhất",
      isPositive: true,
      icon: "paid",
      colorTheme: "blue",
    },
    {
      id: "pending-revenue",
      title: "Doanh thu chờ thanh toán",
      value: "—",
      trendPercent: "",
      trendLabel: "30 ngày gần nhất",
      isPositive: true,
      icon: "pending",
      colorTheme: "orange",
    },
    {
      id: "platform-commission",
      title: "Hoa hồng đơn hoàn tất",
      value: "—",
      trendPercent: "",
      trendLabel: "30 ngày gần nhất",
      isPositive: true,
      icon: "commission",
      colorTheme: "purple",
    },
  ])

  useEffect(() => {
    async function fetchRevenueData() {
      try {
        const [bookings, analytics] = await Promise.all([
          stayeaApi.getAllBookingsForAdmin().catch(() => []),
          stayeaApi.getAdminRevenueAnalytics(30).catch(() => null),
        ])

        if (analytics?.timeline && Array.isArray(analytics.timeline)) {
          const mappedPoints: RevenueTimelinePoint[] = analytics.timeline.map((p: any) => ({
            date: p.date,
            fullDate: p.fullDate,
            totalRevenue: p.totalRevenue / 1_000_000,
            paidRevenue: p.paidRevenue / 1_000_000,
            displayTotal: p.totalFormatted || new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(p.totalRevenue),
            displayPaid: p.paidFormatted || new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(p.paidRevenue),
          }))
          setRealTimeline(mappedPoints)
        }
        const currency = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(amount)
        if (analytics?.kpis) {
          const { totalRevenue, paidRevenue, pendingRevenue, platformCommission } = analytics.kpis
          const amounts: Record<string, number> = { "total-revenue": totalRevenue, "paid-revenue": paidRevenue,
            "pending-revenue": pendingRevenue, "platform-commission": platformCommission }
          setRevenueKpis(cards => cards.map(card => ({ ...card, value: currency(amounts[card.id] ?? 0) })))
        }
        setOrdersList(bookings.map(b => {
          const amount = Number(b.finalAmount)
          const commission = Number(b.commissionEarned)
          const paid = b.paymentStatus === "paid"
          const closed = b.status === "cancelled" || b.status === "refunded"
          return {
            id: b.id, orderCode: b.bookingCode, title: b.title, category: b.bookingType,
            imageUrl: b.image || "/about/team-1.jpg", customerName: b.details?.contactInfo?.fullName || "—",
            bookingDate: new Date(b.createdAt).toLocaleDateString("vi-VN"), totalAmount: closed ? 0 : amount,
            totalFormatted: currency(amount), status: b.status === "refunded" ? "refunded" : paid ? "paid" : "pending",
            statusLabel: b.status === "refunded" ? "Đã hoàn tiền" : b.status === "cancelled" ? "Đã hủy" : paid ? "Đã thanh toán" : "Chờ thanh toán",
            commissionAmount: commission, commissionFormatted: currency(commission),
            paymentMethod: b.paymentMethod, location: b.destination,
          }
        }))
      } catch (err) {
        console.error("Error fetching revenue bookings:", err)
      }
    }

    void stayeaApi.getReconciliationReceipts().then(setReceipts).catch(() => setReceiptError(true))
    fetchRevenueData()
  }, [revenueRevision])

  // Dynamic categories from real orders
  const dynamicCategoryData: RevenueCategorySlice[] = useMemo(() => {
    if (ordersList.length === 0) return []
    const counts: Record<string, number> = {}
    let total = 0
    ordersList.forEach((order) => {
      const cat = order.category || "Dịch vụ"
      const val = order.totalAmount || 0
      counts[cat] = (counts[cat] || 0) + val
      total += val
    })
    const palette = ["#007a48", "#10b981", "#f59e0b", "#0284c7", "#8b5cf6", "#64748b"]
    return Object.entries(counts).map(([name, val], idx) => ({
      id: `cat-${idx}`,
      name,
      percentage: total > 0 ? Math.round((val / total) * 100) : 0,
      valueFormatted: new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(val),
      color: palette[idx % palette.length]!,
    }))
  }, [ordersList])

  // Dynamic payment methods from real orders
  const dynamicPaymentMethods: PaymentMethodItem[] = useMemo(() => {
    if (ordersList.length === 0) return []
    const counts: Record<string, number> = {}
    let total = 0
    ordersList.forEach((order) => {
      const method = order.paymentMethod === "checkin" ? "Trực tiếp với đối tác" : order.paymentMethod || "Chưa xác định"
      const val = order.totalAmount || 0
      counts[method] = (counts[method] || 0) + val
      total += val
    })
    return Object.entries(counts).map(([name, val], idx) => ({
      id: `pm-${idx}`,
      name,
      percentage: total > 0 ? Math.round((val / total) * 100) : 0,
      amountFormatted: new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(val),
      icon: "transfer",
    }))
  }, [ordersList])

  // Dynamic locations from real orders
  const dynamicLocations: LocationRevenueItem[] = useMemo(() => {
    if (ordersList.length === 0) return []
    const counts: Record<string, number> = {}
    let total = 0
    ordersList.forEach((order) => {
      const loc = order.location || "Chưa xác định"
      const val = order.totalAmount || 0
      counts[loc] = (counts[loc] || 0) + val
      total += val
    })
    return Object.entries(counts).map(([city, val], idx) => ({
      id: `loc-${idx}`,
      rank: idx + 1,
      city,
      revenueFormatted: new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(val),
      percentage: total > 0 ? Math.round((val / total) * 100) : 0,
      imageUrl: "/phu-quoc/hero-phu-quoc.jpg",
    }))
  }, [ordersList])

  const totalRevenueFormatted = revenueKpis.find((k) => k.id === "total-revenue")?.value || "0 ₫"

  const downloadOrders = (orders: RevenueOrderItem[]) => {
    const safeCell = (raw: unknown) => {
      let s = String(raw ?? "")
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
      return `"${s.replaceAll('"', '""')}"`
    }
    const header = ["Mã đơn", "Giá trị đơn", "Trạng thái", "Hoa hồng đã ghi nhận (VND)"]
    const rows = orders.map(o => [o.orderCode, o.totalFormatted, o.statusLabel, String(o.commissionAmount)])
    const csv = [header, ...rows].map(row => row.map(safeCell).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }))
    const link = document.createElement("a")
    link.href = url
    link.download = "stayea-doi-soat.csv"
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleOrderAction = (order: RevenueOrderItem, action: string) => {
    if (action === "view") {
      toast.info(`Chi tiết đơn hàng: ${order.orderCode}`, {
        description: `${order.title} • Khách hàng: ${order.customerName} • Tổng tiền: ${order.totalFormatted}`,
      })
    } else if (action === "invoice") {
      downloadOrders([order])
    } else if (action === "refund") {
      window.location.assign("/stayea/bookings")
    }
  }

  const handleResolveReceipt = async (
    id: string,
    resolution: "refunded" | "applied" | "dismissed"
  ) => {
    const label =
      resolution === "refunded"
        ? "đánh dấu ĐÃ HOÀN TIỀN và đóng mục đối soát"
        : resolution === "applied"
          ? "ÁP DỤNG THANH TOÁN và xác nhận đơn"
          : "đánh dấu ĐÃ XỬ LÝ và đóng mục đối soát"
    if (typeof window !== "undefined" && !window.confirm(`Xác nhận ${label} cho giao dịch này?`)) {
      return
    }
    setResolvingReceiptId(id)
    try {
      const res = await stayeaApi.resolveReconciliationReceipt(id, { resolution })
      if (!res.ok) {
        toast.error(res.error || "Không thể đóng mục đối soát.")
        return
      }
      setReceipts((prev) => (prev ? prev.filter((item) => item.id !== id) : prev))
      toast.success(
        resolution === "refunded"
          ? "Đã đánh dấu hoàn tiền và đóng mục đối soát."
          : "Đã đánh dấu xử lý xong mục đối soát."
      )
    } finally {
      setResolvingReceiptId(null)
    }
  }

  const handleQuickAction = (actionId: string) => {
    if (actionId === "action-export") {
      downloadOrders(ordersList)
    } else if (actionId === "action-reconcile") {
      document.getElementById("bank-reconciliation")?.scrollIntoView({ behavior: "smooth" })
    } else if (actionId === "action-refund") {
      window.location.assign("/stayea/bookings")
    } else if (actionId === "action-payment-settings") {
      toast.info("Cài đặt phương thức thanh toán", {
        description: "Cấu hình cổng thanh toán Ví Stayea, Thẻ tín dụng và QR MoMo/ZaloPay.",
      })
    } else if (actionId === "action-schedule") {
      toast.info("Lịch thanh toán định kỳ", {
        description: "Kỳ thanh toán tiếp theo vào ngày 25/08/2024 cho các đối tác hạng Kim Cương.",
      })
    }
  }

  return (
    <div className="min-h-screen bg-[#f8faf9] flex flex-col font-sans text-slate-800 antialiased selection:bg-emerald-100 selection:text-emerald-900">
      {/* 1. Header with exact search placeholder */}
      <StayeaAdminHeader
        searchPlaceholder="Tìm kiếm tour, trải nghiệm, địa điểm, đối tác..."
        onNavigateLanding={onNavigateLanding}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onSearch={(query) => {
          if (query.trim()) {
            toast.info(`Tìm kiếm: "${query}"`, {
              description: "Đang lọc dữ liệu giao dịch và đơn hàng...",
            })
          }
        }}
      />

      {/* 2. Main Body */}
      <div className="flex-1 flex overflow-hidden min-w-0">
        {/* Left Sidebar */}
        <div className={`${sidebarOpen ? "block" : "hidden"} lg:block`}>
          <StayeaAdminSidebar
            activeTab="doanh-thu-thanh-toan"
            promoTitle="Phú Quốc"
            promoSubtitle="Trải nghiệm vạn điều thú vị"
            promoButtonText="Khám phá ngay"
            onSelectTab={(tabId) => {
              if (onNavigateTab) {
                onNavigateTab(tabId)
              }
            }}
            onExplorePhuQuoc={() => {
              window.location.hash = "phu-quoc"
              onNavigateLanding?.()
            }}
          />
        </div>

        {/* Scrollable Main Content */}
        <main id="main-content" className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden px-4 sm:px-6 lg:px-7 py-6">
          {/* Main 2-column Grid: Left Main (8.5 cols / ~72%) + Right Sidebar (3.5 cols / ~28%) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Left Column: Title Row + Filter Bar + 4 KPI Cards + Dual Charts + Table */}
            <div className="xl:col-span-9 space-y-4 sm:space-y-5">
              {/* Top Page Header Title & Action Button */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Doanh thu & Thanh toán
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Doanh thu và hoa hồng trong 30 ngày gần nhất. Danh sách bên dưới hiển thị các đơn gần đây.
                  </p>
                </div>

                {/* Primary Action Button: Xuất báo cáo */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <LiveStatusPill status={realtimeStatus} />
                  <button
                    type="button"
                    onClick={() => downloadOrders(ordersList)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#007a48] hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer w-fit shrink-0"
                  >
                    <Download className="w-4 h-4 stroke-[2.2]" />
                    <span>Xuất danh sách đơn (CSV)</span>
                  </button>
                </div>
              </div>

              {/* KPI Cards Row (4 cards in a row) */}
              <RevenueKpiCards stats={revenueKpis} />

              {/* Dual Charts (Revenue over time + Revenue by category) */}
              <RevenueCharts
                timelineData={realTimeline}
                categoryData={dynamicCategoryData}
                totalRevenueFormatted={totalRevenueFormatted}
                onViewCategoryDetails={() => {
                  toast.info("Chi tiết doanh thu theo loại hình", {
                    description: dynamicCategoryData.length > 0
                      ? `${dynamicCategoryData[0]?.name} hiện đang dẫn đầu với ${dynamicCategoryData[0]?.percentage}% tổng doanh số.`
                      : "Chưa có dữ liệu giao dịch phát sinh.",
                  })
                }}
              />

              <section id="bank-reconciliation" className="rounded-2xl border bg-white p-4">
                <h2 className="font-semibold">Chuyển khoản cần đối soát</h2>
                <p className="text-sm text-slate-600">Tối đa 100 giao dịch gần nhất có mã đơn khớp nhưng sai số tiền, đến muộn hoặc thanh toán trùng.</p>
                {receipts?.length ? (
                  <ul className="mt-2 divide-y text-sm">
                    {receipts.map((r) => (
                      <li key={r.id || r.reference} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <strong>{r.bookingCode}</strong> · {new Date(r.receivedAt).toLocaleString("vi-VN")} · Mã ngân hàng {r.reference}
                          <br />
                          Đã nhận {Number(r.amount).toLocaleString("vi-VN")} ₫ · Giá trị đơn {Number(r.expected).toLocaleString("vi-VN")} ₫
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={resolvingReceiptId === r.id}
                            onClick={() => handleResolveReceipt(r.id, "refunded")}
                            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                          >
                            Đã hoàn tiền
                          </button>
                          <button
                            type="button"
                            disabled={resolvingReceiptId === r.id}
                            onClick={() => handleResolveReceipt(r.id, "dismissed")}
                            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                          >
                            Đã xử lý
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm">{receiptError ? "Không thể tải dữ liệu đối soát." : receipts ? "Chưa có giao dịch cần đối soát." : "Đang tải…"}</p>
                )}
              </section>
              {/* Orders & Settlement Data Table */}
              <RevenueOrdersTable
                orders={ordersList}
                onViewAll={() => {
                  window.location.assign("/stayea/bookings")
                }}
                onActionClick={handleOrderAction}
              />
            </div>

            {/* Right Column (Right Sidebar): Promo Banner + Payment Methods + Locations + Quick Actions */}
            <div className="xl:col-span-3">
              <RevenueRightSidebar
                paymentMethods={dynamicPaymentMethods}
                locations={dynamicLocations}
                quickActions={MOCK_QUICK_ACTIONS.filter(a => ["action-export", "action-reconcile", "action-refund"].includes(a.id))}
                onViewPaymentDetails={() => {
                  toast.info("Chi tiết phương thức thanh toán", {
                    description: dynamicPaymentMethods.length > 0
                      ? `${dynamicPaymentMethods[0]?.name} chiếm tỷ trọng cao nhất ${dynamicPaymentMethods[0]?.percentage}%.`
                      : "Chưa có giao dịch phát sinh qua cổng thanh toán.",
                  })
                }}
                onViewLocationDetails={() => {
                  toast.info("Chi tiết doanh thu theo địa phương", {
                    description: dynamicLocations.length > 0
                      ? `${dynamicLocations[0]?.city} đang đứng đầu doanh thu.`
                      : "Chưa có dữ liệu doanh thu theo địa phương.",
                  })
                }}
                onQuickAction={handleQuickAction}
                onPromoClick={() => {
                  toast.info("Chương trình Tăng doanh thu với trải nghiệm đặc sắc")
                }}
              />
            </div>
          </div>

          {/* Footer */}
          <StayeaAdminFooter />
        </main>
      </div>

    </div>
  )
}

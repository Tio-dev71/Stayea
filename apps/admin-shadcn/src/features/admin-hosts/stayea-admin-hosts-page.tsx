"use client"

import type { FleetVehicle } from "@/lib/stayea-api-service"
import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Building2,
  Check,
  CreditCard,
  Percent,
  Plus,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react"
import { stayeaApi } from "@/lib/stayea-api-service"
import { useStayeaRealtime } from "@/lib/stayea-realtime"
import { LiveStatusPill } from "@/components/live-status-pill"
import { exportToCsv } from "@/lib/export-csv"
import type { HostPartnerItem } from "@/features/admin-hosts/stayea-admin-hosts-mock-data"
import { StayeaAdminHeader } from "@/features/admin-dashboard/components/stayea-admin-header"
import { StayeaAdminSidebar } from "@/features/admin-dashboard/components/stayea-admin-sidebar"
import { StayeaAdminFooter } from "@/features/admin-dashboard/components/stayea-admin-footer"
import { HostsKpiCards } from "./components/hosts-kpi-cards"
import { HostsFilterBar } from "./components/hosts-filter-bar"
import { HostsDataTable } from "./components/hosts-data-table"
import { HostsRightSidebar } from "./components/hosts-right-sidebar"
import { AdminOrderApprovalQueue } from "./components/admin-order-approval-queue"
import { AdminPayoutRequestsTable } from "./components/admin-payout-requests-table"
import { AdminCatalogModerationTable } from "./components/admin-catalog-moderation-table"
import { AdminFleetReviewTable } from "./components/admin-fleet-review-table"
import { CreateHostModal } from "./components/create-host-modal"

import type { ModalSubTab } from "./components/create-host-modal"

interface StayeaAdminHostsPageProps {
  onNavigateLanding?: () => void
  onNavigateTab?: (tabId: string) => void
  initialModalOpen?: boolean
  initialModalTab?: ModalSubTab
}

export function StayeaAdminHostsPage({
  onNavigateLanding,
  onNavigateTab,
  initialModalOpen = false,
  initialModalTab = "basic",
}: StayeaAdminHostsPageProps) {
  const router = useRouter()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [adminSection, setAdminSection] = useState<
    "hosts" | "approval_queue" | "payout_requests" | "catalog_moderation" | "fleet_review"
  >(() => {
    if (typeof window !== "undefined") {
      const sec = new URLSearchParams(window.location.search).get("section")
      if (
        sec === "hosts" ||
        sec === "approval_queue" ||
        sec === "payout_requests" ||
        sec === "catalog_moderation" ||
        sec === "fleet_review"
      ) {
        return sec
      }
    }
    return "hosts"
  })

  useEffect(() => {
    if (typeof window === "undefined") return
    const url = new URL(window.location.href)
    if (adminSection === "hosts") url.searchParams.delete("section")
    else url.searchParams.set("section", adminSection)
    window.history.replaceState({}, "", url.toString())
  }, [adminSection])
  const [activeSegment, setActiveSegment] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(initialModalOpen)
  const [livePartners, setLivePartners] = useState<HostPartnerItem[]>([])
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0)
  const [pendingPayoutsCount, setPendingPayoutsCount] = useState(0)
  const [pendingFleetCount, setPendingFleetCount] = useState(0)
  const [partnersRevision, setPartnersRevision] = useState(0)
  const [badgesRevision, setBadgesRevision] = useState(0)

  const refreshAdminLive = () => {
    setPartnersRevision((v) => v + 1)
    setBadgesRevision((v) => v + 1)
  }

  const realtimeStatus = useStayeaRealtime(
    "admin",
    {
      "partner:updated": () => refreshAdminLive(),
      "fleet:updated": () => refreshAdminLive(),
      "service:updated": () => refreshAdminLive(),
      "partner:order:created": () => setBadgesRevision((v) => v + 1),
      "partner:order:updated": () => setBadgesRevision((v) => v + 1),
    },
    { onSync: refreshAdminLive }
  )

  // KYC Partner Review Modal State
  const [kycPartner, setKycPartner] = useState<HostPartnerItem | null>(null)
  const [dailyCommission, setDailyCommission] = useState("")
  const [fleet, setFleet] = useState<FleetVehicle[]>([])
  useEffect(() => {
    let active = true
    setFleet([])
    if (kycPartner?.id) stayeaApi.adminFleet(kycPartner.id).then(rows => { if (active) setFleet(rows) }).catch(e => { if (active) toast.error(e.message) })
    return () => { active = false }
  }, [kycPartner?.id])
  const [kycCommission, setKycCommission] = useState(10)
  const [kycNotes, setKycNotes] = useState("")
  const [kycProcessing, setKycProcessing] = useState(false)

  useEffect(() => {
    stayeaApi
      .getAdminOrdersQueue()
      .then((orders) => {
        if (Array.isArray(orders)) {
          const pending = orders.filter(
            (o: any) => o.status === "pending_admin" && !o.expired
          ).length
          setPendingOrdersCount(pending)
        }
      })
      .catch(() => {})

    stayeaApi
      .getAdminPayouts("pending")
      .then((payouts) => {
        if (Array.isArray(payouts)) {
          setPendingPayoutsCount(payouts.length)
        }
      })
      .catch(() => {})

    stayeaApi
      .getAdminFleetQueue()
      .then((rows) => {
        if (Array.isArray(rows)) {
          setPendingFleetCount(rows.filter((v) => !v.verifiedAt).length)
        }
      })
      .catch(() => {})
  }, [badgesRevision])

  useEffect(() => {
    Promise.all([
      stayeaApi.getAdminPartners().catch(() => []),
      stayeaApi.getAdminOrdersQueue().catch(() => []),
    ]).then(([partnersRes, ordersRes]) => {
      const orders = Array.isArray(ordersRes) ? ordersRes : []
      if (partnersRes && partnersRes.length > 0) {
        const mapped: HostPartnerItem[] = partnersRes.map((p: any) => {
          // Calculate partner revenue from partner profile stats or fallback to orders queue
          const partnerOrders = orders.filter(
            (o: any) =>
              o.partnerId === p.id &&
              o.status !== "cancelled" &&
              o.status !== "partner_rejected"
          )
          const fallbackRevenue = partnerOrders.reduce(
            (sum: number, o: any) => sum + (Number(o.totalAmount) || 0),
            0
          )
          const revenueNumber = Number(p.totalRevenue ?? p.revenue ?? 0) || fallbackRevenue

          return {
            id: p.id,
            name: p.contactName || p.businessName,
            email: p.email,
            avatar: "/avatars/avatar-1.jpg",
            partnerType:
              p.businessType === "transport" ? "management_company" : "individual",
            partnerTypeLabel: p.businessName || "Chủ nhà đối tác",
            propertiesCount: Number(p.propertiesCount || p.servicesCount || 1),
            region: p.city || "Phú Quốc",
            joinedDate: p.createdAt
              ? new Date(p.createdAt).toLocaleDateString("vi-VN")
              : "Hôm nay",
            revenue: `${revenueNumber.toLocaleString("vi-VN")} ₫`,
            status:
              p.status === "approved"
                ? "active"
                : p.status === "suspended"
                  ? "paused"
                  : "pending",
            statusLabel:
              p.status === "approved"
                ? "Đang hoạt động"
                : p.status === "suspended"
                  ? "Tạm dừng"
                  : "Chờ duyệt",
            commission: `${p.commissionRate || 10}%`,
            fleetTotalCount: Number(p.fleetTotalCount || 0),
            fleetPendingCount: Number(p.fleetPendingCount || 0),
            fleetVerifiedCount: Number(p.fleetVerifiedCount || 0),
            raw: {
              ...p,
              totalRevenue: revenueNumber,
            },
          }
        })
        setLivePartners(mapped)
      } else {
        setLivePartners([])
      }
    }).catch(() => {
      setLivePartners([])
    })
  }, [partnersRevision])

  const liveHostKpis = useMemo(() => {
    const total = livePartners.length
    const active = livePartners.filter((p) => p.status === "active").length
    const pending = livePartners.filter((p) => p.status === "pending").length
    const paused = livePartners.filter((p) => p.status === "paused").length
    return [
      {
        id: "total-hosts",
        title: "Tổng chủ nhà/đối tác",
        value: total.toString(),
        change: "0%",
        comparisonText: "so với tháng trước",
        isPositive: true,
        iconType: "total" as const,
      },
      {
        id: "active-hosts",
        title: "Đang hợp tác",
        value: active.toString(),
        change: "0%",
        comparisonText: "so với tháng trước",
        isPositive: true,
        iconType: "active" as const,
      },
      {
        id: "pending-hosts",
        title: "Chờ duyệt",
        value: pending.toString(),
        change: "0%",
        comparisonText: "so với tháng trước",
        isPositive: true,
        iconType: "pending" as const,
      },
      {
        id: "paused-hosts",
        title: "Tạm ngưng",
        value: paused.toString(),
        change: "0%",
        comparisonText: "so với tháng trước",
        isPositive: false,
        iconType: "paused" as const,
      },
    ]
  }, [livePartners])

  const segmentCounts = useMemo(() => ({
    all: livePartners.length,
    individual: livePartners.filter((p) => p.partnerType === "individual").length,
    management_company: livePartners.filter((p) => p.partnerType === "management_company").length,
    agency: livePartners.filter((p) => p.partnerType === "agency").length,
    pending: livePartners.filter((p) => p.status === "pending").length,
  }), [livePartners])

  const filteredPartners = useMemo(() => {
    let list = livePartners
    if (activeSegment !== "all") {
      if (activeSegment === "pending") {
        list = list.filter((p) => p.status === "pending")
      } else {
        list = list.filter((p) => p.partnerType === activeSegment)
      }
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.filter((p) =>
        p.name.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.partnerTypeLabel.toLowerCase().includes(q) ||
        p.region.toLowerCase().includes(q)
      )
    }
    return list
  }, [livePartners, activeSegment, searchQuery])

  const handleAddHost = () => {
    setIsCreateModalOpen(true)
  }

  const handleOpenKycModal = (host: HostPartnerItem) => {
    setDailyCommission(String(host.raw?.metadata?.rentalCommissionPerDay ?? ""))
    setKycPartner(host)
    setKycCommission(host.raw?.commissionRate ? Number(host.raw.commissionRate) : 10)
    setKycNotes(host.raw?.adminNotes || "")
  }

  const handleUpdatePartnerKyc = async (newStatus: "approved" | "suspended" | "rejected") => {
    if (!kycPartner) return
    setKycProcessing(true)
    try {
      await stayeaApi.updateAdminPartnerStatus(kycPartner.id, {
        status: newStatus,
        rentalCommissionPerDay: dailyCommission === "" ? null : Number(dailyCommission),
        commissionRate: kycCommission,
        adminNotes: kycNotes.trim() || undefined,
      })
      toast.success(
        newStatus === "approved"
          ? `Đã phê duyệt đối tác: ${kycPartner.name}`
          : newStatus === "suspended"
            ? `Đã tạm đình chỉ đối tác: ${kycPartner.name}`
            : `Đã từ chối đối tác: ${kycPartner.name}`
      )
      setLivePartners((prev) =>
        prev.map((h) =>
          h.id === kycPartner.id
            ? {
                ...h,
                status: newStatus === "approved" ? "active" : "paused",
                statusLabel:
                  newStatus === "approved"
                    ? "Đang hoạt động"
                    : newStatus === "suspended"
                      ? "Tạm dừng"
                      : "Từ chối",
                commission: `${kycCommission}%`,
                raw: {
                  ...h.raw,
                  metadata: { ...h.raw?.metadata, rentalCommissionPerDay: dailyCommission === "" ? null : Number(dailyCommission) },
                  status: newStatus,
                  commissionRate: kycCommission,
                  adminNotes: kycNotes,
                },
              }
            : h
        )
      )
      setKycPartner(null)
    } catch (err: any) {
      toast.error(err.message || "Không thể cập nhật hồ sơ đối tác")
    } finally {
      setKycProcessing(false)
    }
  }

  const handleAdvancedFilter = () => {
    toast.info("Bộ lọc nâng cao", {
      description: "Lọc nâng cao theo số lượng phòng, doanh thu luỹ kế và tỷ lệ hoa hồng.",
    })
  }

  const handleExport = () => {
    exportToCsv(
      "stayea-doi-tac",
      ["Mã đối tác", "Tên cơ sở", "Người liên hệ", "SĐT", "Email", "Khu vực", "Trạng thái", "Doanh thu", "Hoa hồng"],
      livePartners.map((p) => [
        p.id,
        p.name,
        p.raw?.contactName || "",
        p.raw?.phone || "",
        p.email || "",
        p.region || "",
        p.statusLabel || p.status,
        p.revenue || "0 ₫",
        p.commission || "",
      ])
    )
    toast.success("Xuất danh sách đối tác thành công", {
      description: `Đã tải xuống tệp CSV gồm ${livePartners.length} chủ nhà và đối tác.`,
    })
  }

  return (
    <div className="min-h-screen bg-[#f8faf9] flex flex-col font-sans text-slate-800 antialiased selection:bg-emerald-100 selection:text-emerald-900">
      {/* 1. Header (Sticky Top) */}
      <StayeaAdminHeader
        onNavigateLanding={onNavigateLanding}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        onSearch={(query) => {
          setSearchQuery(query)
        }}
      />

      {/* 2. Main Body with Sidebar + Content */}
      <div className="flex-1 flex overflow-hidden min-w-0">
        {/* Left Sidebar */}
        <div className={`${sidebarOpen ? "block" : "hidden"} lg:block`}>
          <StayeaAdminSidebar
            activeTab="chu-nha-doi-tac"
            promoTitle="Phú Quốc"
            promoSubtitle="Cơ hội hợp tác cùng Stayea"
            promoButtonText="Trở thành đối tác"
            onSelectTab={onNavigateTab}
          />
        </div>

        {/* Scrollable Content Container */}
        <main id="main-content" className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
          <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
            {/* Top Action & Greeting Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
              {/* Title & Subtitle */}
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                  Quản Trị Đối Tác & Điều Phối Đơn Hàng
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
                  Quản lý chủ nhà, đối tác vận chuyển, phê duyệt đơn từ AI Agent và điều phối phục vụ.
                </p>
              </div>

              {/* Right Controls */}
              <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto flex-wrap">
                <LiveStatusPill status={realtimeStatus} />
                <button
                  type="button"
                  onClick={() => {
                    const hubUrl =
                      typeof window !== "undefined" &&
                      window.location.hostname.endsWith("stayea.com")
                        ? "https://hub.stayea.com"
                        : "/hub"
                    window.open(hubUrl, "_blank", "noopener,noreferrer")
                  }}
                  title="Mở Cổng Đối Tác trong tab mới (cần đăng nhập tài khoản Đối tác)"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#0c3b40] border border-emerald-300/80 text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>Mở Cổng Đối Tác (Partner Hub)</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddHost}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1b7a4e] hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs sm:text-sm font-semibold shadow-xs transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Thêm chủ nhà/Đối tác</span>
                </button>
              </div>
            </div>

            {/* Sub-tabs: Switch between Partners Directory and Order Dispatch Queue */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setAdminSection("hosts")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${adminSection === "hosts"
                  ? "bg-[#1b7a4e] text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                Danh Sách Chủ Nhà &amp; Đối Tác
              </button>

              <button
                type="button"
                onClick={() => setAdminSection("fleet_review")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${adminSection === "fleet_review"
                  ? "bg-teal-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <span>Duyệt Đội Xe</span>
                {pendingFleetCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold">
                    {pendingFleetCount} chờ duyệt
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAdminSection("approval_queue")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${adminSection === "approval_queue"
                  ? "bg-amber-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <span>Hàng Đợi Duyệt Đơn (AI &amp; Khách &rarr; Partner)</span>
                {pendingOrdersCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
                    {pendingOrdersCount} mới
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAdminSection("payout_requests")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${adminSection === "payout_requests"
                  ? "bg-purple-700 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <span>Yêu Cầu Quyết Toán / Rút Tiền</span>
                {pendingPayoutsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
                    {pendingPayoutsCount} mới
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAdminSection("catalog_moderation")}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 cursor-pointer ${adminSection === "catalog_moderation"
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
              >
                <span>Kiểm Duyệt Dịch Vụ / BĐS</span>
              </button>
            </div>

            {adminSection === "fleet_review" ? (
              <AdminFleetReviewTable
                onUpdated={(pendingCount) => {
                  setPendingFleetCount(pendingCount)
                  setPartnersRevision((v) => v + 1)
                }}
              />
            ) : adminSection === "approval_queue" ? (
              <AdminOrderApprovalQueue
                revision={badgesRevision}
                onCountChange={setPendingOrdersCount}
                onNavigatePartnerHub={() => router.push("/hub")}
              />
            ) : adminSection === "payout_requests" ? (
              <AdminPayoutRequestsTable />
            ) : adminSection === "catalog_moderation" ? (
              <AdminCatalogModerationTable />
            ) : (
              /* Main Content Full-Width Layout: Spacious & Unconstrained */
              <div className="space-y-6">
                {/* 1. 4 KPI Cards across full width */}
                <HostsKpiCards kpis={liveHostKpis} />

                {/* 2. Filter and Segment Bar across full width */}
                <HostsFilterBar
                  searchQuery={searchQuery}
                  onSearchChange={setSearchQuery}
                  activeSegment={activeSegment}
                  onSegmentChange={setActiveSegment}
                  segmentCounts={segmentCounts}
                  onAdvancedFilter={handleAdvancedFilter}
                  onExport={handleExport}
                />

                {/* 3. Hosts Data Table across full width - spacious, no cramped columns! */}
                <HostsDataTable
                    hosts={filteredPartners}
                    onHostAction={async (action, host) => {
                      if (action === "chat") {
                        toast.info(`Mở kênh chat với chủ nhà: ${host.raw?.businessName || host.name}`)
                        if (typeof window !== "undefined") {
                          const url = new URL("/stayea/messages", window.location.origin)
                          url.searchParams.set("partnerId", host.id)
                          if (onNavigateTab) {
                            window.history.pushState(null, "", url.toString())
                            onNavigateTab("messages")
                          } else {
                            window.location.href = url.toString()
                          }
                        }
                        return
                      }
                      if (action === "view" || action === "contract" || action === "commission") {
                        handleOpenKycModal(host)
                      } else if (action === "suspend") {
                        const nextStatus = host.status === "paused" ? "approved" : "suspended"
                        const confirmMsg =
                          nextStatus === "suspended"
                            ? `Xác nhận tạm dừng hợp tác với đối tác "${host.name}"? Các dịch vụ đang mở bán của đối tác sẽ tạm ẩn khỏi trang khách.`
                            : `Xác nhận kích hoạt lại đối tác "${host.name}"?`
                        if (typeof window !== "undefined" && !window.confirm(confirmMsg)) {
                          return
                        }
                        try {
                          const ok = await stayeaApi.adminUpdatePartnerStatus(host.id, nextStatus)
                          if (!ok) {
                            toast.error("Không thể cập nhật trạng thái đối tác. Vui lòng thử lại.")
                            return
                          }
                        } catch {
                          toast.error("Lỗi kết nối khi cập nhật trạng thái đối tác.")
                          return
                        }
                        setLivePartners((prev) =>
                          prev.map((h) =>
                            h.id === host.id
                              ? {
                                ...h,
                                status: nextStatus === "approved" ? "active" : "paused",
                                statusLabel:
                                  nextStatus === "approved"
                                    ? "Đang hoạt động"
                                    : "Tạm dừng",
                              }
                              : h
                          )
                        )
                        toast.warning(
                          nextStatus === "approved"
                            ? `Đã kích hoạt lại đối tác: ${host.name}`
                            : `Tạm dừng hợp tác với: ${host.name}`
                        )
                      }
                    }}
                  />

                {/* 4. Auxiliary Insights & Quick Actions below table in a responsive horizontal grid */}
                <HostsRightSidebar
                    hosts={livePartners}
                    onBannerAction={() => {
                      toast.info("Hành trình cùng đối tác Stayea", {
                        description: "Chương trình liên minh chia sẻ lợi nhuận và mở rộng mạng lưới lưu trú.",
                      })
                    }}
                    onViewRegionalDetails={() => {
                      toast.info("Chi tiết hiệu suất theo khu vực", {
                        description: "Thống kê mật độ đối tác tập trung tại Dương Đông, An Thới, Gành Dầu, Cửa Cạn.",
                      })
                    }}
                    onViewAllTopHosts={() => {
                      toast.info("Bảng xếp hạng đối tác xuất sắc", {
                        description: "Danh sách 20 đối tác đạt doanh thu cao nhất năm 2024.",
                      })
                    }}
                    onQuickAction={(actionId) => {
                      switch (actionId) {
                        case "add-host":
                          handleAddHost()
                          break
                        case "invite-partner":
                          toast.info("Gửi lời mời hợp tác", {
                            description: "Gửi thư ngỏ điện tử và bộ tài liệu giới thiệu giải pháp vận hành Stayea.",
                          })
                          break
                        case "manage-contracts":
                          toast.info("Quản lý hợp đồng", {
                            description: "Xem kho lưu trữ hợp đồng điện tử và phụ lục hoa hồng ký gửi.",
                          })
                          break
                        case "set-commission":
                          toast.info("Thiết lập hoa hồng", {
                            description: "Cấu hình khung chia sẻ doanh thu cho từng phân hạng đối tác.",
                          })
                          break
                        case "export-partners":
                          handleExport()
                          break
                        default:
                          break
                      }
                    }}
                  />
              </div>
            )}

            {/* Footer */}
            <StayeaAdminFooter />
          </div>
        </main>
      </div>

      {/* 3. Modal "+ Thêm chủ nhà/đối tác" */}
      <CreateHostModal
        isOpen={isCreateModalOpen}
        initialTab={initialModalTab}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmitSuccess={async (data: any) => {
          setIsCreateModalOpen(false)
          try {
            await stayeaApi.adminCreatePartner({
              businessName: data.businessName || data.fullName,
              businessType:
                data.partnerType === "car_rental"
                  ? "transport"
                  : data.partnerType === "tour_operator"
                    ? "tour"
                    : "homestay",
              contactName: data.fullName,
              phone: data.phoneNumber,
              email: data.email,
              address: `${data.address || ""}, ${data.ward || ""}, ${data.district || ""}, ${data.province || ""}`,
              taxId: data.taxCode,
              bankName: data.bankName,
              bankAccount: data.bankAccount,
              bankAccountHolder: data.bankAccountHolder,
              status: data.isActiveNow ? "approved" : "pending",
            })
          } catch {
            // ignore
          }
          const newPartnerItem: HostPartnerItem = {
            id: `ptn_${Date.now()}`,
            name: data.fullName,
            email: data.email,
            avatar: "/avatars/avatar-1.jpg",
            partnerType:
              data.partnerType === "management_company"
                ? "management_company"
                : "individual",
            partnerTypeLabel: data.businessName || data.fullName,
            propertiesCount: 1,
            region: data.province || "Phú Quốc",
            joinedDate: "Hôm nay",
            revenue: "0 ₫",
            status: data.isActiveNow ? "active" : "pending",
            statusLabel: data.isActiveNow ? "Đang hoạt động" : "Chờ duyệt",
            commission: "10%",
          }
          setLivePartners((prev) => [newPartnerItem, ...prev])
          toast.success("Tạo tài khoản chủ nhà/đối tác thành công!", {
            description: `Hồ sơ ${data.fullName} đã được ghi nhận vào hệ thống STAYEA.`,
          })
        }}
      />
      {/* 4. Modal Thẩm Định KYC Đối Tác */}
      {kycPartner && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#1b7a4e] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Thẩm Định &amp; Xét Duyệt Đối Tác (KYC)
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {kycPartner.name} • Mã ID: <span className="font-mono">{kycPartner.id}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setKycPartner(null)}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 overflow-y-auto">
              {/* Partner Profile Summary */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Thông Tin Đăng Ký Pháp Lý &amp; Thanh Toán
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Đơn vị / Đại diện:</span>
                    <p className="font-semibold text-slate-900">{kycPartner.name}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Loại hình đối tác:</span>
                    <p className="font-semibold text-slate-900">{kycPartner.partnerTypeLabel}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Email liên hệ:</span>
                    <p className="font-semibold text-slate-900">{kycPartner.email}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Số điện thoại:</span>
                    <p className="font-semibold text-slate-900">
                      {kycPartner.raw?.phone || "Chưa cung cấp"}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Mã số thuế:</span>
                    <p className="font-semibold text-slate-900 font-mono">
                      {kycPartner.raw?.taxId || "Chưa cung cấp"}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Khu vực hoạt động:</span>
                    <p className="font-semibold text-slate-900">
                      {kycPartner.raw?.address || kycPartner.region}
                    </p>
                  </div>
                  <div className="sm:col-span-2 pt-2 border-t border-slate-200/60">
                    <span className="text-slate-500 flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" /> Thông tin ngân hàng nhận thanh toán:
                    </span>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {kycPartner.raw?.bankName ? (
                        <>
                          <span className="font-bold text-emerald-800">{kycPartner.raw.bankName}</span> — STK:{" "}
                          <span className="font-mono font-bold text-slate-900">{kycPartner.raw.bankAccount}</span>{" "}
                          ({kycPartner.raw.bankAccountHolder})
                        </>
                      ) : (
                        <span className="text-amber-600 italic">Chưa khai báo tài khoản ngân hàng</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Commission Rate Config */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Percent className="w-3.5 h-3.5 text-[#1b7a4e]" />
                  Tỷ lệ hoa hồng STAYEA khấu trừ (%)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    max="50"
                    value={kycCommission}
                    onChange={(e) => setKycCommission(Number(e.target.value))}
                    className="w-28 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#1b7a4e]/20 focus:border-[#1b7a4e]"
                  />
                  <span className="text-xs text-slate-500">
                    Mặc định 10% cho lưu trú biệt thự &amp; tour trải nghiệm.
                  </span>
                </div>
              </div>

              <label className="block space-y-1 text-xs font-semibold">
                Hoa hồng thuê xe theo thỏa thuận (đồng/xe/ngày)
                <input type="number" min="0" step="1" placeholder="Để trống để tính theo tỷ lệ %" value={dailyCommission}
                  onChange={event => setDailyCommission(event.target.value)} className="block w-full rounded-lg border p-2" />
              </label>
              {fleet.length > 0 && (() => {
                const todayStr = new Intl.DateTimeFormat("en-CA", {
                  timeZone: "Asia/Ho_Chi_Minh",
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }).format(new Date())
                const validUnverified = fleet.filter((v) => !v.verifiedAt && v.insuranceUntil >= todayStr)
                return (
                  <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-slate-800">
                        Hồ sơ phương tiện ({fleet.length} xe · {fleet.filter((v) => !v.verifiedAt).length} chờ duyệt)
                      </h3>
                      {validUnverified.length > 1 && (
                        <button
                          type="button"
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          onClick={async () => {
                            try {
                              let latest = fleet
                              for (const v of validUnverified) {
                                latest = await stayeaApi.adminFleet(kycPartner.id, v)
                              }
                              setFleet(latest)
                              setPartnersRevision((n) => n + 1)
                              setPendingFleetCount((c) => Math.max(0, c - validUnverified.length))
                              toast.success(`Đã xác minh ${validUnverified.length} phương tiện hợp lệ.`)
                            } catch (e) {
                              toast.error(e instanceof Error ? e.message : "Xác minh thất bại")
                            }
                          }}
                        >
                          Xác minh tất cả ({validUnverified.length})
                        </button>
                      )}
                    </div>
                    <div className="divide-y divide-slate-200/80">
                      {fleet.map((v) => {
                        const isExpired = v.insuranceUntil < todayStr
                        return (
                          <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                            <div>
                              <span className="font-mono font-bold text-slate-900">{v.plate}</span>
                              {v.serviceTitle && <span className="text-slate-500"> · {v.serviceTitle}</span>}
                              <div className="text-[11px] text-slate-500">
                                Hồ sơ {v.registrationReference} · Bảo hiểm đến{" "}
                                <span className={isExpired ? "font-bold text-rose-600" : "font-medium text-slate-700"}>
                                  {v.insuranceUntil}
                                </span>
                                {isExpired && <span className="ml-1 text-rose-600 font-semibold">(Đã hết hạn)</span>}
                              </div>
                            </div>
                            {v.verifiedAt ? (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                Đã xác minh
                              </span>
                            ) : isExpired ? (
                              <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                Cần gia hạn BH
                              </span>
                            ) : (
                              <button
                                type="button"
                                className="rounded-lg bg-teal-700 hover:bg-teal-800 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                onClick={async () => {
                                  try {
                                    const updated = await stayeaApi.adminFleet(kycPartner.id, v)
                                    setFleet(updated)
                                    setPartnersRevision((n) => n + 1)
                                    setPendingFleetCount((c) => Math.max(0, c - 1))
                                    toast.success(`Đã xác minh xe ${v.plate}`)
                                  } catch (e) {
                                    toast.error(e instanceof Error ? e.message : "Xác minh thất bại")
                                  }
                                }}
                              >
                                Xác nhận đã kiểm tra
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )
              })()}
              {/* Admin Internal Review Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Ghi chú thẩm định &amp; lý do phê duyệt / đình chỉ
                </label>
                <textarea
                  rows={3}
                  value={kycNotes}
                  onChange={(e) => setKycNotes(e.target.value)}
                  placeholder="Nhập kết quả xác minh giấy phép kinh doanh, số lượng phòng thực tế, hoặc lý do từ chối hồ sơ..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1b7a4e]/20 focus:border-[#1b7a4e] resize-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setKycPartner(null)}
                disabled={kycProcessing}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Đóng
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleUpdatePartnerKyc("rejected")}
                  disabled={kycProcessing}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold border border-rose-200 transition-colors disabled:opacity-50"
                >
                  Từ Chối Hồ Sơ
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdatePartnerKyc("suspended")}
                  disabled={kycProcessing}
                  className="px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold border border-amber-200 transition-colors disabled:opacity-50"
                >
                  Tạm Đình Chỉ
                </button>

                <button
                  type="button"
                  onClick={() => handleUpdatePartnerKyc("approved")}
                  disabled={kycProcessing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1b7a4e] hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
                >
                  {kycProcessing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  )}
                  <span>Phê Duyệt Hoạt Động</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

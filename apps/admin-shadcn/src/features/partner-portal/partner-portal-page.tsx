"use client"

import { hotline, supportEmail } from "@/lib/stayea-contact"
import { useState, useEffect } from "react"
import { toast } from "sonner"
import {
  AlertTriangle,
  ArrowRight,
  Building,
  CheckCircle2,
  Plus,
} from "lucide-react"

import { stayeaApi } from "@/lib/stayea-api-service"
import { useStayeaRealtime } from "@/lib/stayea-realtime"
import { clearAllAuth, getUser } from "@/lib/token"
import { PartnerHeader } from "./components/partner-header"
import { PartnerFleet } from "./components/partner-fleet"
import { PartnerInventoryCalendar } from "./components/partner-inventory-calendar"
import { PartnerKpiCards } from "./components/partner-kpi-cards"
import { PartnerOrdersManager } from "./components/partner-orders-manager"
import { PartnerPayoutSettings } from "./components/partner-payout-settings"
import { PartnerServicesManager } from "./components/partner-services-manager"
import { PartnerCreateProfileModal } from "./components/partner-create-profile-modal"
import { PartnerAdminChat } from "./components/partner-admin-chat"
import { PartnerBlogsManager } from "./components/partner-blogs-manager"
import { PartnerPmsManager } from "./components/partner-pms-manager"
import { PageTransition } from "@/components/animations/page-transition"
import type {
  PartnerOrderData,
  PartnerProfileData,
  PartnerServiceData,
} from "./types"

interface PartnerPortalPageProps {
  initialTab?: "overview" | "services" | "inventory" | "pms" | "orders" | "messages" | "blogs" | "settings"
  onNavigateHome?: () => void
  onLogout?: () => void
}

export function PartnerPortalPage({
  initialTab = "overview",
  onNavigateHome,
  onLogout,
}: PartnerPortalPageProps) {
  // Profiles State (pre-populated from localStorage so page loads instantly without flashing empty)
  const [profiles, setProfiles] = useState<PartnerProfileData[]>(() => {
    if (typeof window === "undefined") return []
    try {
      const cached = localStorage.getItem("stayea_cached_partner_profiles")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [currentProfile, setCurrentProfile] = useState<PartnerProfileData | null>(() => {
    if (typeof window === "undefined") return null
    try {
      const cachedActive = localStorage.getItem("stayea_cached_partner_profile")
      if (cachedActive) return JSON.parse(cachedActive)
      const cachedList = localStorage.getItem("stayea_cached_partner_profiles")
      if (cachedList) {
        const parsed = JSON.parse(cachedList)
        return parsed[0] || null
      }
    } catch { }
    return null
  })
  const [loading, setLoading] = useState(() => {
    if (typeof window === "undefined") return true
    try {
      return !localStorage.getItem("stayea_cached_partner_profile")
    } catch {
      return true
    }
  })
  const [isCreateProfileOpen, setIsCreateProfileOpen] = useState(false)

  // Tab State with URL param & localStorage persistence across F5 refreshes
  const [activeTab, setActiveTabState] = useState<
    "overview" | "services" | "inventory" | "pms" | "orders" | "messages" | "blogs" | "settings"
  >(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const tabParam = params.get("tab")
      if (tabParam && ["overview", "services", "inventory", "pms", "orders", "messages", "blogs", "settings"].includes(tabParam)) {
        return tabParam as any
      }
      const hash = window.location.hash.replace("#", "")
      if (hash && ["overview", "services", "inventory", "pms", "orders", "messages", "blogs", "settings"].includes(hash)) {
        return hash as any
      }
      const saved = localStorage.getItem("stayea_hub_active_tab")
      if (saved && ["overview", "services", "inventory", "pms", "orders", "messages", "blogs", "settings"].includes(saved)) {
        return saved as any
      }
    }
    return initialTab || "overview"
  })

  const setActiveTab = (
    tab: "overview" | "services" | "inventory" | "pms" | "orders" | "messages" | "blogs" | "settings"
  ) => {
    setActiveTabState(tab)
    if (typeof window !== "undefined") {
      localStorage.setItem("stayea_hub_active_tab", tab)
      const url = new URL(window.location.href)
      url.searchParams.set("tab", tab)
      window.history.replaceState(null, "", url.toString())
    }
  }

  // Services State (filtered to current partner)
  const [allServices, setAllServices] = useState<PartnerServiceData[]>([])
  const currentServices = currentProfile
    ? allServices.filter((s) => s.partnerId === currentProfile.id)
    : []

  // Orders State (filtered to current partner)
  const [allOrders, setAllOrders] = useState<PartnerOrderData[]>([])
  const [fleetRevision, setFleetRevision] = useState(0)
  const [profilesRevision, setProfilesRevision] = useState(0)
  const [servicesRevision, setServicesRevision] = useState(0)

  // 1. Load Partners
  useEffect(() => {
    let isMounted = true
    async function loadPartners() {
      try {
        const currentUser = getUser()
        const isAdmin = currentUser?.role === "ADMIN"
        const [myProfiles, selfPartner, adminPartners] = await Promise.all([
          stayeaApi.getMyPartnerProfiles().catch(() => []),
          stayeaApi.getPartnerProfile().catch(() => null),
          isAdmin ? stayeaApi.getAdminPartners().catch(() => []) : Promise.resolve([]),
        ])

        const list: any[] = []
        if (Array.isArray(myProfiles)) {
          for (const p of myProfiles) {
            if (p && p.id && typeof p.id === "string" && !list.some((item) => item.id === p.id)) {
              list.push(p)
            }
          }
        }
        if (selfPartner && selfPartner.id && typeof selfPartner.id === "string" && !list.some((item) => item.id === selfPartner.id)) {
          list.unshift(selfPartner)
        }
        if (Array.isArray(adminPartners)) {
          for (const p of adminPartners) {
            if (p && p.id && typeof p.id === "string" && !list.some((item) => item.id === p.id)) {
              list.push(p)
            }
          }
        }

        const mapped: PartnerProfileData[] = list
          .filter((p) => p && p.id && typeof p.id === "string")
          .map((p: any) => ({
            id: p.id,
            userId: p.userId || p.user_id || "",
            businessName: p.businessName || p.business_name || "Cơ sở đối tác",
            businessType: p.businessType || p.business_type || "homestay",
            contactName: p.contactName || p.contact_name || "Chủ cơ sở",
            phone: p.phone || "",
            email: p.email || "",
            address: p.address || "",
            city: p.city || "Phú Quốc",
            bankName: p.bankName || p.bank_name || "",
            bankAccount: p.bankAccount || p.bank_account || "",
            bankAccountHolder: p.bankAccountHolder || p.bank_account_holder || "",
            status: p.status || "approved",
            commissionRate: p.commissionRate ? String(p.commissionRate) : "10.00",
            rating: p.rating ? String(p.rating) : "0.00",
            totalOrders: Number(p.totalOrders || p.total_orders || 0),
          }))

        if (isMounted) {
          if (mapped.length > 0) {
            setProfiles(mapped)
            try {
              localStorage.setItem("stayea_cached_partner_profiles", JSON.stringify(mapped))
            } catch { }

            const activeId = typeof window !== "undefined" ? localStorage.getItem("stayea_active_partner_id") : null
            const found =
              (activeId ? mapped.find((p) => p.id === activeId) : null) ||
              (selfPartner?.id ? mapped.find((p) => p.id === selfPartner.id) : null) ||
              mapped[0]

            if (found) {
              setCurrentProfile(found)
              try {
                localStorage.setItem("stayea_cached_partner_profile", JSON.stringify(found))
                localStorage.setItem("stayea_active_partner_id", found.id)
              } catch { }
            }
          }
          setLoading(false)
        }
      } catch {
        if (isMounted) {
          setLoading(false)
        }
      }
    }
    loadPartners()
    return () => {
      isMounted = false
    }
  }, [profilesRevision])

  // 2. Load Services for current partner
  useEffect(() => {
    if (!currentProfile) {
      setAllServices([])
      return
    }
    let stale = false
    stayeaApi
      .getPartnerServices(currentProfile.id)
      .then((raw) => {
        if (!stale) {
          const mapped: PartnerServiceData[] = raw.map((s: any) => ({
            id: s.id,
            partnerId: s.partnerId || s.partner_id || currentProfile.id,
            serviceType: s.serviceType || s.service_type || "stay",
            title: s.title || "Dịch vụ",
            description: s.description || "",
            location: s.location || "Phú Quốc",
            price: String(s.price || 0),
            originalPrice: s.originalPrice ? String(s.originalPrice) : null,
            unit: s.unit || "đêm",
            images: Array.isArray(s.images) && s.images.length > 0 ? s.images : ["/about/hero-phuquoc.jpg"],
            attributes: s.attributes || {},
            status: s.status || "active",
          }))
          setAllServices(mapped)
        }
      })
      .catch(() => {
        if (!stale) toast.error("Không tải được danh sách dịch vụ. Vui lòng tải lại trang.")
      })
    return () => { stale = true }
  }, [currentProfile?.id, servicesRevision])

  // 3. Load Orders for current partner
  const loadPartnerOrders = (partnerId: string) => {
    stayeaApi
      .getPartnerOrders({ partnerId })
      .then((live) => {
        if (Array.isArray(live)) {
          const mapped: PartnerOrderData[] = live.map((o: any) => ({
            id: o.id,
            orderCode: o.orderCode,
            partnerId: o.partnerId,
            serviceId: o.serviceId,
            customerName: o.customerName,
            customerPhone: o.customerPhone,
            customerEmail: o.customerEmail,
            serviceTitle: o.serviceTitle,
            serviceType: o.serviceType,
            startDate: o.startDate,
            endDate: o.endDate,
            quantity: o.quantity || 1,
            unitPrice: o.unitPrice,
            totalAmount: o.totalAmount,
            commissionAmount: o.commissionAmount || "0",
            partnerPayoutAmount:
              o.partnerPayoutAmount || String(Number(o.totalAmount || 0) * 0.9),
            status: o.status,
            adminNotes: o.adminNotes,
            partnerNotes: o.partnerNotes,
            customerNote: o.customerNote || o.details?.contactInfo?.note || null,
            propertyName: o.propertyName || o.serviceTitle,
            facilityName: o.facilityName || currentProfile?.businessName || "",
            propertyLocation: o.propertyLocation || currentProfile?.address || "Phú Quốc",
            roomType: o.roomType || o.serviceTitle,
            nightCount: o.nightCount || null,
            guestCount: o.guestCount || o.quantity || 1,
            roomAttributes: o.roomAttributes || null,
            serviceImages: o.serviceImages || null,
            source: o.source,
            createdAt: o.createdAt,
          }))
          setAllOrders(mapped)
        }
      })
      .catch(() => {
        setAllOrders([])
      })
  }

  useEffect(() => {
    if (!currentProfile) {
      setAllOrders([])
      return
    }
    loadPartnerOrders(currentProfile.id)
  }, [currentProfile?.id])

  // Realtime zero-F5 sync for Partner Hub (orders, profile approval, services, fleet & calendar)
  useStayeaRealtime(
    currentProfile ? `partner:${currentProfile.id}` : null,
    {
      "partner:order:created": (data) => {
        if (currentProfile) {
          loadPartnerOrders(currentProfile.id)
        }
        toast.info(
          `🔔 Đơn đặt mới: ${data?.bookingCode || "STA-..."}`,
          {
            description: `Khách: ${data?.customerName || "Khách hàng"} • ${data?.serviceTitle || "Dịch vụ"} (${Number(data?.totalAmount || 0).toLocaleString("vi-VN")} VND)`,
            duration: 8000,
          }
        )
      },
      "partner:order:updated": () => {
        if (currentProfile) {
          loadPartnerOrders(currentProfile.id)
        }
      },
      "pms:reservation:created": () => {
        if (currentProfile) {
          loadPartnerOrders(currentProfile.id)
        }
      },
      "partner:updated": (data) => {
        setProfilesRevision((v) => v + 1)
        if (data?.status === "approved") {
          toast.success("Hồ sơ đối tác của bạn vừa được Admin phê duyệt! Bạn có thể bật mở bán dịch vụ ngay.")
        }
      },
      "service:updated": () => {
        setServicesRevision((v) => v + 1)
      },
      "fleet:updated": (data) => {
        setFleetRevision((v) => v + 1)
        if (data?.action === "verified") {
          toast.success(`Biển số ${data.plate || ""} vừa được Admin xác minh — lịch mở bán đã tự cập nhật!`)
        }
      },
      "inventory:updated": () => {
        setFleetRevision((v) => v + 1)
      },
    },
    {
      onSync: () => {
        setProfilesRevision((v) => v + 1)
        setServicesRevision((v) => v + 1)
        setFleetRevision((v) => v + 1)
        if (currentProfile) {
          loadPartnerOrders(currentProfile.id)
        }
      },
    }
  )

  const currentOrders = currentProfile
    ? allOrders.filter((o) => o.partnerId === currentProfile.id)
    : []

  const pendingOrdersCount = currentOrders.filter(
    (o) => o.status === "sent_to_partner"
  ).length

  // Quick Action: Accept Order (with optional driver/concierge dispatch assignment)
  const handleAcceptOrder = async (
    orderId: string,
    payload?: { note?: string; driverName?: string; driverPhone?: string; vehiclePlate?: string }
  ) => {
    if (!currentProfile) return
    try {
      const saved = await stayeaApi.partnerRespondOrder(
        orderId,
        "accept",
        payload?.note,
        currentProfile.id,
        payload
      )
      if (!saved) {
        toast.error("Không thể xác nhận đơn hàng.")
        return
      }
      const driverSummary =
        payload?.driverName || payload?.driverPhone || payload?.vehiclePlate
          ? `Tài xế/Nhân viên: ${payload.driverName || "Đang cập nhật"}${payload.driverPhone ? ` (${payload.driverPhone})` : ""}${payload.vehiclePlate ? ` · Biển số: ${payload.vehiclePlate}` : ""}`
          : null
      const noteText =
        [payload?.note, driverSummary].filter(Boolean).join(" | ") ||
        "Đối tác đã tiếp nhận đơn và sẵn sàng phục vụ."

      setAllOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: "partner_accepted",
                partnerNotes: noteText,
              }
            : o
        )
      )
      toast.success("Tiếp nhận đơn thành công! Đơn đã chuyển sang mục 'Đang phục vụ'.")
    } catch {
      toast.error("Không thể xác nhận đơn hàng.")
    }
  }

  // Quick Action: Reject Order
  const handleRejectOrder = async (orderId: string, reason: string) => {
    if (!currentProfile) return
    try {
      const saved = await stayeaApi.partnerRespondOrder(
        orderId,
        "reject",
        reason,
        currentProfile.id
      )
      if (!saved) {
        toast.error("Không thể từ chối đơn hàng.")
        return
      }
      setAllOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? { ...o, status: "partner_rejected", rejectionReason: reason }
            : o
        )
      )
      toast.info("Đã từ chối đơn hàng và báo lại Admin điều phối.")
    } catch {
      toast.error("Không thể từ chối đơn hàng.")
    }
  }

  // Quick Action: Add Service
  const handleAddService = async (
    newServiceData: Omit<PartnerServiceData, "id" | "partnerId">
  ) => {
    try {
      const created = await stayeaApi.createPartnerService({
        ...newServiceData,
        partnerId: currentProfile?.id,
        price: Number(newServiceData.price),
        originalPrice: newServiceData.originalPrice ? Number(newServiceData.originalPrice) : undefined,
      })
      if (!created) {
        toast.error("Không thể tạo dịch vụ. Vui lòng kiểm tra lại thông tin.")
        return
      }
      toast.success("Đã đăng bán dịch vụ thành công!")
      if (!currentProfile && created.partnerId) {
        const refreshed = await stayeaApi.getPartnerProfile()
        if (refreshed) {
          setCurrentProfile(refreshed)
          setProfiles((prev) => [refreshed, ...prev.filter((p) => p.id !== refreshed.id)])
        }
      }
      setAllServices((prev) => [
        {
          ...newServiceData,
          ...created,
          partnerId: created.partnerId || currentProfile?.id || "",
        },
        ...prev,
      ])
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khi đăng bán dịch vụ.")
    }
  }

  // Toggle Service Status
  const handleToggleServiceStatus = async (serviceId: string) => {
    const service = allServices.find((item) => item.id === serviceId)
    if (!service) return
    const status = service.status === "active" ? "inactive" : "active"
    const res = await stayeaApi.updatePartnerService(
      serviceId,
      { status },
      currentProfile?.id || service.partnerId
    )
    if (!res.ok) {
      toast.error(res.error || "Không thể cập nhật trạng thái dịch vụ.")
      return
    }
    setAllServices((prev) =>
      prev.map((s) =>
        s.id === serviceId
          ? { ...s, status }
          : s
      )
    )
    toast.success(status === "active" ? "Đã bật mở bán dịch vụ." : "Đã tạm dừng dịch vụ.")
  }

  // Delete Service
  const handleDeleteService = async (serviceId: string) => {
    const service = allServices.find((item) => item.id === serviceId)
    const res = await stayeaApi.deletePartnerService(
      serviceId,
      currentProfile?.id || service?.partnerId
    )
    if (!res.ok) {
      toast.error(res.error || "Không thể xóa dịch vụ.")
      return
    }
    setAllServices((prev) => prev.filter((s) => s.id !== serviceId))
    setServicesRevision((v) => v + 1)
    toast.success("Đã gỡ dịch vụ khỏi danh sách và ngừng nhận đặt mới.")
  }

  // Update Service Details (Capacity, Images, Rich Description, etc.)
  const handleUpdateService = async (
    serviceId: string,
    updatedData: Partial<PartnerServiceData>
  ): Promise<boolean> => {
    try {
      const service = allServices.find((item) => item.id === serviceId)
      const res = await stayeaApi.updatePartnerService(
        serviceId,
        {
          ...updatedData,
          price: updatedData.price ? Number(updatedData.price) : undefined,
          originalPrice: updatedData.originalPrice ? Number(updatedData.originalPrice) : undefined,
        },
        currentProfile?.id || service?.partnerId
      )
      if (!res.ok) {
        toast.error(res.error || "Không thể cập nhật dịch vụ.")
        return false
      }
      toast.success("Đã cập nhật dịch vụ thành công!")
      setAllServices((prev) =>
        prev.map((s) => (s.id === serviceId ? { ...s, ...updatedData } : s))
      )
      return true
    } catch (err: any) {
      toast.error(err?.message || "Lỗi khi cập nhật dịch vụ.")
      return false
    }
  }

  // Update Profile
  const handleUpdateProfile = async (updated: Partial<PartnerProfileData>): Promise<boolean> => {
    const saved = await stayeaApi.updatePartnerProfile(updated as Record<string, unknown>)
    if (!saved) {
      toast.error("Không thể lưu thông tin đối tác.")
      return false
    }
    setCurrentProfile((prev) => {
      const next = prev ? { ...prev, ...updated, ...saved } : null
      if (next) {
        try {
          localStorage.setItem("stayea_cached_partner_profile", JSON.stringify(next))
        } catch { }
      }
      return next
    })
    return true
  }

  // Handle Select Profile / Branch Switch
  const handleSelectProfile = (profile: PartnerProfileData) => {
    setCurrentProfile(profile)
    try {
      localStorage.setItem("stayea_cached_partner_profile", JSON.stringify(profile))
      localStorage.setItem("stayea_active_partner_id", profile.id)
    } catch { }
  }

  // Handle Partner Created
  const handlePartnerCreated = (newProfile: PartnerProfileData) => {
    setProfiles((prev) => {
      const next = [newProfile, ...prev.filter((p) => p.id !== newProfile.id)]
      try {
        localStorage.setItem("stayea_cached_partner_profiles", JSON.stringify(next))
      } catch { }
      return next
    })
    setCurrentProfile(newProfile)
    try {
      localStorage.setItem("stayea_cached_partner_profile", JSON.stringify(newProfile))
      localStorage.setItem("stayea_active_partner_id", newProfile.id)
    } catch { }
  }

  const handleLogout = async () => {
    if (onLogout) {
      onLogout()
      return
    }
    try {
      await stayeaApi.logout()
    } catch { }
    try {
      localStorage.removeItem("stayea_cached_partner_profiles")
      localStorage.removeItem("stayea_cached_partner_profile")
      localStorage.removeItem("stayea_active_partner_id")
    } catch { }
    clearAllAuth()
    window.location.href = "/login"
  }

  const handleNavigateHome = () => {
    if (onNavigateHome) {
      onNavigateHome()
      return
    }
    window.open("https://stayea.com", "_blank", "noopener,noreferrer")
  }

  return (
    <div className="min-h-screen bg-slate-50/60 text-slate-900 flex flex-col font-sans selection:bg-emerald-100 selection:text-emerald-900">
      {/* 1. Header */}
      <PartnerHeader
        currentProfile={currentProfile}
        profiles={profiles}
        onSelectProfile={handleSelectProfile}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        pendingOrdersCount={pendingOrdersCount}
        onNavigateHome={handleNavigateHome}
        onLogout={handleLogout}
        onAddPartner={() => setIsCreateProfileOpen(true)}
      />

      {/* 2. Main Portal Body */}
      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {loading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500 font-medium">Đang tải dữ liệu đối tác STAYEA…</p>
          </div>
        ) : !currentProfile ? (
          /* Empty State: No partners registered yet */
          <div className="max-w-2xl mx-auto py-16 text-center space-y-6 bg-white border border-slate-200 rounded-3xl p-8 shadow-xs">
            <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto text-emerald-700 shadow-xs">
              <Building className="w-10 h-10" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                Chưa có cơ sở đối tác nào trong hệ thống
              </h2>
              <p className="text-sm text-slate-500 max-w-lg mx-auto leading-relaxed">
                Cổng điều phối Partner Hub hiện chưa ghi nhận hồ sơ đối tác nào. Bạn có thể bấm tạo đối tác mới bên dưới để bắt đầu kinh doanh trên STAYEA.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsCreateProfileOpen(true)}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm Cơ Sở Đối Tác Mới</span>
              </button>
            </div>
          </div>
        ) : (
          <PageTransition transitionKey={activeTab}>
            {/* TAB 1: OVERVIEW */}
            {activeTab === "overview" && (
              <div className="space-y-8">
                {/* Greeting & Quick Action Banner */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-900 border border-emerald-700/30 p-6 sm:p-8 shadow-md text-white">
                  <div className="relative z-10 max-w-2xl">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-emerald-200 text-xs font-semibold mb-3">
                      <Building className="w-3.5 h-3.5" />
                      <span>Cổng Quản Trị Đối Tác STAYEA</span>
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                      Xin chào, {currentProfile.contactName}!
                    </h1>
                    <p className="text-sm text-emerald-100/90 mt-2 leading-relaxed">
                      Cơ sở: <strong className="text-white font-semibold">{currentProfile.businessName}</strong>.
                      Hệ thống STAYEA đang đồng bộ thông tin dịch vụ, phòng nghỉ và tiếp nhận các yêu cầu từ du khách Phú Quốc tới bạn.
                    </p>

                    <div className="mt-6 flex items-center gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setActiveTab("orders")}
                        className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-emerald-950 text-xs font-bold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <span>Xem Đơn Hàng</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("services")}
                        className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-semibold backdrop-blur-md transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Thêm Dịch Vụ Mới</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("pms")}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600/60 hover:bg-emerald-600 text-white border border-emerald-400/30 text-xs font-semibold backdrop-blur-md transition-all flex items-center gap-2 cursor-pointer"
                      >
                        <Building className="w-4 h-4" />
                        <span>Sơ Đồ Phòng PMS</span>
                      </button>
                    </div>
                  </div>

                  {/* Decorative Glow */}
                  <div className="absolute right-0 top-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
                </div>

                {/* KPI Cards */}
                <PartnerKpiCards
                  profile={currentProfile}
                  services={currentServices}
                  orders={currentOrders}
                  onViewOrders={() => setActiveTab("orders")}
                  onViewServices={() => setActiveTab("services")}
                />

                {/* Urgent Orders Preview (If any order needs confirmation) */}
                {pendingOrdersCount > 0 && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-6 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5 text-rose-800">
                        <AlertTriangle className="w-5 h-5 text-rose-600 animate-pulse" />
                        <h3 className="font-bold text-base text-rose-950">
                          Đơn Đặt Mới Cần Bạn Xác Nhận Nhận Khách ({pendingOrdersCount})
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab("orders")}
                        className="text-xs text-rose-700 hover:underline font-semibold cursor-pointer"
                      >
                        Xem tất cả đơn &rarr;
                      </button>
                    </div>

                    <div className="space-y-3">
                      {currentOrders
                        .filter((o) => o.status === "sent_to_partner")
                        .map((o) => (
                          <div
                            key={o.id}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-white border border-rose-100 shadow-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  {o.orderCode}
                                </span>
                                <span className="text-xs text-emerald-700 font-semibold">
                                  {o.serviceTitle}
                                </span>
                                {o.source === "ai_agent" && (
                                  <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                    Đặt trực tuyến
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-600 mt-1">
                                Khách: <strong className="text-slate-900">{o.customerName}</strong> ({o.customerPhone}) • Ngày: {o.startDate} {o.endDate ? `→ ${o.endDate}` : ""}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleAcceptOrder(o.id)}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Xác Nhận Nhận Đơn</span>
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Active Services Quick Grid */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                      <span>Dịch vụ của bạn ({currentServices.length})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("services")}
                      className="text-xs text-emerald-700 hover:underline font-semibold cursor-pointer"
                    >
                      Quản lý đầy đủ &rarr;
                    </button>
                  </div>

                  {currentServices.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200 shadow-xs">
                      <p className="text-xs text-slate-500">
                        Cơ sở này chưa có dịch vụ nào đang mở bán.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("services")}
                        className="mt-3 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Thêm dịch vụ ngay</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {currentServices.map((service) => (
                        <div
                          key={service.id}
                          className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between p-4 shadow-xs hover:shadow-md transition-shadow"
                        >
                          <div className="flex gap-3.5">
                            <img
                              src={service.images[0]}
                              alt={service.title}
                              className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-100"
                            />
                            <div className="flex-1 truncate">
                              <h4 className="font-bold text-slate-900 text-xs truncate">
                                {service.title}
                              </h4>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {service.location}
                              </p>
                              <div className="text-emerald-700 font-extrabold text-sm mt-2">
                                {Number.parseInt(service.price).toLocaleString("vi-VN")} ₫
                                <span className="text-[10px] text-slate-500 font-normal">
                                  /{service.unit}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: SERVICES MANAGER */}
            {activeTab === "services" && (
              <PartnerServicesManager
                profile={currentProfile}
                services={currentServices}
                onAddService={handleAddService}
                onToggleStatus={handleToggleServiceStatus}
                onDeleteService={handleDeleteService}
                onGoToInventory={() => setActiveTab("inventory")}
                onUpdateService={handleUpdateService}
              />
            )}

            {/* TAB 3: INVENTORY CALENDAR */}
            {activeTab === "inventory" && (
              <>
                <PartnerFleet
                  partnerId={currentProfile.id}
                  services={currentServices}
                  orders={currentOrders}
                  fleetRevision={fleetRevision}
                  refresh={() => loadPartnerOrders(currentProfile.id)}
                  onFleetChange={() => setFleetRevision((v) => v + 1)}
                />
                <PartnerInventoryCalendar
                  partnerId={currentProfile.id}
                  services={currentServices}
                  fleetRevision={fleetRevision}
                />
              </>
            )}

            {/* TAB: PMS HOTEL & HOMESTAY OPERATIONS */}
            {activeTab === "pms" && (
              <PartnerPmsManager profile={currentProfile} />
            )}

            {/* TAB 4: ORDERS MANAGER */}
            {activeTab === "orders" && (
              <PartnerOrdersManager
                orders={currentOrders}
                partnerId={currentProfile?.id}
                onAcceptOrder={handleAcceptOrder}
                onRejectOrder={handleRejectOrder}
                onNavigateToFleet={() => setActiveTab("inventory")}
                onNavigateToPms={() => setActiveTab("pms")}
              />
            )}

            {/* TAB 5: MESSAGES WITH ADMIN */}
            {activeTab === "messages" && (
              <PartnerAdminChat profile={currentProfile} />
            )}

            {/* TAB: BLOGS MANAGER */}
            {activeTab === "blogs" && (
              <PartnerBlogsManager profile={currentProfile} />
            )}

            {/* TAB 6: SETTINGS & PAYOUT */}
            {activeTab === "settings" && (
              <PartnerPayoutSettings
                profile={currentProfile}
                orders={currentOrders}
                onUpdateProfile={handleUpdateProfile}
              />
            )}
          </PageTransition>
        )}
      </main>

      {/* Modal: Create Partner Profile */}
      <PartnerCreateProfileModal
        isOpen={isCreateProfileOpen}
        onClose={() => setIsCreateProfileOpen(false)}
        onSuccess={handlePartnerCreated}
      />

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            &copy; 2026 STAYEA Partner Hub • Hệ thống Quản lý Đối tác Du lịch Phú Quốc
          </div>
          <div className="flex items-center gap-4 text-slate-500 font-medium">
            <span>Hotline Hỗ Trợ: {hotline}</span>
            <span>•</span>
            <span>Email: {supportEmail}</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

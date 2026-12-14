"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { StayeaHeader } from "./components/stayea-header"
import { stayeaApi } from "@/lib/stayea-api-service"
import { StayeaHero } from "./components/stayea-hero"
import { carrySearch } from "./booking-search"
import type { ServiceType } from "./components/service-detail-page"
import type { DealModalTab } from "@/features/admin-deals"
import { AiConciergeWidget } from "@/features/ai-concierge"
import { PageTransition } from "@/components/animations/page-transition"
import { AccommodationSection } from "./components/accommodation-section"
import { ExperiencesAndPackagesSection } from "./components/experiences-and-packages-section"
import { ExploreSection } from "./components/explore-section"
import { TransportationSection } from "./components/transportation-section"
import { PromosAndPartnersSection } from "./components/promos-and-partners-section"
import { StayeaFooter } from "./components/stayea-footer"
import { getUser, clearAllAuth } from "@/lib/token"

const PageChunkLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center bg-white">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" />
      <p className="text-xs font-medium text-slate-500">Đang tải nội dung…</p>
    </div>
  </div>
)

// Secondary public/account pages — code-split on demand
const AboutHero = dynamic(() => import("./components/about-hero").then((m) => m.AboutHero))
const AboutStory = dynamic(() => import("./components/about-story").then((m) => m.AboutStory))
const AboutPrinciples = dynamic(() => import("./components/about-principles").then((m) => m.AboutPrinciples))
const AboutTeam = dynamic(() => import("./components/about-team").then((m) => m.AboutTeam))
const AboutConversion = dynamic(() => import("./components/about-conversion").then((m) => m.AboutConversion))
const HostHero = dynamic(() => import("./components/host-hero").then((m) => m.HostHero))
const HostBenefits = dynamic(() => import("./components/host-benefits").then((m) => m.HostBenefits))
const HostProcess = dynamic(() => import("./components/host-process").then((m) => m.HostProcess))
const HostPartnershipAndForm = dynamic(() => import("./components/host-partnership-and-form").then((m) => m.HostPartnershipAndForm))
const HostFaq = dynamic(() => import("./components/host-faq").then((m) => m.HostFaq))
const PartnerHero = dynamic(() => import("./components/partner-hero").then((m) => m.PartnerHero))
const PartnerBenefits = dynamic(() => import("./components/partner-benefits").then((m) => m.PartnerBenefits))
const PartnerCategories = dynamic(() => import("./components/partner-categories").then((m) => m.PartnerCategories))
const PartnerProcess = dynamic(() => import("./components/partner-process").then((m) => m.PartnerProcess))
const PartnerTransparencyAndForm = dynamic(() => import("./components/partner-transparency-and-form").then((m) => m.PartnerTransparencyAndForm))
const StayListingPage = dynamic(() => import("./components/stay-listing-page").then((m) => m.StayListingPage), { loading: PageChunkLoader })
const ExperienceListingPage = dynamic(() => import("./components/experience-listing-page").then((m) => m.ExperienceListingPage), { loading: PageChunkLoader })
const PackageListingPage = dynamic(() => import("./components/package-listing-page").then((m) => m.PackageListingPage), { loading: PageChunkLoader })
const PhuQuocListingPage = dynamic(() => import("./components/phu-quoc-listing-page").then((m) => m.PhuQuocListingPage), { loading: PageChunkLoader })
const TransportListingPage = dynamic(() => import("./components/transport-listing-page").then((m) => m.TransportListingPage), { loading: PageChunkLoader })
const DealsListingPage = dynamic(() => import("./components/deals-listing-page").then((m) => m.DealsListingPage), { loading: PageChunkLoader })
const AuthPage = dynamic(() => import("./components/auth-page").then((m) => m.AuthPage), { loading: PageChunkLoader })
const ProfilePage = dynamic(() => import("./components/profile-page").then((m) => m.ProfilePage), { loading: PageChunkLoader })
const BookingsPage = dynamic(() => import("./components/bookings-page").then((m) => m.BookingsPage), { loading: PageChunkLoader })
const NewBookingPage = dynamic(() => import("./components/new-booking-page").then((m) => m.NewBookingPage), { loading: PageChunkLoader })
const MyPlansPage = dynamic(() => import("./components/my-plans-page").then((m) => m.MyPlansPage), { loading: PageChunkLoader })
const FavoritesPage = dynamic(() => import("./components/favorites-page").then((m) => m.FavoritesPage), { loading: PageChunkLoader })
const MyReviewsPage = dynamic(() => import("./components/my-reviews-page").then((m) => m.MyReviewsPage), { loading: PageChunkLoader })
const AccountInfoPage = dynamic(() => import("./components/account-info-page").then((m) => m.AccountInfoPage), { loading: PageChunkLoader })
const PaymentMethodsPage = dynamic(() => import("./components/payment-methods-page").then((m) => m.PaymentMethodsPage), { loading: PageChunkLoader })
const AddPaymentMethodPage = dynamic(() => import("./components/add-payment-method-page").then((m) => m.AddPaymentMethodPage), { loading: PageChunkLoader })
const MyDealsPage = dynamic(() => import("./components/my-deals-page").then((m) => m.MyDealsPage), { loading: PageChunkLoader })
const StayeaClubPage = dynamic(() => import("./components/stayea-club-page").then((m) => m.StayeaClubPage), { loading: PageChunkLoader })
const StayeaClubClaimedPage = dynamic(() => import("./components/stayea-club-claimed-page").then((m) => m.StayeaClubClaimedPage), { loading: PageChunkLoader })
const StayeaFlightBookingPage = dynamic(() => import("./components/stayea-flight-booking-page").then((m) => m.StayeaFlightBookingPage), { loading: PageChunkLoader })
const StayeaSettingsPage = dynamic(() => import("./components/stayea-settings-page").then((m) => m.StayeaSettingsPage), { loading: PageChunkLoader })
const ServiceDetailPage = dynamic(() => import("./components/service-detail-page").then((m) => m.ServiceDetailPage), { loading: PageChunkLoader })

// Admin Portal & Partner Hub — isolated chunks never downloaded by public visitors
const StayeaAdminDashboardPage = dynamic(() => import("@/features/admin-dashboard").then((m) => m.StayeaAdminDashboardPage), { loading: PageChunkLoader })
const StayeaAdminBookingsPage = dynamic(() => import("@/features/admin-bookings").then((m) => m.StayeaAdminBookingsPage), { loading: PageChunkLoader })
const StayeaAdminPropertiesPage = dynamic(() => import("@/features/admin-properties").then((m) => m.StayeaAdminPropertiesPage), { loading: PageChunkLoader })
const StayeaAdminCustomersPage = dynamic(() => import("@/features/admin-customers").then((m) => m.StayeaAdminCustomersPage), { loading: PageChunkLoader })
const StayeaAdminHostsPage = dynamic(() => import("@/features/admin-hosts").then((m) => m.StayeaAdminHostsPage), { loading: PageChunkLoader })
const StayeaAdminExperiencesPage = dynamic(() => import("@/features/admin-experiences").then((m) => m.StayeaAdminExperiencesPage), { loading: PageChunkLoader })
const StayeaAdminDealsPage = dynamic(() => import("@/features/admin-deals").then((m) => m.StayeaAdminDealsPage), { loading: PageChunkLoader })
const StayeaAdminRevenuePage = dynamic(() => import("@/features/admin-revenue").then((m) => m.StayeaAdminRevenuePage), { loading: PageChunkLoader })
const StayeaAdminReviewsPage = dynamic(() => import("@/features/admin-reviews").then((m) => m.StayeaAdminReviewsPage), { loading: PageChunkLoader })
const StayeaAdminMessagesPage = dynamic(() => import("@/features/admin-messages").then((m) => m.StayeaAdminMessagesPage), { loading: PageChunkLoader })
const StayeaAdminMarketingPage = dynamic(() => import("@/features/admin-marketing").then((m) => m.StayeaAdminMarketingPage), { loading: PageChunkLoader })
const StayeaAdminReportsPage = dynamic(() => import("@/features/admin-reports").then((m) => m.StayeaAdminReportsPage), { loading: PageChunkLoader })
const StayeaAdminSettingsPage = dynamic(() => import("@/features/admin-settings").then((m) => m.StayeaAdminSettingsPage), { loading: PageChunkLoader })
const PartnerPortalPage = dynamic(() => import("@/features/partner-portal").then((m) => m.PartnerPortalPage), { loading: PageChunkLoader })
const AdminLoginPage = dynamic(() => import("@/features/auth/components/admin-login-page").then((m) => m.AdminLoginPage), { loading: PageChunkLoader })

export type StayeaPageType =
    | "about" | "account-info" | "add-payment" | "admin" | "admin-bookings" | "admin-customers"
    | "admin-deals" | "admin-experiences" | "admin-hosts" | "admin-properties" | "admin-revenue"
    | "admin-reviews" | "admin-messages" | "admin-marketing" | "admin-reports" | "admin-settings" | "bookings"
    | "dashboard" | "deals" | "experience" | "favorites" | "flight-booking" | "home" | "host"
    | "login" | "my-deals" | "new-booking" | "packages" | "partner" | "payment" | "phu-quoc"
    | "plans" | "profile" | "register" | "reviews" | "service-detail" | "settings" | "stay" | "stayea-club"
    | "stayea-club-claimed" | "transport"

export interface StayeaLandingPageProps {
  readonly initialPage?: StayeaPageType
  readonly isAdminPortal?: boolean
}

export function StayeaLandingPage({ initialPage, isAdminPortal }: StayeaLandingPageProps = {}) {
  const isDetectedAdmin = React.useMemo(() => {
    if (isAdminPortal) return true
    if (typeof window !== "undefined") {
      const h = window.location.hostname.toLowerCase()
      return h.startsWith("admin.") || h === "admin.localhost"
    }
    return false
  }, [isAdminPortal])

  const isDetectedPartner = React.useMemo(() => {
    if (typeof window !== "undefined") {
      const h = window.location.hostname.toLowerCase()
      return (
        h.startsWith("partner.") ||
        h.startsWith("hub.") ||
        h === "partner.localhost" ||
        h === "hub.localhost"
      )
    }
    return false
  }, [])

  type PageType = StayeaPageType
    | "about" | "account-info" | "add-payment" | "admin" | "admin-bookings" | "admin-customers"
    | "admin-deals" | "admin-experiences" | "admin-hosts" | "admin-properties" | "admin-revenue"
    | "admin-reviews" | "admin-messages" | "admin-marketing" | "admin-reports" | "bookings"
    | "dashboard" | "deals" | "experience" | "favorites" | "flight-booking" | "home" | "host"
    | "login" | "my-deals" | "new-booking" | "packages" | "partner" | "partner-portal" | "payment" | "phu-quoc"
    | "plans" | "profile" | "register" | "reviews" | "service-detail" | "settings" | "stay" | "stayea-club"
    | "stayea-club-claimed" | "transport"

  const [activeStayCategory, setActiveStayCategory] = React.useState<string>("all")
  const [activeExperienceCategory, setActiveExperienceCategory] = React.useState<string>("all")
  const [activeTransportCategory, setActiveTransportCategory] = React.useState<string>("all")
  const [activeExploreCategory, setActiveExploreCategory] = React.useState<string>("all")
  const [activeDealsCategory, setActiveDealsCategory] = React.useState<string>("all")
  const [activePackageAudience, setActivePackageAudience] = React.useState<string>("all")
  const [selectedServiceItem, setSelectedServiceItem] = React.useState<{
    type: ServiceType
    item: any
  } | null>(null)

  React.useEffect(() => {
    if (typeof window === "undefined" || selectedServiceItem) return
    const pathname = window.location.pathname.replace(/^\//, "").toLowerCase()
    const pathSegment = pathname.split("/")[0]
    if (pathSegment !== "service-detail" && pathSegment !== "chi-tiet") return
    const params = new URLSearchParams(window.location.search)
    const type = params.get("type") as ServiceType | null
    const id = params.get("id")
    if (!id || !type || !["stay", "experience", "package", "transport"].includes(type)) return
    let isMounted = true
    stayeaApi.getCatalogItem(type, id).then((catalogItem) => {
      if (isMounted && catalogItem) setSelectedServiceItem({ type, item: catalogItem })
    })
    return () => { isMounted = false }
  }, [selectedServiceItem])

  const [pageState, setPageState] = React.useState<PageType>(() => {
    if (isDetectedAdmin) {
      if (typeof window !== "undefined") {
        const u = getUser()
        const isAdmin = u && (u.role === "ADMIN" || (u as any).role === "admin")
        if (!isAdmin) return "login"

        const pathname = window.location.pathname.replace(/^\//, "").toLowerCase()
        if (pathname.includes("customer")) return "admin-customers"
        if (pathname.includes("prop")) return "admin-properties"
        if (pathname.includes("host")) return "admin-hosts"
        if (pathname.includes("exp")) return "admin-experiences"
        if (pathname.includes("deal")) return "admin-deals"
        if (pathname.includes("rev")) return "admin-revenue"
        if (pathname.includes("msg") || pathname.includes("message")) return "admin-messages"
        if (pathname.includes("mark")) return "admin-marketing"
        if (pathname.includes("rep")) return "admin-reports"
        if (pathname.includes("dash")) return "dashboard"
        return "admin-bookings"
      }
      return "login"
    }
    if (initialPage) return initialPage
    if (typeof window !== "undefined") {
      const pathname = window.location.pathname.replace(/^\//, "").toLowerCase()
      const pathSegment = pathname.split("/")[0]
      if (pathSegment && pathSegment !== "") {
        if (!isDetectedAdmin && (pathSegment.startsWith("admin-") || pathSegment === "admin" || pathSegment === "dashboard" || pathSegment === "stayea")) {
          window.location.replace("/stayea/bookings")
          return "home"
        }
        if (pathSegment.startsWith("admin-")) return pathSegment as PageType
        if (pathSegment === "dashboard") return "dashboard"
        if (pathSegment === "admin") return "admin-bookings"
        if (pathSegment === "stayea") {
          const secondSegment = pathname.split("/")[1]
          if (secondSegment === "properties") return "admin-properties"
          if (secondSegment === "experiences") return "admin-experiences"
          if (secondSegment === "customers") return "admin-customers"
          if (secondSegment === "hosts" || secondSegment === "partners") return "admin-hosts"
          if (secondSegment === "deals") return "admin-deals"
          if (secondSegment === "revenue") return "admin-revenue"
          if (secondSegment === "messages") return "admin-messages"
          if (secondSegment === "marketing") return "admin-marketing"
          if (secondSegment === "reports") return "admin-reports"
          if (secondSegment === "overview" || secondSegment === "dashboard") return "dashboard"
          return "admin-bookings"
        }
        if (pathSegment === "stay" || pathSegment === "luu-tru") return "stay"
        if (pathSegment === "experience" || pathSegment === "trai-nghiem") return "experience"
        if (pathSegment === "packages" || pathSegment === "goi") return "packages"
        if (pathSegment === "transport" || pathSegment === "di-chuyen") return "transport"
        if (pathSegment === "phu-quoc" || pathSegment === "explore") return "phu-quoc"
        if (pathSegment === "deals" || pathSegment === "uu-dai") return "deals"
        if (pathSegment === "host" || pathSegment === "chu-nha") return "host"
        if (pathSegment === "partner" || pathSegment === "doi-tac") return "partner"
        if (pathSegment === "hub" || pathSegment === "partner-portal" || pathSegment === "portal") return "partner-portal"
        if (pathSegment === "about" || pathSegment === "ve-stayea") return "about"
        if (pathSegment === "stayea-club" || pathSegment === "club") return "stayea-club"
        if (pathSegment === "profile") return "profile"
        if (pathSegment === "bookings") return "bookings"
        if (pathSegment === "plans") return "plans"
        if (pathSegment === "favorites") return "favorites"
        if (pathSegment === "reviews") return "reviews"
        if (pathSegment === "payment") return "payment"
        if (pathSegment === "settings") return "settings"
        if (pathSegment === "flight-booking") return "flight-booking"
        if (pathSegment === "my-deals") return "my-deals"
        if (pathSegment === "account-info") return "account-info"
        if (pathSegment === "new-booking") return "new-booking"
        if (pathSegment === "add-payment") return "add-payment"
        if (pathSegment === "stayea-club-claimed") return "stayea-club-claimed"
        if (pathSegment === "service-detail" || pathSegment === "chi-tiet") return "service-detail"
        if (pathSegment === "login" || pathSegment === "dang-nhap") return "login"
        if (pathSegment === "register" || pathSegment === "dang-ky") return "register"
      }
      const params = new URLSearchParams(window.location.search)
      const pageParam = params.get("page")
      if (pageParam && (isDetectedAdmin || !pageParam.startsWith("admin"))) return pageParam as PageType
      const tabParam = params.get("tab")
      if (isDetectedAdmin && tabParam && tabParam.startsWith("admin-")) return tabParam as PageType
      const hash = window.location.hash.replace("#", "").toLowerCase()
      if (isDetectedAdmin && hash && hash.startsWith("admin-")) return hash as PageType
      if (hash === "host" || hash === "chu-nha") return "host"
      if (hash === "partner" || hash === "doi-tac") return "partner"
      if (hash === "partner-portal" || hash === "partner-hub" || hash === "hub" || hash === "portal") return "partner-portal"
      if (hash === "about" || hash === "ve-stayea" || hash === "support" || hash === "ho-tro") return "about"
      if (hash === "club" || hash === "stayea-club") return "stayea-club"
      if (hash === "stay" || hash === "luu-tru" || hash === "villas" || hash === "apartments" || hash === "homestays") return "stay"
      if (hash === "experience" || hash === "trai-nghiem") return "experience"
      if (hash === "packages" || hash === "goi") return "packages"
      if (hash === "transport" || hash === "di-chuyen") return "transport"
      if (hash === "deals" || hash === "uu-dai") return "deals"
      if (hash === "phu-quoc" || hash === "explore") return "phu-quoc"
    }
    return "home"
  })
  const currentPage = pageState

  const setCurrentPage = React.useCallback(
    (pageOrUpdater: PageType | ((prev: PageType) => PageType)) => {
      setPageState(pageOrUpdater)
    },
    []
  )

  // Synchronize clean URL path on pageState change without triggering React render conflicts
  React.useEffect(() => {
    if (typeof window === "undefined") return
    try {

      if (pageState === "service-detail") {
        // Detail navigation owns its URL. Preserve direct links while the catalog item loads.
        return
      }

      const targetPath = pageState === "home" ? "/" : `/${pageState}`
      const currentPath = window.location.pathname
      const currentSearch = window.location.search

      if (pageState === "login" || pageState === "register") {
        const fullTarget = currentSearch ? `${targetPath}${currentSearch}` : targetPath
        if (window.location.pathname !== targetPath) {
          window.history.pushState(null, "", fullTarget)
        }
        return
      }

      if (currentPath === targetPath && (pageState === "stay" || pageState === "transport")) return
      // Only pushState if we are not already at targetPath or if query params need clearing
      if (currentPath !== targetPath || currentSearch) {
        window.history.pushState(null, "", targetPath)
      }
    } catch {
      // Safe fallback
    }
  }, [pageState, selectedServiceItem])
  const [isLoggedIn, setIsLoggedIn] = React.useState<boolean>(() => {
    return Boolean(getUser()?.email)
  })
  const [currentUser, setCurrentUser] = React.useState<{
    name: string
    email?: string
    avatarUrl: string
    notificationsCount?: number
    role?: "customer" | "admin" | "host"
  }>(() => {
    const local = getUser()
    if (local && local.email) {
      const isAdmin = local.role === "ADMIN" || (local as any).role === "admin"
      return {
        name: local.displayName || local.name || local.email.split("@")[0] || "Thành viên STAYEA",
        email: local.email,
        avatarUrl: local.avatarUrl || "/profile/profile-avatar.jpg",
        notificationsCount: 0,
        role: isAdmin ? "admin" : "customer",
      }
    }
    return {
      name: "Quý khách",
      email: "",
      avatarUrl: "/profile/profile-avatar.jpg",
      notificationsCount: 0,
      role: "customer",
    }
  })

  // Capture CTV / Referral code from ?ref=... URL parameter across landing visits
  React.useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const params = new URLSearchParams(window.location.search)
      const refCode = params.get("ref")
      if (refCode && refCode.trim().length >= 4) {
        window.localStorage.setItem("stayea_ref_code", refCode.trim().toUpperCase())
      }
    } catch {
      // ignore
    }
  }, [])

  // Listen to auth state changes across the entire app
  React.useEffect(() => {
    function handleAuthEvent(e: Event) {
      const customEvent = e as CustomEvent<any>
      const u = customEvent.detail
      if (!u || !u.email) {
        setIsLoggedIn(false)
        setCurrentUser({
          name: "Quý khách",
          email: "",
          avatarUrl: "/profile/profile-avatar.jpg",
          notificationsCount: 0,
          role: "customer",
        })
      } else {
        const isAdmin = u.role === "ADMIN" || u.role === "admin"
        setIsLoggedIn(true)
        setCurrentUser({
          name: u.displayName || u.name || u.email.split("@")[0] || "Thành viên STAYEA",
          email: u.email,
          avatarUrl: u.avatarUrl || "/profile/profile-avatar.jpg",
          notificationsCount: 0,
          role: isAdmin ? "admin" : "customer",
        })
      }
    }
    window.addEventListener("stayea-auth-change", handleAuthEvent)
    return () => window.removeEventListener("stayea-auth-change", handleAuthEvent)
  }, [])

  // Sync real profile on mount from NestJS Auth
  React.useEffect(() => {
    async function syncAuth() {
      const currentLocal = getUser()
      if (!currentLocal) {
        setIsLoggedIn(false)
        if (isDetectedAdmin) {
          setPageState("login")
        }
        return
      }

      try {
        const profile = await stayeaApi.getProfile()
        if (profile && (profile.id || profile.email)) {
          const isAdmin = profile.role === "ADMIN" || profile.role === "admin"
          if (isDetectedAdmin && !isAdmin) {
            setIsLoggedIn(false)
            setPageState("login")
            return
          }
          setIsLoggedIn(true)
          setCurrentUser({
            name: profile.displayName || profile.name || profile.email?.split("@")[0] || "Thành viên STAYEA",
            email: profile.email,
            avatarUrl: profile.avatarUrl || "/profile/profile-avatar.jpg",
            notificationsCount: 0,
            role: isAdmin ? "admin" : "customer",
          })
        } else {
          setIsLoggedIn(false)
          if (isDetectedAdmin) {
            setPageState("login")
          }
        }
      } catch {
        const checkUser = getUser()
        if (!checkUser) {
          setIsLoggedIn(false)
          if (isDetectedAdmin) {
            setPageState("login")
          }
        }
      }
    }
    syncAuth()
  }, [isDetectedAdmin])

  const handleAdminLogout = React.useCallback(async () => {
    await stayeaApi.logout()
    setIsLoggedIn(false)
    setCurrentUser({
      name: "Quý khách",
      email: "",
      avatarUrl: "/profile/profile-avatar.jpg",
      notificationsCount: 0,
      role: "customer",
    })
    setPageState("login")
  }, [])
  const [activeItem, setActiveItem] = React.useState<string>("Stayea Club")
  const [activeDropdown, setActiveDropdown] = React.useState<string | null>(null)
  const [currentHash, setCurrentHash] = React.useState<string>("")
  const closeTimerRef = React.useRef<NodeJS.Timeout | null>(null)

  // Smooth hover open/close with debounce grace period
  const handleDropdownEnter = React.useCallback((dropdown: string) => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setActiveDropdown(dropdown)
  }, [])

  const handleDropdownLeave = React.useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
    }
    closeTimerRef.current = setTimeout(() => {
      setActiveDropdown(null)
    }, 300)
  }, [])

  React.useEffect(() => {
    function parseRoute() {
      if (typeof window === "undefined") return
      const pathname = window.location.pathname.replace(/^\//, "").toLowerCase()
      const pathSegment = pathname.split("/")[0] || ""
      const params = new URLSearchParams(window.location.search)
      const page = params.get("page")
      const hash = window.location.hash.replace("#", "").toLowerCase()
      setCurrentHash(window.location.hash)

      if (
        hash === "villas" ||
        hash === "apartments" ||
        hash === "homestays" ||
        hash === "hotels" ||
        hash === "long-stay" ||
        hash === "long-term" ||
        hash === "verified" ||
        hash === "select"
      ) {
        setActiveStayCategory(hash)
        setCurrentPage("stay")
        setActiveItem("Lưu trú")
        return
      }

      const target = (pathSegment || page || hash).toLowerCase()

      if (
        target === "admin-bookings" ||
        target === "dat-phong" ||
        target === "quan-ly-dat-phong" ||
        target === "create-booking" ||
        target === "tao-dat-phong"
      ) {
        setCurrentPage("admin-bookings")
        setActiveItem("Đặt phòng")
      } else if (
        target === "customers" ||
        target === "khach-hang" ||
        target === "guests" ||
        target === "admin-customers"
      ) {
        setCurrentPage("admin-customers")
        setActiveItem("Khách hàng")
      } else if (
        target === "hosts" ||
        target === "chu-nha-doi-tac" ||
        target === "doi-tac" ||
        target === "admin-hosts" ||
        target === "hosts-payment" ||
        target === "hosts-thanh-toan" ||
        target === "admin-hosts-payment" ||
        target === "hosts-notes" ||
        target === "hosts-settings" ||
        target === "hosts-ghi-chu" ||
        target === "hosts-cai-dat" ||
        target.startsWith("hosts-") ||
        target.startsWith("chu-nha-")
      ) {
        setCurrentPage("admin-hosts")
        setActiveItem("Chủ nhà/Đối tác")
      } else if (
        target === "properties" ||
        target === "admin-deals" ||
        target === "admin-promotions" ||
        target === "uu-dai-khuyen-mai" ||
        target === "quan-ly-khuyen-mai" ||
        target === "tao-khuyen-mai" ||
        target === "create-deal" ||
        target === "create-promotion" ||
        target === "dieu-kien-ap-dung" ||
        target === "deals-conditions" ||
        target === "uu-dai-dieu-kien" ||
        target === "qua-tang-loi-ich" ||
        target === "deals-gifts" ||
        target === "gifts" ||
        target === "hinh-anh-truyen-thong" ||
        target === "deals-media" ||
        target === "media" ||
        target === "xem-truoc-xuat-ban" ||
        target === "deals-preview" ||
        target === "preview" ||
        target === "deal"
      ) {
        setCurrentPage("admin-deals")
        setActiveItem("Ưu đãi & Khuyến mãi")
      } else if (
        target === "admin-experiences" ||
        target === "experiences" ||
        target === "experiences-report" ||
        target === "bao-cao-tour" ||
        target === "bao-cao-trai-nghiem" ||
        target === "trai-nghiem-tour" ||
        target === "admin-tours" ||
        target === "create-experience" ||
        target === "them-trai-nghiem" ||
        target === "experiences-create" ||
        target === "experiences-itinerary" ||
        target === "tour-itinerary" ||
        target === "lich-trinh" ||
        target === "dich-vu" ||
        target === "them-ngay" ||
        target === "experiences-add-day" ||
        target === "tour-add-day" ||
        target === "gia-chinh-sach" ||
        target === "experiences-pricing" ||
        target === "tour-pricing" ||
        target === "experiences-media" ||
        target === "tour-media" ||
        target === "hinh-anh-video" ||
        target === "media" ||
        target === "experiences-seo" ||
        target === "tour-seo" ||
        target === "seo-hien-thi"
      ) {
        setCurrentPage("admin-experiences")
        setActiveItem("Trải nghiệm & Tour")
      } else if (
        target === "bat-dong-san" ||
        target === "admin-properties"
      ) {
        setCurrentPage("admin-properties")
        setActiveItem("Bất động sản")
      } else if (
        target === "admin-revenue" ||
        target === "doanh-thu-thanh-toan" ||
        target === "doanh-thu" ||
        target === "thanh-toan" ||
        target === "transactions" ||
        target === "revenue" ||
        target === "bao-cao-doanh-thu"
      ) {
        setCurrentPage("admin-revenue")
        setActiveItem("Doanh thu & Thanh toán")
      } else if (
        target === "admin-reviews" ||
        target === "danh-gia" ||
        target === "admin-danh-gia" ||
        target === "quan-ly-danh-gia"
      ) {
        setCurrentPage("admin-reviews")
        setActiveItem("Đánh giá")
      } else if (
        target === "admin-reports" ||
        target === "bao-cao" ||
        target === "reports" ||
        target === "analytics" ||
        target === "quan-ly-bao-cao" ||
        target === "bao-cao-dat-phong" ||
        target === "reports-bookings" ||
        target === "bao-cao-khach-hang" ||
        target === "reports-customers" ||
        target === "khach-hang"
      ) {
        setCurrentPage("admin-reports")
        setActiveItem("Báo cáo")
      } else if (
        target === "admin-marketing" ||
        target === "marketing" ||
        target === "seo" ||
        target === "bao-cao-seo" ||
        target === "admin-seo" ||
        target === "chien-dich" ||
        target === "kenh-marketing" ||
        target === "channels" ||
        target === "noi-dung" ||
        target === "content" ||
        target === "quang-cao" ||
        target === "ads" ||
        target === "email-marketing" ||
        target === "email" ||
        target === "quan-ly-marketing" || target === "marketing-create" || target === "tao-chien-dich" || target === "create-campaign" || target === "marketing-step2" || target === "step2" || target === "noi-dung-kenh" || target === "marketing-step3" || target === "step3" || target === "doi-tuong-ngan-sach" || target === "marketing-step4" || target === "step4" || target === "marketing-lich-trinh" || target === "marketing-step5" || target === "step5" || target === "marketing-xuat-ban"
      ) {
        setCurrentPage("admin-marketing")
        setActiveItem("Marketing")
      } else if (
        target === "admin-messages" ||
        target === "tin-nhan" ||
        target === "messages" ||
        target === "chat" ||
        target === "quan-ly-tin-nhan"
      ) {
        setCurrentPage("admin-messages")
        setActiveItem("Tin nhắn")
      } else if (
        target === "dashboard" ||
        target === "admin" ||
        target === "admin-dashboard" ||
        target === "quan-tri"
      ) {
        setCurrentPage("dashboard")
        setActiveItem("Dashboard")
      } else if (
        target === "admin-settings" ||
        target === "cai-dat-admin"
      ) {
        setCurrentPage("admin-settings")
        setActiveItem("Cài đặt")
      } else if (
        target === "settings" ||
        target === "cai-dat"
      ) {
        setCurrentPage("settings")
        setActiveItem("Cài đặt")
      } else if (
        target === "flight-booking" ||
        target === "dat-ve-may-bay" ||
        target === "may-bay" ||
        target === "flight"
      ) {
        setCurrentPage("flight-booking")
        setActiveItem("Di chuyển")
      } else if (
        target === "stayea-club-claimed" ||
        target === "club-claimed" ||
        target === "nhan-uu-dai" ||
        target === "nhan-uu-dai-club"
      ) {
        setCurrentPage("stayea-club-claimed")
        setActiveItem("Stayea Club")
      } else if (
        target === "stayea-club" ||
        target === "staya-club" ||
        target === "club"
      ) {
        setCurrentPage("stayea-club")
        setActiveItem("Stayea Club")
      } else if (
        target === "my-deals" ||
        target === "uu-dai-cua-toi" ||
        target === "my-vouchers" ||
        target === "voucher-cua-toi"
      ) {
        setCurrentPage("my-deals")
        setActiveItem("Ưu đãi của tôi")
      } else if (
        target === "add-payment" ||
        target === "them-phuong-thuc" ||
        target === "them-phuong-thuc-thanh-toan" ||
        target === "add-card"
      ) {
        setCurrentPage("add-payment")
        setActiveItem("Phương thức thanh toán")
      } else if (
        target === "payment" ||
        target === "thanh-toan" ||
        target === "phuong-thuc-thanh-toan" ||
        target === "billing"
      ) {
        setCurrentPage("payment")
        setActiveItem("Phương thức thanh toán")
      } else if (
        target === "account-info" ||
        target === "thong-tin-ca-nhan" ||
        target === "profile-info" ||
        target === "personal-info" ||
        target === "info"
      ) {
        setCurrentPage("account-info")
        setActiveItem("Thông tin cá nhân")
      } else if (
        target === "reviews" ||
        target === "danh-gia-cua-toi" ||
        target === "my-reviews"
      ) {
        setCurrentPage("reviews")
        setActiveItem("Đánh giá của tôi")
      } else if (
        target === "favorites" ||
        target === "yeu-thich" ||
        target === "wishlist" ||
        target === "saved"
      ) {
        setCurrentPage("favorites")
        setActiveItem("Yêu thích")
      } else if (
        target === "plans" ||
        target === "ke-hoach" ||
        target === "ke-hoach-cua-toi" ||
        target === "my-plans"
      ) {
        setCurrentPage("plans")
        setActiveItem("Kế hoạch của tôi")
      } else if (
        target === "new-booking" ||
        target === "dat-dich-vu-moi" ||
        target === "dat-dich-vu"
      ) {
        setCurrentPage("new-booking")
        setActiveItem("Đơn đặt dịch vụ")
      } else if (
        target === "bookings" ||
        target === "don-dat-dich-vu" ||
        target === "don-hang" ||
        target === "orders"
      ) {
        setCurrentPage("bookings")
        setActiveItem("Đơn đặt dịch vụ")
      } else if (
        target === "profile" ||
        target === "trang-ca-nhan" ||
        target === "tai-khoan" ||
        target === "account"
      ) {
        setCurrentPage("profile")
        setActiveItem("Trang cá nhân")
      } else if (target === "login" || target === "dang-nhap" || target === "auth") {
        setCurrentPage("login")
        setActiveItem("Đăng nhập")
      } else if (target === "register" || target === "dang-ky") {
        setCurrentPage("register")
        setActiveItem("Đăng nhập")
      } else if (target === "home") {
        setCurrentPage("home")
        setActiveItem("Trang chủ")
      } else if (target === "about") {
        setCurrentPage("about")
        setActiveItem("Về Stayea")
      } else if (target === "host") {
        setCurrentPage("host")
        setActiveItem("Trở thành chủ nhà")
      } else if (target === "partner") {
        setCurrentPage("partner")
        setActiveItem("Hợp tác cùng STAYEA")
      } else if (
        target === "stay" ||
        target === "villas" ||
        target === "villa" ||
        target === "accommodations" ||
        target === "luu-tru"
      ) {
        setCurrentPage("stay")
        setActiveItem("Lưu trú")
      } else if (
        target === "experience" ||
        target === "experiences" ||
        target === "trai-nghiem"
      ) {
        setCurrentPage("experience")
        setActiveItem("Trải nghiệm")
      } else if (
        target === "packages" ||
        target === "package" ||
        target === "tours" ||
        target === "tour" ||
        target === "goi"
      ) {
        setCurrentPage("packages")
        setActiveItem("Gói")
      } else if (
        target === "deals" ||
        target === "deal" ||
        target === "uu-dai" ||
        target === "uudai" ||
        target === "khuyen-mai"
      ) {
        setCurrentPage("deals")
        setActiveItem("Ưu đãi")
      } else if (
        target === "transport" ||
        target === "transportation" ||
        target === "di-chuyen" ||
        target === "dichuyen" ||
        target === "xe"
      ) {
        setCurrentPage("transport")
        setActiveItem("Di chuyển")
      } else if (
        target === "service-detail" ||
        target === "chi-tiet" ||
        target === "detail"
      ) {
        const itemType = (params.get("type") as ServiceType) || "stay"
        const itemId = params.get("id")
        if (itemId && ["stay", "experience", "package", "transport"].includes(itemType)) {
          void stayeaApi.getCatalogItem(itemType, itemId).then((catalogItem) => {
            if (catalogItem) setSelectedServiceItem({ type: itemType, item: catalogItem })
          })
        }
        setCurrentPage("service-detail")
        setActiveItem("Lưu trú")
      } else if (
        target === "phu-quoc" ||
        target === "phuquoc" ||
        target === "kham-pha" ||
        target === "kham-pha-phu-quoc" ||
        target === "explore"
      ) {
        setCurrentPage("phu-quoc")
        setActiveItem("Khám phá")
      } else if (!target) {
        if (initialPage) {
          setCurrentPage(initialPage)
        } else {
          setCurrentPage("home")
          setActiveItem("Trang chủ")
        }
      }
    }

    parseRoute()
    window.addEventListener("hashchange", parseRoute)
    window.addEventListener("popstate", parseRoute)
    return () => {
      window.removeEventListener("hashchange", parseRoute)
      window.removeEventListener("popstate", parseRoute)
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
      }
    }
  }, [setCurrentPage, initialPage])

  function handleNavigate(item: string, subCategory?: string, itemData?: any) {
    if (subCategory) {
      if (
        item === "stay" ||
        item === "Lưu trú" ||
        item === "villas" ||
        item === "homestays" ||
        item === "apartments"
      ) {
        setActiveStayCategory(subCategory)
      } else if (item === "experience" || item === "Trải nghiệm") {
        setActiveExperienceCategory(subCategory)
      } else if (item === "transport" || item === "Di chuyển") {
        setActiveTransportCategory(subCategory)
      } else if (item === "phu-quoc" || item === "Khám phá") {
        setActiveExploreCategory(subCategory)
      } else if (item === "deals" || item === "Ưu đãi") {
        setActiveDealsCategory(subCategory)
      } else if (item === "packages" || item === "Gói") {
        setActivePackageAudience(subCategory)
      }
    }
    if (
      item === "service-detail" ||
      item === "detail" ||
      item === "chi-tiet" ||
      item === "chi-tiet-dich-vu"
    ) {
      if (itemData) {
        setSelectedServiceItem(itemData)
      }
      setCurrentPage("service-detail")
      setActiveItem("Lưu trú")
      setActiveDropdown(null)
      if (typeof window !== "undefined") {
        const itemType = itemData?.type || "stay"
        const itemId = itemData?.item?.id
        const targetUrl = itemId
          ? `/service-detail?type=${itemType}&id=${encodeURIComponent(itemId)}`
          : "/service-detail"
        const path = carrySearch(targetUrl, window.location.search)
        if (window.location.search && (currentPage === "stay" || currentPage === "transport")) {
          window.location.assign(path)
          return
        }
        window.history.pushState(null, "", path)
        window.scrollTo({ top: 0, behavior: "smooth" })
      }
      return
    }
    if (
      item === "bao-cao" ||
      item === "Báo cáo" ||
      item === "admin-reports" ||
      item === "reports" ||
      item === "analytics"
    ) {
      setCurrentPage("admin-reports")
      setActiveItem("Báo cáo")
            return
    }
    if (
      item === "marketing" ||
      item === "Marketing" ||
      item === "admin-marketing"
    ) {
      setCurrentPage("admin-marketing")
      setActiveItem("Marketing")
            return
    }
    if (
      item === "admin-bookings" ||
      item === "dat-phong" ||
      item === "Quản lý đặt phòng"
    ) {
      setCurrentPage("admin-bookings")
      setActiveItem("Đặt phòng")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "admin-customers" ||
      item === "khach-hang" ||
      item === "Khách hàng" ||
      item === "customers"
    ) {
      setCurrentPage("admin-customers")
      setActiveItem("Khách hàng")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "admin-experiences" ||
      item === "trai-nghiem-tour" ||
      item === "Trải nghiệm & Tour" ||
      item === "experiences"
    ) {
      setCurrentPage("admin-experiences")
      setActiveItem("Trải nghiệm & Tour")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "admin-hosts" ||
      item === "chu-nha-doi-tac" ||
      item === "Chủ nhà/Đối tác" ||
      item === "hosts" ||
      item === "doi-tac"
    ) {
      setCurrentPage("admin-hosts")
      setActiveItem("Chủ nhà/Đối tác")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "dashboard" ||
      item === "admin" ||
      item === "admin-dashboard" ||
      item === "Dashboard" ||
      item === "Quản trị"
    ) {
      setCurrentPage("dashboard")
      setActiveItem("Dashboard")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "settings" ||
      item === "cai-dat" ||
      item === "Cài đặt"
    ) {
      setCurrentPage("settings")
      setActiveItem("Cài đặt")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "flight-booking" ||
      item === "dat-ve-may-bay" ||
      item === "may-bay" ||
      item === "flight"
    ) {
      setCurrentPage("flight-booking")
      setActiveItem("Di chuyển")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "stayea-club-claimed" ||
      item === "club-claimed" ||
      item === "nhan-uu-dai"
    ) {
      setCurrentPage("stayea-club-claimed")
      setActiveItem("Stayea Club")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "stayea-club" ||
      item === "staya-club" ||
      item === "Stayea Club" ||
      item === "Staya Club" ||
      item === "club"
    ) {
      setCurrentPage("stayea-club")
      setActiveItem("Stayea Club")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "my-deals" ||
      item === "uu-dai-cua-toi" ||
      item === "Ưu đãi của tôi" ||
      item === "my-vouchers" ||
      item === "vi-uu-dai"
    ) {
      setCurrentPage("my-deals")
      setActiveItem("Ưu đãi của tôi")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "add-payment" ||
      item === "them-phuong-thuc" ||
      item === "Thêm phương thức" ||
      item === "them-phuong-thuc-thanh-toan"
    ) {
      setCurrentPage("add-payment")
      setActiveItem("Phương thức thanh toán")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "payment" ||
      item === "thanh-toan" ||
      item === "Phương thức thanh toán" ||
      item === "phuong-thuc-thanh-toan" ||
      item === "billing"
    ) {
      setCurrentPage("payment")
      setActiveItem("Phương thức thanh toán")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "account-info" ||
      item === "thong-tin-ca-nhan" ||
      item === "Thông tin cá nhân" ||
      item === "profile-info" ||
      item === "personal-info" ||
      item === "info"
    ) {
      setCurrentPage("account-info")
      setActiveItem("Thông tin cá nhân")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "reviews" ||
      item === "danh-gia" ||
      item === "danh-gia-cua-toi" ||
      item === "Đánh giá của tôi" ||
      item === "my-reviews"
    ) {
      setCurrentPage("reviews")
      setActiveItem("Đánh giá của tôi")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "favorites" ||
      item === "yeu-thich" ||
      item === "Yêu thích" ||
      item === "wishlist"
    ) {
      setCurrentPage("favorites")
      setActiveItem("Yêu thích")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "plans" ||
      item === "ke-hoach" ||
      item === "ke-hoach-cua-toi" ||
      item === "Kế hoạch của tôi" ||
      item === "my-plans"
    ) {
      setCurrentPage("plans")
      setActiveItem("Kế hoạch của tôi")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "new-booking" ||
      item === "dat-dich-vu-moi" ||
      item === "Đặt dịch vụ mới"
    ) {
      setCurrentPage("new-booking")
      setActiveItem("Đơn đặt dịch vụ")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "bookings" ||
      item === "Đơn đặt dịch vụ" ||
      item === "don-dat-dich-vu" ||
      item === "don-hang"
    ) {
      setCurrentPage("bookings")
      setActiveItem("Đơn đặt dịch vụ")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "profile" ||
      item === "Trang cá nhân" ||
      item === "trang-ca-nhan" ||
      item === "tai-khoan"
    ) {
      setCurrentPage("profile")
      setIsLoggedIn(true)
      setActiveItem("Trang cá nhân")
      setActiveDropdown(null)
      const targetUser = itemData || getUser()
      if (targetUser && targetUser.email) {
        const isAdmin = targetUser.role === "ADMIN" || targetUser.role === "admin"
        setCurrentUser({
          name: targetUser.displayName || targetUser.name || targetUser.email.split("@")[0] || "Thành viên STAYEA",
          email: targetUser.email,
          avatarUrl: targetUser.avatarUrl || "/profile/profile-avatar.jpg",
          notificationsCount: 0,
          role: isAdmin ? "admin" : "customer",
        })
      }
      stayeaApi.getProfile().then((p) => {
        if (p && p.email) {
          const isAdmin = p.role === "ADMIN" || p.role === "admin"
          setCurrentUser({
            name: p.displayName || p.name || p.email.split("@")[0] || "Thành viên STAYEA",
            email: p.email,
            avatarUrl: p.avatarUrl || "/profile/profile-avatar.jpg",
            notificationsCount: 0,
            role: isAdmin ? "admin" : "customer",
          })
        }
      }).catch(() => {})
      window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "logout" || item === "Đăng xuất") {
      stayeaApi.logout()
      setIsLoggedIn(false)
      setCurrentUser({
        name: "Quý khách",
        email: "",
        avatarUrl: "/profile/profile-avatar.jpg",
        notificationsCount: 0,
        role: "customer",
      })
      setCurrentPage(isDetectedAdmin ? "login" : "home")
      setActiveItem(isDetectedAdmin ? "Đăng nhập" : "Trang chủ")
      setActiveDropdown(null)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "login" || item === "Đăng nhập" || item === "dang-nhap") {
      setCurrentPage("login")
      setActiveItem("Đăng nhập")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "register" || item === "Đăng ký" || item === "dang-ky") {
      setCurrentPage("register")
      setActiveItem("Đăng nhập")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "Trang chủ") {
      setCurrentPage("home")
      setActiveItem("Trang chủ")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Ưu đãi" ||
      item === "deals" ||
      item === "deal" ||
      item === "uu-dai" ||
      item === "uudai" ||
      item === "khuyen-mai"
    ) {
      setCurrentPage("deals")
      setActiveItem("Ưu đãi")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Di chuyển" ||
      item === "transport" ||
      item === "transportation" ||
      item === "di-chuyen" ||
      item === "dichuyen"
    ) {
      setCurrentPage("transport")
      setActiveItem("Di chuyển")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Khám phá" ||
      item === "Khám phá Phú Quốc" ||
      item === "phu-quoc" ||
      item === "phuquoc" ||
      item === "explore"
    ) {
      setCurrentPage("phu-quoc")
      setActiveItem("Khám phá")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Gói" ||
      item === "Tour" ||
      item === "packages" ||
      item === "package" ||
      item === "tours" ||
      item === "goi"
    ) {
      setCurrentPage("packages")
      setActiveItem("Gói")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Trải nghiệm" ||
      item === "experience" ||
      item === "experiences" ||
      item === "trai-nghiem"
    ) {
      setCurrentPage("experience")
      setActiveItem("Trải nghiệm")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Lưu trú" ||
      item === "stay" ||
      item === "villas" ||
      item === "Biệt thự" ||
      item === "accommodations"
    ) {
      setCurrentPage("stay")
      setActiveItem("Lưu trú")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (
      item === "Về Stayea" ||
      item === "about" ||
      item === "Hỗ trợ" ||
      item === "support" ||
      item === "ho-tro" ||
      item === "Trung tâm hỗ trợ" ||
      item === "Câu hỏi thường gặp"
    ) {
      setCurrentPage("about")
      setActiveItem("Hỗ trợ")
      setActiveDropdown(null)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "Trở thành chủ nhà" || item === "host") {
      setCurrentPage("host")
      setActiveItem("Trở thành chủ nhà")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else if (item === "Hợp tác cùng STAYEA" || item === "Hợp tác cùng Stayea" || item === "partner") {
      setCurrentPage("partner")
      setActiveItem("Hợp tác cùng STAYEA")
      setActiveDropdown(null)
            window.scrollTo({ top: 0, behavior: "smooth" })
    } else {
      setActiveItem(item)
      if (currentPage !== "home") {
        setCurrentPage("home")
              }
    }
  }

  const handleAdminNavigateTab = (tabId: string) => {
    switch (tabId) {
      case "logout":
      case "dang-xuat":
        handleAdminLogout()
        break
      case "tong-quan":
      case "dashboard":
        setCurrentPage("dashboard")
        break
      case "dat-phong":
      case "bookings":
        setCurrentPage("admin-bookings")
        break
      case "bat-dong-san":
      case "properties":
        setCurrentPage("admin-properties")
        break
      case "khach-hang":
      case "guests":
      case "customers":
        setCurrentPage("admin-customers")
        break
      case "chu-nha-doi-tac":
      case "hosts":
        setCurrentPage("admin-hosts")
        break
      case "partner-portal":
      case "partner-hub":
      case "hub":
        setCurrentPage("partner-portal")
        break
      case "trai-nghiem-tour":
      case "experience":
      case "experiences":
        setCurrentPage("admin-experiences")
        break
      case "uu-dai-khuyen-mai":
      case "deals":
        setCurrentPage("admin-deals")
        break
      case "doanh-thu-thanh-toan":
      case "transactions":
      case "revenue":
        setCurrentPage("admin-revenue")
        break
      case "danh-gia":
      case "reviews":
      case "admin-reviews":
        setCurrentPage("admin-reviews")
        break
      case "tin-nhan":
      case "messages":
      case "admin-messages":
        setCurrentPage("admin-messages")
        break
      case "marketing":
      case "admin-marketing":
        setCurrentPage("admin-marketing")
        break
      case "bao-cao":
      case "reports":
      case "admin-reports":
      case "analytics":
        setCurrentPage("admin-reports")
        break
      case "cai-dat":
      case "settings":
      case "admin-settings":
        setCurrentPage("admin-settings")
        break
      default:
        console.warn("Unknown admin tab:", tabId)
    }
  }

  const handleAdminLanding = React.useCallback(() => {
    if (isDetectedAdmin) {
      window.open("https://stayea.com", "_blank")
    } else {
      setCurrentPage("home")
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }, [isDetectedAdmin, setCurrentPage])

  // Dedicated Partner Portal Guard (partner.stayea.com / hub.stayea.com / currentPage === "partner-portal")
  if (isDetectedPartner || currentPage === "partner-portal") {
    return (
      <PartnerPortalPage
        onNavigateHome={() => {
          if (isDetectedPartner) {
            window.open("https://stayea.com", "_blank")
          } else {
            setCurrentPage("home")
            window.scrollTo({ top: 0, behavior: "smooth" })
          }
        }}
        onLogout={async () => {
          try {
            await stayeaApi.logout()
          } catch {}
          clearAllAuth()
          if (isDetectedPartner) {
            window.location.href = "/login"
          } else {
            setCurrentPage("partner")
          }
        }}
      />
    )
  }

  // Dedicated Admin Portal Guard (admin.stayea.com)
  if (isDetectedAdmin) {
    const isActuallyAdmin = isLoggedIn && currentUser.role === "admin"
    if (!isActuallyAdmin || pageState === "login" || pageState === "register") {
      return (
        <AdminLoginPage
          onLoginSuccess={(user) => {
            setIsLoggedIn(true)
            setCurrentUser({
              name: user?.displayName || user?.name || "Quản trị viên",
              email: user?.email,
              avatarUrl: "/profile/profile-avatar.jpg",
              notificationsCount: 0,
              role: "admin",
            })
            setPageState("admin-bookings")
          }}
        />
      )
    }

    if (currentPage === "home") {
      return (
        <StayeaAdminBookingsPage
          onNavigateLanding={handleAdminLanding}
          onNavigateTab={handleAdminNavigateTab}
          onLogout={handleAdminLogout}
        />
      )
    }
  }

  if (!isDetectedAdmin && (currentPage.startsWith("admin-") || currentPage === "admin" || currentPage === "dashboard")) {
    if (typeof window !== "undefined") {
      window.location.replace("/stayea/bookings")
    }
    return null
  }

  if (currentPage === "admin-settings") {
    return (
      <StayeaAdminSettingsPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-reports") {
    return (
      <StayeaAdminReportsPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-marketing") {
    return (
      <StayeaAdminMarketingPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-messages") {
    return (
      <StayeaAdminMessagesPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-reviews") {
    return (
      <StayeaAdminReviewsPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-revenue") {
    return (
      <StayeaAdminRevenuePage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-deals") {
    const activeHash = currentHash || (typeof window === "undefined" ? "" : window.location.hash)
    const isPreview =
      activeHash.includes("xem-truoc") ||
      activeHash.includes("xuat-ban") ||
      activeHash.includes("preview")
    const isMedia =
      activeHash.includes("hinh-anh") ||
      activeHash.includes("truyen-thong") ||
      activeHash.includes("media")
    const isGifts =
      activeHash.includes("qua-tang") ||
      activeHash.includes("gifts")
    const isConditions =
      activeHash.includes("dieu-kien") ||
      activeHash.includes("conditions")
    const isCreateOpen =
      isPreview ||
      isMedia ||
      isGifts ||
      isConditions ||
      activeHash.includes("tao") ||
      activeHash.includes("create") ||
      activeHash.includes("admin-deals") ||
      activeHash.includes("uu-dai-khuyen-mai") ||
      activeHash.includes("khuyen-mai") ||
      activeHash.includes("deal")

    const initialTab: DealModalTab = isPreview
      ? "preview"
      : isMedia
        ? "media"
        : isGifts
          ? "gifts"
          : isConditions
            ? "conditions"
            : "basic"

    return (
      <StayeaAdminDealsPage
        initialModalOpen={isCreateOpen}
        initialTab={initialTab}
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-experiences") {
    const activeHash = currentHash || (typeof window === "undefined" ? "" : window.location.hash)
    const isSeoTab =
      activeHash.includes("experiences-seo") ||
      activeHash.includes("tour-seo") ||
      activeHash.includes("seo-hien-thi")

    const isMediaTab =
      activeHash.includes("media") ||
      activeHash.includes("hinh-anh") ||
      activeHash.includes("video")

    const isPricingTab =
      activeHash.includes("pricing") ||
      activeHash.includes("gia-chinh-sach")

    const isItineraryTab =
      activeHash.includes("itinerary") ||
      activeHash.includes("lich-trinh") ||
      activeHash.includes("dich-vu") ||
      activeHash.includes("them-ngay") ||
      activeHash.includes("add-day")

    const isAddDayOpen =
      activeHash.includes("them-ngay") ||
      activeHash.includes("add-day")

    const isModalDefaultOpen =
      activeHash.includes("create") ||
      activeHash.includes("them") ||
      activeHash.includes("new") ||
      isItineraryTab ||
      isPricingTab ||
      isMediaTab ||
      isSeoTab

    const initialModalTab = isSeoTab
      ? "seo"
      : isMediaTab
        ? "media"
        : isPricingTab
          ? "pricing"
          : isItineraryTab
            ? "itinerary"
            : "basic"

    const isListOrManage =
      activeHash.includes("danh-sach") ||
      activeHash.includes("list") ||
      activeHash.includes("manage") ||
      isModalDefaultOpen

    const initialCategoryTab = isListOrManage ? "tour-trai-nghiem" : "tong-quan"

    return (
      <StayeaAdminExperiencesPage
        initialModalOpen={isModalDefaultOpen}
        initialTab={initialModalTab}
        initialAddDayOpen={isAddDayOpen}
        initialCategoryTab={initialCategoryTab}
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-properties") {
    return (
      <StayeaAdminPropertiesPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-bookings") {
    const isModalDefaultOpen = typeof window !== "undefined" && (window.location.hash.includes("create") || window.location.hash.includes("tao"))
    return (
      <StayeaAdminBookingsPage
        initialModalOpen={isModalDefaultOpen}
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
        onLogout={handleAdminLogout}
      />
    )
  }

  if (currentPage === "admin-customers") {
    return (
      <StayeaAdminCustomersPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "admin-hosts") {
    const isModalDefaultOpen =
      typeof window !== "undefined" &&
      (window.location.hash.includes("create") ||
        window.location.hash.includes("them") ||
        window.location.hash.includes("new") ||
        window.location.hash.includes("business") ||
        window.location.hash.includes("doanh-nghiep") ||
        window.location.hash.includes("payment") ||
        window.location.hash.includes("thanh-toan") ||
        window.location.hash.includes("notes") ||
        window.location.hash.includes("settings") ||
        window.location.hash.includes("ghi-chu") ||
        window.location.hash.includes("cai-dat"))
    const initialModalTab =
      typeof window !== "undefined" &&
      (window.location.hash.includes("notes") ||
        window.location.hash.includes("settings") ||
        window.location.hash.includes("ghi-chu") ||
        window.location.hash.includes("cai-dat"))
        ? "notes"
        : typeof window !== "undefined" &&
          (window.location.hash.includes("payment") || window.location.hash.includes("thanh-toan"))
        ? "payment"
        : typeof window !== "undefined" &&
          (window.location.hash.includes("business") || window.location.hash.includes("doanh-nghiep"))
        ? "business"
        : "basic"
    return (
      <StayeaAdminHostsPage
        initialModalOpen={isModalDefaultOpen}
        initialModalTab={initialModalTab}
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
      />
    )
  }

  if (currentPage === "dashboard" || currentPage === "admin") {
    return (
      <StayeaAdminDashboardPage
        onNavigateLanding={handleAdminLanding}
        onNavigateTab={handleAdminNavigateTab}
        onLogout={handleAdminLogout}
      />
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-800 antialiased selection:bg-teal-100 selection:text-teal-900">
      {/* 1. Header & Navigation with floating overlay mega menu (0px layout shift) */}
      <StayeaHeader
        activeDropdown={activeDropdown}
        onSelectDropdown={setActiveDropdown}
        onDropdownEnter={handleDropdownEnter}
        onDropdownLeave={handleDropdownLeave}
        activeItem={
          currentPage === "service-detail"
            ? selectedServiceItem?.type === "transport"
              ? "Di chuyển"
              : selectedServiceItem?.type === "experience"
                ? "Trải nghiệm"
                : selectedServiceItem?.type === "package"
                  ? "Gói"
                  : "Lưu trú"
            : activeItem
        }
        onNavigate={handleNavigate}
        isLoggedIn={currentPage === "profile" || isLoggedIn}
        currentUser={currentUser}
      />

      {/* Main Page Content with Smooth Page Transitions */}
      <main id="main-content" className="flex-grow">
        <PageTransition transitionKey={currentPage}>
          {currentPage === "settings" ? (
          /* Settings Screen: Cài đặt */
          <StayeaSettingsPage onNavigate={handleNavigate} />
        ) : currentPage === "flight-booking" ? (
          /* Flight Booking Screen: Đặt vé máy bay đến Phú Quốc */
          <StayeaFlightBookingPage onNavigate={handleNavigate} />
        ) : currentPage === "stayea-club-claimed" ? (
          /* Stayea Club Claimed Offer Screen */
          <StayeaClubClaimedPage onNavigate={handleNavigate} />
        ) : currentPage === "stayea-club" ? (
          /* Stayea Club Screen */
          <StayeaClubPage onNavigate={handleNavigate} />
        ) : currentPage === "my-deals" ? (
          /* My Deals Screen */
          <MyDealsPage onNavigate={handleNavigate} />
        ) : currentPage === "add-payment" ? (
          /* Add Payment Method Screen */
          <AddPaymentMethodPage onNavigate={handleNavigate} />
        ) : currentPage === "payment" ? (
          /* Payment Methods & Billing Screen */
          <PaymentMethodsPage onNavigate={handleNavigate} />
        ) : currentPage === "account-info" ? (
          /* Account Info / Personal Information Screen */
          <AccountInfoPage onNavigate={handleNavigate} />
        ) : currentPage === "reviews" ? (
          /* Reviews Screen */
          <MyReviewsPage onNavigate={handleNavigate} />
        ) : currentPage === "favorites" ? (
          /* Favorites Screen */
          <FavoritesPage onNavigate={handleNavigate} />
        ) : currentPage === "plans" ? (
          /* My Plans & Itinerary Screen */
          <MyPlansPage onNavigate={handleNavigate} />
        ) : currentPage === "new-booking" ? (
          /* New Service Booking Screen */
          <NewBookingPage onNavigate={handleNavigate} />
        ) : currentPage === "bookings" ? (
          /* Service Bookings Management Screen */
          <BookingsPage onNavigate={handleNavigate} />
        ) : currentPage === "profile" ? (
          /* User Profile & Account Dashboard Screen */
          <ProfilePage onNavigate={handleNavigate} />
        ) : currentPage === "login" ? (
          /* Authentication Screen - Login Mode */
          <AuthPage initialMode="login" onNavigate={handleNavigate} />
        ) : currentPage === "register" ? (
          /* Authentication Screen - Register Mode */
          <AuthPage initialMode="register" onNavigate={handleNavigate} />
        ) : currentPage === "deals" ? (
          /* Deals & Promotions Listing Screen */
          <DealsListingPage onNavigate={handleNavigate} initialTab={activeDealsCategory} />
        ) : currentPage === "transport" ? (
          /* Transportation Listing Screen */
          <TransportListingPage onNavigate={handleNavigate} initialTab={activeTransportCategory} />
        ) : currentPage === "phu-quoc" ? (
          /* Khám phá Phú Quốc Listing Screen */
          <PhuQuocListingPage onNavigate={handleNavigate} initialCategory={activeExploreCategory} />
        ) : currentPage === "packages" ? (
          /* Packages & Tours Listing Screen */
          <PackageListingPage onNavigate={handleNavigate} initialAudience={activePackageAudience} />
        ) : currentPage === "experience" ? (
          /* Experience Listing Screen */
          <ExperienceListingPage onNavigate={handleNavigate} initialCategory={activeExperienceCategory} />
        ) : currentPage === "service-detail" ? (
          /* Comprehensive Service Detail Screen */
          <ServiceDetailPage
            key={selectedServiceItem?.item?.id || "loading"}
            type={selectedServiceItem?.type || "stay"}
            item={selectedServiceItem?.item}
            onBack={() => {
              const backRoute = selectedServiceItem?.type === "experience"
                ? "experience"
                : selectedServiceItem?.type === "package"
                ? "packages"
                : selectedServiceItem?.type === "transport"
                ? "transport"
                : "stay"
              if (window.location.search.includes("start=")) window.location.assign(carrySearch("/" + backRoute, window.location.search))
              else handleNavigate(backRoute)
            }}
            onNavigate={handleNavigate}
          />
        ) : currentPage === "stay" ? (
          /* Villa & Accommodations Listing Screen */
          <StayListingPage onNavigate={handleNavigate} initialCategory={activeStayCategory} />
        ) : currentPage === "partner" ? (
          <>
            {/* 1. Hero Section: "Hợp tác cùng STAYEA" */}
            <PartnerHero onGoToPartnerHub={() => setCurrentPage("partner-portal")} />

            {/* 2. Benefits: 8-card grid */}
            <PartnerBenefits />

            {/* 3. Partner Categories: 6 categories */}
            <PartnerCategories />

            {/* 4. Process: 4-step journey */}
            <PartnerProcess />

            {/* 5. Values, Transparency & FAQ + Registration Form */}
            <PartnerTransparencyAndForm />
          </>
        ) : currentPage === "host" ? (
          <>
            {/* 1. Host Hero: Luxury Infinity Pool Banner + 4 Pillars */}
            <HostHero />

            {/* 2. Host Benefits: 8 Benefits Grid */}
            <HostBenefits />

            {/* 3. Host Process: 4-Step Process */}
            <HostProcess />

            {/* 4. Host Values, Accommodations, Transparency + Register Form */}
            <HostPartnershipAndForm />

            {/* 5. Host FAQs: 4 Accordion Cards */}
            <HostFaq />
          </>
        ) : currentPage === "about" ? (
          <>
            {/* 2. Hero Section: "STAYEA – Hơn cả một nơi lưu trú..." */}
            <AboutHero />

            {/* 3. Story Section: "Từ tình yêu Phú Quốc đến một hành trình ý nghĩa" */}
            <AboutStory />

            {/* 4. Principles Section: "Tầm nhìn – Sứ mệnh – Giá trị cốt lõi" */}
            <AboutPrinciples />

            {/* 5. Team Section: "Đội ngũ của chúng tôi" */}
            <AboutTeam />

            {/* 6. Conversion Section: 3 cards (Club, Host, Partner) */}
            <AboutConversion onNavigate={handleNavigate} />
          </>
        ) : (
          <>
            {/* Home Screen: Redesigned Balanced Banner */}
            <StayeaHero onNavigate={handleNavigate} />
            <AccommodationSection onNavigate={handleNavigate} />
            <ExperiencesAndPackagesSection onNavigate={handleNavigate} />
            <ExploreSection onNavigate={handleNavigate} />
            <TransportationSection onNavigate={handleNavigate} />
            <PromosAndPartnersSection onNavigate={handleNavigate} />
          </>
        )}
        </PageTransition>
      </main>

      {/* Luxury Dark Footer */}
      <StayeaFooter
        variant={currentPage === "home" ? "default" : "about"}
        onNavigate={handleNavigate}
      />

      {/* Floating AI Concierge VIP Assistant */}
      <div className={currentPage === "flight-booking" ? "hidden lg:contents" : "contents"}>
        <AiConciergeWidget />
      </div>
    </div>
  )
}

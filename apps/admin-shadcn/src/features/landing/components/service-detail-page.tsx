"use client"

import { bookingSearch, calendarDay } from "../booking-search"
import { useBookingSubmission } from "@/features/landing/use-booking-submission"
import { useStayeaRealtime } from "@/lib/stayea-realtime"
import { getToken, getUser } from "@/lib/token"
import { RichTextPreview } from "@/features/partner-portal/components/rich-text-preview"
import * as React from "react"
import { toast } from "sonner"
import Image from "next/image"
import {
  ArrowLeft,
  Share2,
  Heart,
  Star,
  MapPin,
  Clock,
  Sparkles,
  CheckCircle2,
  Check,
  ChevronRight,
  ChevronLeft,
  X,
  FileCheck,
  Baby,
  Bus,
  Compass,
  MessageCircle,
  Navigation,
  PhoneCall,
  Plane,
  ShieldCheck,
  Users,
  Utensils,
  Palmtree,
  Ticket,
} from "lucide-react"

import { stayeaApi } from "@/lib/stayea-api-service"

export type ServiceType = "stay" | "experience" | "package" | "transport"

export interface ServiceDetailPayload {
  readonly type: ServiceType
  readonly item: any
}

interface ServiceDetailPageProps {
  readonly type?: ServiceType
  readonly item?: any
  readonly onBack?: () => void
  readonly onNavigate?: (item: string, subCategory?: string, itemData?: any) => void
}

// Category names in Vietnamese
const CATEGORY_TITLES: Record<ServiceType, { label: string; route: string }> = {
  stay: { label: "Lưu trú", route: "stay" },
  experience: { label: "Trải nghiệm", route: "experience" },
  package: { label: "Gói hành trình", route: "packages" },
  transport: { label: "Di chuyển", route: "transport" },
}

function formatCurrency(val: number): string {
  return new Intl.NumberFormat("vi-VN").format(val) + " đ"
}

// iVIVU-style Phú Quốc key landmarks & proximity data
export interface LandmarkItem {
  readonly name: string
  readonly distance: string
  readonly duration: string
  readonly desc: string
  readonly icon: "plane" | "bus" | "ferry" | "park" | "food" | "beach"
}

const PHU_QUOC_LANDMARKS: LandmarkItem[] = [
  {
    name: "Sân bay Quốc tế Phú Quốc (PQC)",
    distance: "32 km",
    duration: "40 phút",
    desc: "Hỗ trợ đón tiễn bằng xe riêng hoặc taxi công nghệ",
    icon: "plane",
  },
  {
    name: "Quần thể Grand World (Thành phố không ngủ)",
    distance: "2.1 km",
    duration: "5 phút",
    desc: "Xe điện VinBus hoạt động đưa đón miễn phí 24/7",
    icon: "bus",
  },
  {
    name: "Công viên VinWonders & Safari Phú Quốc",
    distance: "1.8 km",
    duration: "4 phút",
    desc: "Xe điện đưa đón miễn phí tần suất 15 phút/chuyến",
    icon: "park",
  },
  {
    name: "Chợ đêm Dương Đông & Dinh Cậu",
    distance: "26 km",
    duration: "35 phút",
    desc: "Trung tâm mua sắm và thưởng thức hải sản đêm sầm uất",
    icon: "food",
  },
  {
    name: "Thị trấn Hoàng Hôn & Cáp treo Hòn Thơm",
    distance: "48 km",
    duration: "55 phút",
    desc: "Show diễn Kiss of the Sea & Cầu Hôn Kiss Bridge",
    icon: "ferry",
  },
  {
    name: "Bãi Sao & Bãi Khem Nam Đảo",
    distance: "52 km",
    duration: "60 phút",
    desc: "Top bãi biển bờ cát trắng mịn như kem đẹp nhất hành tinh",
    icon: "beach",
  },
]

// STAYEA Concierge insider tips
const STAYEA_CONCIERGE_TIPS = [
  {
    title: "Khoảnh khắc Hoàng hôn Biển tuyệt mỹ",
    content: "Bờ biển Bãi Dài và Gành Dầu là vị trí ngắm hoàng hôn đỏ cam đẹp nhất đảo từ 17:15 - 18:00. Bạn nên chọn bàn sát biển hoặc ban công villa trước 17:00.",
  },
  {
    title: "Di chuyển thông minh với VinBus 0đ",
    content: "Tuyến xe buýt điện VinBus hoạt động miễn phí xuyên suốt kết nối Sân bay ↔ Grand World ↔ VinWonders, giúp bạn di chuyển cực kỳ êm ái và tiết kiệm.",
  },
  {
    title: "Đặc quyền Hội viên STAYEA Club",
    content: "Hỗ trợ ưu tiên nhận phòng sớm từ 12:00 hoặc trả phòng muộn đến 14:00 (tùy tình trạng phòng thực tế) và tích điểm Stayea Point đổi quà tặng trải nghiệm.",
  },
]

export interface RatePlanItem {
  readonly id: string
  readonly name: string
  readonly badge: string
  readonly badgeColor: string
  readonly multiplier: number
  readonly perks: string[]
  readonly cancellation: string
}

function renderLandmarkIcon(icon: LandmarkItem["icon"]) {
  switch (icon) {
    case "plane":
      return <Plane className="w-4 h-4 text-blue-600" />
    case "bus":
      return <Bus className="w-4 h-4 text-emerald-600" />
    case "food":
      return <Utensils className="w-4 h-4 text-amber-600" />
    case "beach":
      return <Palmtree className="w-4 h-4 text-cyan-600" />
    case "park":
      return <Ticket className="w-4 h-4 text-rose-600" />
    case "ferry":
      return <Navigation className="w-4 h-4 text-purple-600" />
    default:
      return <Compass className="w-4 h-4 text-slate-600" />
  }
}

export function ServiceDetailPage({
  type = "stay",
  item,
  onBack,
  onNavigate,
}: ServiceDetailPageProps) {
  // Keep a neutral shape while an item is loaded from its catalog ID.
  const submitBooking = useBookingSubmission()
  const fallbackEmptyItem = React.useMemo(() => ({
    id: "",
    title: "",
    type: "Lưu trú",
    location: "",
    rating: 0,
    reviewsCount: 0,
    pricePerNight: 0,
    price: 0,
    formattedPrice: "0 đ",
    imageUrl: "",
    amenities: [],
    categoryId: "all",
    area: "Phú Quốc",
  }), [])

  // Resolve item fallback if none provided
  const activeItem = React.useMemo(() => {
    if (item) return item
    return fallbackEmptyItem
  }, [item, type, fallbackEmptyItem])

  // Gallery images array
  const galleryImages = React.useMemo(() => {
    if (!activeItem) return []
    if (Array.isArray(activeItem.gallery) && activeItem.gallery.length > 0) {
      return activeItem.gallery.slice(0, 5)
    }
    const mainPhoto = activeItem.imageUrl
    return [mainPhoto, ...(Array.isArray(activeItem.gallery) ? activeItem.gallery : [])]
      .filter((photo: unknown): photo is string => typeof photo === "string" && photo.length > 0)
      .slice(0, 5)
  }, [activeItem?.imageUrl, activeItem?.gallery, type])

  // UI state
  const [isWishlisted, setIsWishlisted] = React.useState(false)
  const [relatedItems, setRelatedItems] = React.useState<any[]>([])
  React.useEffect(() => {
    if (!getToken()) return
    let isMounted = true
    stayeaApi.getUserFavorites().then((items) => {
      if (isMounted) setIsWishlisted(items.some((favorite: any) => favorite.itemId === activeItem.id))
    }).catch(() => {})
    return () => { isMounted = false }
  }, [activeItem.id])

  const handleToggleFavorite = async () => {
    if (isWishlisted) {
      const removed = await stayeaApi.removeFavorite(activeItem.id)
      if (!removed) {
        toast.error("Không thể bỏ lưu dịch vụ.")
        return
      }
      setIsWishlisted(false)
      return
    }
    const saved = await stayeaApi.addFavorite({
      itemId: activeItem.id,
      itemType: type,
      title: activeItem.title,
      imageUrl: activeItem.imageUrl,
      price: baseUnitPrice,
      location: activeItem.location,
      rating: activeItem.rating,
    })
    if (!saved) {
      toast.error("Vui lòng đăng nhập để lưu dịch vụ.")
      return
    }
    setIsWishlisted(true)
  }
  const [copiedLink, setCopiedLink] = React.useState(false)
  const [galleryModalOpen, setGalleryModalOpen] = React.useState(false)
  const [currentGalleryIndex, setCurrentGalleryIndex] = React.useState(0)
  const [selectedVariantIndex, setSelectedVariantIndex] = React.useState(0)
  const [galleryCategory, setGalleryCategory] = React.useState<string>("all")

  // Booking calculations & dates
  const [search] = React.useState(() => bookingSearch(typeof window === "undefined" ? "" : window.location.search))
  const [checkInDate, setCheckInDate] = React.useState(search.start)
  const [checkOutDate, setCheckOutDate] = React.useState(search.end)
  const [adultCount, setAdultCount] = React.useState(search.adults)
  const [childCount, setChildCount] = React.useState(type === "stay" ? search.children : 0)
  const [childAges, setChildAges] = React.useState<number[]>(() => {
    const values = typeof window === "undefined" ? [] : new URLSearchParams(window.location.search).get("ages")?.split(",") || []
    return Array.from({length: childCount}, (_, i) => {
      const age = Number(values[i])
      return Number.isInteger(age) && age >= 0 && age <= 11 ? age : 3
    })
  })
  const [vehicleQuantity, setVehicleQuantity] = React.useState(search.quantity)

  const handleChildCountChange = (newCount: number) => {
    const count = Math.max(0, Math.min(15, newCount))
    setChildCount(count)
    setChildAges((prev) => {
      if (count > prev.length) {
        return [...prev, ...Array(count - prev.length).fill(3)]
      }
      return prev.slice(0, count)
    })
  }

  const handleChildAgeChange = (index: number, newAge: number) => {
    setChildAges((prev) => {
      const updated = [...prev]
      updated[index] = newAge
      return updated
    })
  }

  // Booking Modal
  const [bookingModalOpen, setBookingModalOpen] = React.useState(false)
  const [bookingSuccess, setBookingSuccess] = React.useState(false)
  const [confirmedAmount, setConfirmedAmount] = React.useState<number | null>(null)
  const [bookingCode, setBookingCode] = React.useState("")
  const [customerName, setCustomerName] = React.useState("")
  const [customerPhone, setCustomerPhone] = React.useState("")
  const [customerEmail, setCustomerEmail] = React.useState("")

  // Auto fill customer information if user is authenticated
  React.useEffect(() => {
    stayeaApi.getProfile().then((u) => {
      if (u) {
        if (u.displayName || u.name) setCustomerName(u.displayName || u.name)
        if (u.phone) setCustomerPhone(u.phone)
        if (u.email) setCustomerEmail(u.email)
      }
    }).catch(() => {})
  }, [])
  const [customerNotes, setCustomerNotes] = React.useState(() => {
    const pickup = typeof window !== "undefined" && type === "transport" && new URLSearchParams(window.location.search).get("pickup")
    return pickup ? "Điểm nhận mong muốn: " + pickup : ""
  })
  const [paymentMethod, setPaymentMethod] = React.useState("vietqr")

  // Copy share link with deep-link query params
  const handleShare = () => {
    if (typeof window !== "undefined") {
      const shareUrl = `${window.location.origin}/service-detail?type=${type}&id=${encodeURIComponent(activeItem.id || "")}`
      navigator.clipboard?.writeText(shareUrl)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2500)
    }
  }

  // Update document title for SEO & browser tab consistency
  React.useEffect(() => {
    if (typeof document === "undefined" || !activeItem?.title) return
    const originalTitle = document.title
    document.title = `${activeItem.title} | STAYEA Phú Quốc`
    return () => {
      document.title = originalTitle
    }
  }, [activeItem?.title])

  // Calculate nights
  const numberOfNights = React.useMemo(() => {
    try {
      const d1 = new Date(checkInDate).getTime()
      const d2 = new Date(checkOutDate).getTime()
      const diffDays = Math.ceil((d2 - d1) / (1000 * 3600 * 24))
      return diffDays > 0 ? diffDays : 1
    } catch {
      return 3
    }
  }, [checkInDate, checkOutDate])

  const currentRatePlan: RatePlanItem = {
    id: "standard", name: "Giá lưu trú của cơ sở", badge: "", badgeColor: "", multiplier: 1,
    perks: [], cancellation: activeItem.cancellationPolicy || activeItem.attributes?.cancellationPolicy || "Liên hệ cơ sở để xác nhận điều kiện hủy.",
  }
  const totalGuests = adultCount + childCount

  // Unit price extraction
  const baseUnitPrice = React.useMemo(() => {
    if (activeItem.pricePerNight) return activeItem.pricePerNight
    if (activeItem.price) return activeItem.price
    return 0
  }, [activeItem])

  // Only show the price and option stored for this catalog record.
  const roomVariants = React.useMemo(() => {
    const attributes = activeItem.attributes || activeItem
    return [
      {
        name: activeItem.title,
        desc: activeItem.description || "",
        multiplier: 1,
        specs: [attributes.maxGuests ? `${attributes.maxGuests} khách` : null, attributes.bedrooms ? `${attributes.bedrooms} phòng ngủ` : null, attributes.duration].filter(Boolean).join(" · "),
      },
    ]
  }, [activeItem])

  const currentMultiplier = (roomVariants[selectedVariantIndex]?.multiplier || 1) * (type === "stay" ? (currentRatePlan?.multiplier || 1) : 1)
  const adjustedUnitPrice = Math.round(baseUnitPrice * currentMultiplier)

  // Calculations & Promo
  const supplyBooking = type === "stay" || type === "transport"
  const normalizedUnit = String(activeItem.priceUnit || activeItem.unit || "ngày").normalize("NFC")
  const byTrip = type === "transport" && !/ngày|day/i.test(normalizedUnit)
  const endDate = byTrip ? checkInDate : checkOutDate
  const unitsCount = type === "stay" || (type === "transport" && !byTrip) ? numberOfNights : type === "experience" ? totalGuests : 1
  const quantity = type === "transport" && !byTrip ? vehicleQuantity : 1
  React.useEffect(() => {
    if (!supplyBooking || !activeItem.id || window.location.pathname !== "/service-detail") return
    const url = new URL(window.location.href)
    if (url.searchParams.get("id") !== activeItem.id) return
    for (const [key, value] of Object.entries({start: checkInDate, end: endDate, adults: adultCount, children: childCount, ages: childAges.join(","), quantity})) {
      url.searchParams.set(key, String(value))
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url)
  }, [supplyBooking, activeItem.id, checkInDate, endDate, adultCount, childCount, childAges, quantity])
  const invalidSelection = !checkInDate || !endDate || endDate < checkInDate || (type === "stay" && endDate === checkInDate)
    ? "Vui lòng kiểm tra lại ngày nhận và ngày trả."
    : !Number.isInteger(quantity) || quantity < 1 || quantity > 99 ? "Chọn từ 1 đến 99 xe." : undefined
  const quoteKey = new URLSearchParams({ kind: type, id: activeItem.id || "", start: checkInDate, end: endDate, guests: String(totalGuests), quantity: String(quantity) }).toString()
  const [quote, setQuote] = React.useState<{ key: string; amount?: number; error?: string } | null>(null)
  const [quoteRevision, setQuoteRevision] = React.useState(0)
  React.useEffect(() => {
    if (!supplyBooking || !activeItem.id || invalidSelection) return
    const controller = new AbortController()
    fetch(`/api/stayea/bookings/availability?${quoteKey}`, { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.detail || body.message || "Không thể kiểm tra lịch.")
        setQuote({ key: quoteKey, amount: body.amount })
      }).catch(error => {
        if (!controller.signal.aborted) setQuote({ key: quoteKey, error: error.message })
      })
    return () => controller.abort()
  }, [quoteKey, supplyBooking, quoteRevision, activeItem.id, invalidSelection])
  const liveAmount = quote?.key === quoteKey ? quote.amount : undefined
  const supplyError = supplyBooking ? invalidSelection || (quote?.key === quoteKey ? quote.error : undefined) : undefined
  const isCheckingSupply = supplyBooking && liveAmount === undefined && !supplyError
  const waitingForSupply = supplyBooking && liveAmount === undefined
  const subtotal = liveAmount ?? adjustedUnitPrice * unitsCount
  const childSurchargePerUnit =
    supplyBooking
      ? 0
      : childAges.reduce((sum, age) => sum + (age < 4 ? 0 : age <= 11 ? 250_000 : 550_000), 0)
  const childSurchargeTotal = childSurchargePerUnit * (type === "stay" ? numberOfNights : 1)
  const totalAmount = subtotal + childSurchargeTotal

  // Zero-F5 Realtime: auto-refresh availability when partner updates inventory or Admin verifies fleet/service
  const currentUserId = React.useMemo(() => {
    const u = getUser() as { id?: string } | null
    return u?.id || null
  }, [])
  useStayeaRealtime(
    supplyBooking && activeItem.id ? `public:service:${activeItem.id}` : null,
    {
      "availability:changed": () => setQuoteRevision((v) => v + 1),
    },
    { onSync: () => setQuoteRevision((v) => v + 1) }
  )
  const [sepayPaidLive, setSepayPaidLive] = React.useState(false)
  const activeBookingCodeRef = React.useRef("")
  useStayeaRealtime(
    currentUserId ? `user:${currentUserId}` : null,
    {
      "payment:updated": (data) => {
        const expectedCode = activeBookingCodeRef.current
        if (
          data?.paymentStatus === "paid" &&
          expectedCode &&
          data?.bookingCode === expectedCode
        ) {
          setSepayPaidLive(true)
        }
      },
    }
  )

  const [voucherCodeInput, setVoucherCodeInput] = React.useState("")
  const [referralCodeInput, setReferralCodeInput] = React.useState("")
  const [appliedReferral, setAppliedReferral] = React.useState<{
    referralCode: string
    discountPercent: number
    maxDiscountVnd: number
  } | null>(null)
  const [airportTransferAddon, setAirportTransferAddon] = React.useState<"sedan_4" | "suv_7" | null>(null)
  const [appliedPromo, setAppliedPromo] = React.useState<{
    code: string
    discountAmount: number
    finalAmount: number
    title?: string
  } | null>(null)
  const [promoError, setPromoError] = React.useState<string | null>(null)
  const [isCheckingPromo, setIsCheckingPromo] = React.useState(false)
  const [paymentSession, setPaymentSession] = React.useState<{
    qrCodeUrl?: string
    transactionRef?: string
    amount?: number
    paymentInstructions?: {
      bankName?: string
      accountNumber?: string
      accountName?: string
      transferContent?: string
    }
  } | null>(null)

  React.useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const savedRef = window.localStorage.getItem("stayea_ref_code")
      if (savedRef) {
        setReferralCodeInput(savedRef)
        stayeaApi.validateReferralCode(savedRef).then((res) => {
          if (res?.isValid && res.referralCode) {
            setAppliedReferral({
              referralCode: res.referralCode,
              discountPercent: res.discountPercent ?? 5,
              maxDiscountVnd: res.maxDiscountVnd ?? 150_000,
            })
          }
        }).catch(() => {})
      }
    } catch {}
  }, [])

  const addonPrice =
    (type === "stay" || type === "package") && airportTransferAddon === "sedan_4"
      ? 220_000
      : (type === "stay" || type === "package") && airportTransferAddon === "suv_7"
        ? 280_000
        : 0

  const subtotalWithAddon = totalAmount + addonPrice
  const referralDiscountAmount = appliedReferral
    ? Math.min(Math.round((subtotalWithAddon * appliedReferral.discountPercent) / 100), appliedReferral.maxDiscountVnd)
    : 0

  const payableAmount =
    Math.max(0, (appliedPromo ? Math.max(0, appliedPromo.finalAmount) : totalAmount) + addonPrice - referralDiscountAmount)

  const handleApplyPromoCode = async () => {
    const code = voucherCodeInput.trim().toUpperCase()
    if (!code) {
      setAppliedPromo(null)
      setPromoError(null)
      return
    }
    setIsCheckingPromo(true)
    setPromoError(null)
    try {
      const res = await stayeaApi.validatePromo(code, totalAmount, type)
      if (res?.isValid) {
        const discountAmount = Number(res.discountAmount || 0)
        const finalAmount =
          res.finalAmount !== undefined ? Number(res.finalAmount) : Math.max(0, totalAmount - discountAmount)
        setAppliedPromo({
          code,
          discountAmount,
          finalAmount,
          title: res.promotion?.title,
        })
      } else {
        setAppliedPromo(null)
        setPromoError(res?.message || "Mã ưu đãi không hợp lệ hoặc chưa đủ điều kiện.")
      }
    } catch {
      setAppliedPromo(null)
      setPromoError("Không thể kiểm tra mã ưu đãi lúc này.")
    } finally {
      setIsCheckingPromo(false)
    }
  }

  // Handle open booking modal
  const handleOpenBooking = () => {
    setConfirmedAmount(null)
    setBookingCode("")
    activeBookingCodeRef.current = ""
    setSepayPaidLive(false)
    setBookingSuccess(false)
    setPaymentSession(null)
    setBookingModalOpen(true)
  }

  const [isSubmittingBooking, setIsSubmittingBooking] = React.useState(false)
  const [bookingSuccessMessage, setBookingSuccessMessage] = React.useState("")

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmittingBooking(true)
    try {
      const result = await submitBooking({
        bookingType: type,
        title: activeItem.title,
        destination: activeItem.location || activeItem.area || "Phú Quốc",
        startDate: checkInDate,
        endDate,
        guestCount: totalGuests,
        quantity,
        totalAmount: payableAmount,
        voucherCode: appliedPromo?.code || undefined,
        paymentMethod: paymentMethod,
        details: {
          stayId: type === "stay" ? activeItem.id : undefined,
          experienceId: type === "experience" ? activeItem.id : undefined,
          packageId: type === "package" ? activeItem.id : undefined,
          referralCode: appliedReferral?.referralCode || referralCodeInput.trim() || undefined,
          airportTransferAddon:
            type === "stay" || type === "package" ? airportTransferAddon : null,
          roomType: roomVariants[selectedVariantIndex]?.name,
          ratePlan: currentRatePlan?.name,
          ratePlanId: currentRatePlan?.id,
          adultCount,
          childCount,
          childAges,
          expectedBaseAmount: liveAmount,
          serviceId: type === "transport" ? activeItem.id : undefined,
          nightCount: numberOfNights,
          metadata: { catalogItemId: activeItem.id, serviceType: type },
          contactInfo: {
            fullName: customerName,
            email: customerEmail,
            phone: customerPhone,
            note: customerNotes,
          },
        },
      })

      if (result.success) {
        setConfirmedAmount(result.totalAmount)
        setBookingCode(result.bookingCode)
        activeBookingCodeRef.current = result.bookingCode || ""
        setBookingSuccessMessage(result.message || "Đặt dịch vụ thành công!")
        if (result.transfer) setPaymentSession(result.transfer)
        else if (result.totalAmount > 0 && result.id && paymentMethod !== "checkin") {
          try {
            const gatewayProvider = paymentMethod === "card" ? "credit_card" : (paymentMethod as any)
            const session = await stayeaApi.initiatePayment({
              bookingId: result.id,
              gatewayProvider,
            })
            if (session) setPaymentSession(session)
          } catch {
            // fallback gracefully to server booking code display
          }
        }
        setBookingSuccess(true)
      } else {
        setQuoteRevision(n => n + 1)
        toast.error(result.message || "Không thể khởi tạo đặt chỗ. Vui lòng thử lại.")
      }
    } catch (err: any) {
      toast.error("Đã xảy ra lỗi khi gửi yêu cầu đặt dịch vụ: " + (err?.message || "Vui lòng thử lại sau."))
    } finally {
      setIsSubmittingBooking(false)
    }
  }

  React.useEffect(() => {
    let isMounted = true
    const loadRelated = async () => {
      try {
        const response = type === "stay"
          ? await stayeaApi.getAccommodations({ limit: 5 })
          : type === "experience"
            ? await stayeaApi.getExperiences({ limit: 5 })
            : type === "package"
              ? await stayeaApi.getPackages({ limit: 5 })
              : await stayeaApi.getCatalogServices({ type: "transport" })
        const items = Array.isArray(response) ? response : response.items || []
        if (!isMounted) return
        setRelatedItems(items.filter((entry: any) => entry.id !== activeItem.id).slice(0, 4).map((entry: any) => {
          const imageUrl = entry.imageUrl || entry.images?.[0] || ""
          const price = Number(entry.pricePerNight || entry.price || 0)
          return { ...entry, imageUrl, price, pricePerNight: price, formattedPrice: formatCurrency(price), rating: Number(entry.rating || 0) }
        }))
      } catch {
        if (isMounted) setRelatedItems([])
      }
    }
    void loadRelated()
    return () => { isMounted = false }
  }, [activeItem.id, type])

  if (!activeItem.id) {
    return (
      <div className="min-h-screen bg-[#FBFBFA] flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-xl font-bold text-slate-900 mb-2">Chưa có thông tin dịch vụ</h2>
        <p className="text-sm text-slate-500 mb-6">Dịch vụ này hiện chưa có dữ liệu hoặc đã được gỡ bỏ để cập nhật mới.</p>
        <button
          type="button"
          onClick={onBack || (() => onNavigate?.("home"))}
          className="px-5 py-2.5 rounded-xl bg-[#0c3b40] text-white text-xs font-semibold cursor-pointer"
        >
          Quay lại trang chủ
        </button>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FBFBFA] text-slate-800 pb-20">
      {/* 1. Breadcrumbs & Top Navigation Bar */}
      <div className="bg-white border-b border-slate-200/80 sticky top-0 z-30 backdrop-blur-md bg-white/95">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-500 overflow-hidden">
            <button
              type="button"
              onClick={onBack || (() => onNavigate?.(CATEGORY_TITLES[type].route))}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#0c3b40] transition-colors p-1 rounded-md hover:bg-slate-100 shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Quay lại</span>
            </button>
            <span className="text-slate-300">/</span>
            <button
              type="button"
              onClick={() => onNavigate?.("home")}
              className="hover:text-slate-900 transition-colors shrink-0"
            >
              Trang chủ
            </button>
            <span className="text-slate-300">/</span>
            <button
              type="button"
              onClick={() => onNavigate?.(CATEGORY_TITLES[type].route)}
              className="hover:text-slate-900 transition-colors shrink-0"
            >
              {CATEGORY_TITLES[type].label}
            </button>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-900 truncate max-w-[180px] sm:max-w-[280px]">
              {activeItem.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShare}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Share2 className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Chia sẻ</span>
              {copiedLink && (
                <span className="absolute -bottom-8 right-0 bg-slate-900 text-white text-[10px] px-2 py-0.5 rounded shadow-md whitespace-nowrap animate-in fade-in">
                  Đã sao chép liên kết!
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleToggleFavorite()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all ${
                isWishlisted
                  ? "border-rose-200 bg-rose-50 text-rose-600"
                  : "border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isWishlisted ? "fill-rose-500 text-rose-500" : "text-slate-500"}`} />
              <span className="hidden sm:inline">{isWishlisted ? "Đã lưu" : "Lưu"}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        {/* 2. Header Title & Badges */}
        <div className="mb-5">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {(activeItem.badge || activeItem.isFeatured) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
                <Sparkles className="w-3 h-3 text-emerald-500" />
                <span>{typeof activeItem.badge === "string" ? activeItem.badge : activeItem.badge?.text || "Nổi bật"}</span>
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
            {activeItem.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 mt-2.5 text-xs sm:text-sm text-slate-600">
            <div className="flex items-center gap-1 font-bold text-slate-900">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>{Number(activeItem.rating || 0).toFixed(1)}</span>
              <span className="text-slate-500 font-normal underline cursor-pointer ml-0.5">
                ({activeItem.reviewsCount || 0} đánh giá)
              </span>
            </div>
            <span className="text-slate-300">·</span>
            <div className="flex items-center gap-1 text-slate-600">
              <MapPin className="w-4 h-4 text-[#0c3b40] shrink-0" />
              <span>{activeItem.location || activeItem.area || ""}</span>
              <span className="text-[#0c3b40] underline font-medium cursor-pointer ml-1">Xem vị trí</span>
            </div>
          </div>
        </div>

        {/* 3. Luxury Photo Gallery (adapts cleanly for 1 photo vs multi-photo) */}
        <div className="relative rounded-2xl sm:rounded-3xl overflow-hidden bg-slate-100 shadow-xs border border-slate-200/80 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 h-[340px] sm:h-[420px] lg:h-[480px]">
            {/* Main Hero Photo (Full width when single image, 2 cols when multi-image) */}
            <div
              className={`relative ${galleryImages.length <= 1 ? "md:col-span-4" : "md:col-span-2"} h-full cursor-pointer group overflow-hidden`}
              onClick={() => {
                setCurrentGalleryIndex(0)
                setGalleryModalOpen(true)
              }}
            >
              {galleryImages[0] ? <Image src={galleryImages[0]} alt={activeItem.title} fill priority className="object-cover group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none transition-transform duration-200 ease-out" sizes={galleryImages.length <= 1 ? "100vw" : "(max-width: 768px) 100vw, 50vw"} /> : <div className="absolute inset-0 bg-slate-100" />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            </div>

            {/* 4 Supporting Photos in 2x2 grid (only shown when > 1 image) */}
            {galleryImages.length > 1 && (
              <div className="hidden md:grid md:col-span-2 grid-cols-2 gap-2 h-full">
                {galleryImages.slice(1, 5).map((img: string, idx: number) => (
                  <div
                    key={`grid-photo-${img}`}
                    className="relative h-full cursor-pointer group overflow-hidden bg-slate-100"
                    onClick={() => {
                      setCurrentGalleryIndex(idx + 1)
                      setGalleryModalOpen(true)
                    }}
                  >
                    <Image
                      src={img}
                      alt={`${activeItem.title} ảnh ${idx + 2}`}
                      fill
                      className="object-cover group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none transition-transform duration-200 ease-out"
                      sizes="25vw"
                    />
                    <div className="absolute inset-0 bg-black/10 group-hover:bg-transparent transition-colors" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Floating 'View All Photos' Button */}
          {galleryImages.length > 0 && <button
            type="button"
            onClick={() => {
              setCurrentGalleryIndex(0)
              setGalleryModalOpen(true)
            }}
            className="absolute bottom-4 right-4 z-10 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/90 hover:bg-white text-slate-900 font-semibold text-xs shadow-md backdrop-blur-md transition-all active:scale-95 border border-slate-200/80"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#0c3b40]" />
            <span>Xem ảnh ({galleryImages.length})</span>
          </button>}
        </div>

        {/* 4. Main 2-Column Content Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-12 items-start">
          {/* LEFT COLUMN: Narrative, Specs, Amenities, Variants, Host, Reviews (8 cols) */}
          <div className="lg:col-span-7 xl:col-span-8 space-y-8">
            {/* C. Catalog description */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 mb-3">Mô tả dịch vụ</h2>
              {activeItem.description ? (
                <RichTextPreview
                  content={String(activeItem.description)}
                  className="text-xs sm:text-sm text-slate-600 leading-relaxed"
                />
              ) : (
                <p className="text-xs sm:text-sm text-slate-500">Chưa có mô tả cho dịch vụ này.</p>
              )}
            </div>

            {/* D. Selectable Room / Package / Service Variants */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">Dịch vụ được chọn</h2>
                <span className="text-[11px] text-slate-500 font-medium">Giá cập nhật trực tiếp vào bảng tính</span>
              </div>

              <div className="space-y-3">
                {roomVariants.map((variant, idx) => {
                  const isSelected = selectedVariantIndex === idx
                  const variantPrice = Math.round(baseUnitPrice * variant.multiplier)
                  return (
                    <div
                      key={variant.name}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedVariantIndex(idx)}
                      onKeyDown={(e) => { if (e.key === 'Enter') setSelectedVariantIndex(idx) }}
                      className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                        isSelected
                          ? "border-[#0c3b40] bg-[#0c3b40]/5 ring-1 ring-[#0c3b40]"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-5 h-5 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                              isSelected ? "border-[#0c3b40] bg-[#0c3b40] text-white" : "border-slate-300"
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-xs sm:text-sm text-slate-900">{variant.name}</h3>
                              {idx === 0 && (
                                <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                                  Phổ biến nhất
                                </span>
                              )}
                              {idx === 1 && (
                                <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded font-medium">
                                  Được đề xuất
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                              {String(variant.desc || "")
                                .replace(/\*\*(.*?)\*\*/g, "$1")
                                .replace(/__(.*?)__/g, "$1")
                                .replace(/^#{1,6}\s+/gm, "")}
                            </p>
                            <div className="text-[11px] text-slate-400 mt-1 font-medium">{variant.specs}</div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-extrabold text-sm sm:text-base text-[#0c3b40]">
                            {formatCurrency(variantPrice)}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {type === "stay"
                              ? "/ đêm"
                              : type === "experience"
                                ? "/ khách"
                                : type === "transport"
                                  ? byTrip
                                    ? "/ chuyến"
                                    : "/ ngày"
                                  : "/ gói"}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* E2. Vị trí & Khoảng cách Danh thắng Phú Quốc (iVIVU Benchmark) */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Navigation className="w-4 h-4 text-[#0c3b40]" />
                    <span>Vị trí & Khoảng cách Danh thắng Phú Quốc</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {type === "transport"
                      ? "Khoảng cách tham khảo từ khu vực giao nhận xe tại Phú Quốc"
                      : "Khoảng cách thực tế và thời gian ước tính từ cơ sở nghỉ dưỡng"}
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-[#0c3b40] bg-[#0c3b40]/5 px-2.5 py-1 rounded-full">
                  {activeItem.location || activeItem.area || "Phú Quốc"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {PHU_QUOC_LANDMARKS.map((lm, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-slate-50 hover:border-slate-200 transition-colors flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-white shadow-xs border border-slate-200/60 flex items-center justify-center shrink-0">
                      {renderLandmarkIcon(lm.icon)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-1">
                        <h4 className="font-bold text-xs text-slate-900 truncate">{lm.name}</h4>
                        <span className="text-[11px] font-extrabold text-[#0c3b40] shrink-0">
                          {lm.distance}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>Khoảng {lm.duration} di chuyển</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{lm.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* E3. Dấu ấn STAYEA & Mẹo Concierge Trải Nghiệm */}
            <div className="p-6 rounded-2xl bg-gradient-to-br from-[#0c3b40]/5 via-white to-amber-50/30 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#0c3b40]" />
                    <span>Dấu ấn STAYEA & Mẹo Concierge Đảo Ngọc</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Bí kíp độc quyền từ đội ngũ chuyên viên bản địa dành riêng cho kỳ nghỉ của bạn
                  </p>
                </div>
                <span className="text-[11px] font-bold text-amber-800 bg-amber-100/80 px-2.5 py-1 rounded-full border border-amber-200">
                  Insider Tips
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                {STAYEA_CONCIERGE_TIPS.map((tip, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-white border border-slate-200/70 shadow-xs space-y-1.5 flex flex-col justify-between"
                  >
                    <div>
                      <div className="w-6 h-6 rounded-md bg-[#0c3b40]/10 text-[#0c3b40] font-bold text-xs flex items-center justify-center mb-2">
                        0{idx + 1}
                      </div>
                      <h4 className="font-bold text-xs sm:text-sm text-slate-900 leading-snug">
                        {tip.title}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {tip.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* F. Host / Guide / Operator Info */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {activeItem.hostAvatar ? <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-slate-200 shrink-0 border border-slate-200"><Image src={activeItem.hostAvatar} alt={activeItem.hostName || ""} fill className="object-cover" /></div> : null}
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{activeItem.hostName || "Thông tin chủ dịch vụ chưa cập nhật"}</h3>
                  </div>
                </div>

              </div>
            </div>

            {/* G. Customer Reviews Breakdown */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-xl font-extrabold text-slate-900">
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                    <span>{Number(activeItem.rating || 0).toFixed(1)}</span>
                  </div>
                  <span className="text-slate-400">/ 5.0</span>
                  <span className="text-xs text-slate-500 font-medium ml-2">
                    {activeItem.reviewsCount ? `Dựa trên ${activeItem.reviewsCount} đánh giá` : "Chưa có đánh giá nào"}
                  </span>
                </div>
              </div>

              {!activeItem.reviewsCount || activeItem.reviewsCount === 0 ? <div className="py-8 text-center text-slate-500 text-xs sm:text-sm">Chưa có đánh giá nào cho dịch vụ này.</div> : null}
            </div>

            {/* H. Policies & Check-in Details */}
            <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-[#0c3b40]" />
                <span>
                  {type === "transport"
                    ? "Quy định & Chính sách thuê xe"
                    : type === "experience"
                      ? "Quy định & Chính sách trải nghiệm"
                      : "Quy định & Chính sách lưu trú"}
                </span>
              </h2>

              <p className="text-xs text-slate-600 whitespace-pre-line">{activeItem.cancellationPolicy || "Chính sách chưa được cập nhật."}</p>
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Booking Calculation Sidebar (4 cols) */}
          <div id="service-booking" className="lg:col-span-5 xl:col-span-4 lg:sticky lg:self-start top-20 scroll-mt-20">
            <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xl space-y-5">
              {/* Price Header */}
              <div className="border-b border-slate-100 pb-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="text-2xl sm:text-3xl font-extrabold text-[#0c3b40]">
                      {formatCurrency(adjustedUnitPrice)}
                    </span>
                    <span className="text-xs text-slate-500 font-normal ml-1">
                      {type === "stay"
                        ? "/ đêm"
                        : type === "experience"
                          ? "/ người"
                          : type === "transport"
                            ? byTrip
                              ? "/ chuyến"
                              : "/ ngày"
                            : "/ trọn gói"}
                    </span>
                  </div>
                  {activeItem.originalPrice ? <span className="text-xs line-through text-slate-400">{formatCurrency(Number(activeItem.originalPrice))}</span> : null}
                </div>
              </div>

              {isCheckingSupply && <p role="status" className="text-sm">Đang kiểm tra giá và lịch trống…</p>}
              {type === "transport" && !byTrip && <label className="block text-sm font-semibold">Số xe cần thuê
                <input type="number" min={1} max={99} value={vehicleQuantity || ""} onChange={e => setVehicleQuantity(Number(e.target.value))} className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2" />
              </label>}
              {/* Date & Guest Pickers */}
              <div className="space-y-3">
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    {type === "stay"
                      ? "Lịch nhận & trả phòng"
                      : type === "transport"
                        ? byTrip
                          ? "Ngày đón xe"
                          : "Lịch nhận & trả xe"
                        : "Ngày tham gia"}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">{type === "transport" ? "Ngày nhận xe" : "Nhận phòng"}</label>
                      <input
                        type="date"
                        min={calendarDay(new Date())}
                        value={checkInDate}
                        onChange={(e) => setCheckInDate(e.target.value)}
                        className="w-full text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">{type === "transport" ? "Ngày trả xe" : "Trả phòng"}</label>
                      <input
                        type="date"
                        min={checkInDate}
                        disabled={byTrip}
                        value={endDate}
                        onChange={(e) => setCheckOutDate(e.target.value)}
                        className="w-full text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg px-2 py-1.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                    </div>
                  </div>
                </div>

                {/* Adult Counter */}
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-600" />
                      <span>{type === "transport" ? "Số người đi" : "Người lớn"}</span>
                    </div>
                    <div className="text-xs text-slate-800 font-semibold mt-0.5">
                      {type === "transport" ? `${adultCount} người` : `${adultCount} khách (từ 12 tuổi)`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={adultCount <= 1}
                      onClick={() => setAdultCount((a) => Math.max(1, a - 1))}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center transition-colors text-sm"
                    >
                      -
                    </button>
                    <span className="w-5 text-center text-xs font-bold text-slate-900">{adultCount}</span>
                    <button
                      type="button"
                      disabled={adultCount >= 16}
                      onClick={() => setAdultCount((a) => Math.min(16, a + 1))}
                      className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center transition-colors text-sm"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Child Counter (for stay) */}
                {type === "stay" && (
                  <div className="space-y-2">
                    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between">
                      <div>
                        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                          <Baby className="w-3.5 h-3.5 text-amber-600" />
                          <span>Trẻ em (0 - 11 tuổi)</span>
                        </div>
                        <div className="text-xs text-slate-800 font-semibold mt-0.5">
                          {childCount} trẻ em
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={childCount <= 0}
                          onClick={() => handleChildCountChange(childCount - 1)}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center transition-colors text-sm"
                        >
                          -
                        </button>
                        <span className="w-5 text-center text-xs font-bold text-slate-900">{childCount}</span>
                        <button
                          type="button"
                          disabled={childCount >= 15}
                          onClick={() => handleChildCountChange(childCount + 1)}
                          className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center transition-colors text-sm"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Child Age Selectors if childCount > 0 */}
                    {childCount > 0 && (
                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-bold text-amber-950">
                          <span>Chọn tuổi từng bé</span>
                          <span className="text-[10px] text-amber-700 font-normal">
                            &lt;4t: 0đ · 4-11t: +250k · &ge;12t: +550k
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {childAges.map((age, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-amber-200 text-xs shadow-2xs"
                            >
                              <span className="text-[11px] font-medium text-slate-700">Bé #{idx + 1}:</span>
                              <select
                                value={age}
                                onChange={(e) => handleChildAgeChange(idx, Number(e.target.value))}
                                className="text-xs font-bold text-slate-900 bg-transparent focus:outline-hidden cursor-pointer"
                              >
                                {Array.from({ length: 18 }, (_, a) => (
                                  <option key={a} value={a}>
                                    {a} tuổi {a < 4 ? "(0đ)" : a <= 11 ? "(+250k)" : "(+550k)"}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Detailed Cost Breakdown */}
              <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>
                    {supplyBooking
                      ? `Giá theo lịch đã chọn (${quantity > 1 ? quantity + " xe × " : ""}${unitsCount} ${type === "stay" ? "đêm" : byTrip ? "chuyến" : "ngày"})`
                      : formatCurrency(adjustedUnitPrice) + " × " + unitsCount}
                  </span>
                  <span className="font-semibold text-slate-800 tabular-nums">{waitingForSupply ? "—" : formatCurrency(subtotal)}</span>
                </div>

                {/* Itemized child surcharges */}
                {childSurchargeTotal > 0 && (
                  <div className="flex justify-between text-amber-800">
                    <span>
                      Phụ thu trẻ em ({childCount} bé{type === "stay" ? ` × ${numberOfNights} đêm` : ""})
                    </span>
                    <span className="font-semibold tabular-nums">+{formatCurrency(childSurchargeTotal)}</span>
                  </div>
                )}

                <div className="flex justify-between items-baseline pt-3 border-t border-slate-200 text-slate-900">
                  <div>
                    <div className="font-extrabold text-sm sm:text-base">Tổng thanh toán tạm tính</div>
                    <div className="text-[10px] text-slate-400 font-normal">
                      {type === "stay" ? `Gói: ${currentRatePlan.name.split("(")[0]}` : "Chưa trừ điểm tích lũy"}
                    </div>
                  </div>
                  <span className="font-extrabold text-lg sm:text-xl text-[#0c3b40] tabular-nums">
                    {waitingForSupply ? "—" : formatCurrency(totalAmount)}
                  </span>
                </div>
              </div>

              {type === "stay" && <p className="text-sm font-medium">{/nguyên căn|villa|apartment|căn hộ/i.test(String(activeItem.category || activeItem.type || "") + " " + activeItem.title) ? "1 căn" : "1 đơn vị lưu trú"} · {numberOfNights} đêm · {totalGuests} khách</p>}
              {type === "stay" && <details className="text-xs text-slate-700">
                <summary className="cursor-pointer font-semibold">Điều kiện hủy của chỗ nghỉ</summary>
                <p className="mt-2 whitespace-pre-line">{currentRatePlan.cancellation}</p>
              </details>}
              {/* Main Action Buttons */}
              <div className="space-y-2.5 pt-2">
                {supplyError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
                  >
                    <p className="font-semibold">{supplyError}</p>
                    <p className="mt-0.5 text-[11px] text-amber-800">
                      Bạn có thể điều chỉnh lựa chọn hoặc liên hệ để được hỗ trợ.
                    </p>
                  </div>
                )}
                <button
                  type="button"
                  disabled={waitingForSupply}
                  onClick={handleOpenBooking}
                  className="w-full py-3.5 px-4 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.98] disabled:bg-slate-200 disabled:text-slate-500 disabled:hover:bg-slate-200 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className={`w-4 h-4 ${waitingForSupply ? "text-slate-400" : "text-amber-300"}`} />
                  <span>
                    {isCheckingSupply
                      ? "Đang kiểm tra lịch trống..."
                      : supplyError
                        ? "Kiểm tra lại lựa chọn"
                        : type === "transport"
                          ? "Đặt xe"
                          : type === "stay"
                            ? "Đặt chỗ nghỉ"
                            : "Đặt dịch vụ"}
                  </span>
                </button>
              </div>

              {/* Kênh Tư Vấn 1-1 Chuyên Viên (Zalo & Hotline 24/7) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                  <PhoneCall className="w-3.5 h-3.5 text-[#0c3b40]" />
                  <span>Tư vấn 1-1 Chuyên viên Phú Quốc</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href="https://zalo.me/0921724444"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs border border-blue-200 transition-colors shadow-2xs"
                  >
                    <MessageCircle className="w-3.5 h-3.5 fill-blue-600 text-white" />
                    <span>Chat Zalo 24/7</span>
                  </a>
                  <a
                    href="tel:0921724444"
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-xs border border-emerald-200 transition-colors shadow-2xs"
                  >
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-700" />
                    <span>0921 724 444</span>
                  </a>
                </div>
                <div className="flex items-center justify-center gap-3 text-[10px] text-slate-500 pt-0.5">
                  <span className="flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-600" /> Giá tốt nhất
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-500" /> Hỗ trợ 24/7
                  </span>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3 text-blue-600" /> Bản địa tư vấn
                  </span>
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* 5. Related Services Recommendations */}
        {relatedItems.length > 0 && <div className="mt-16 pt-10 border-t border-slate-200">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
                Dịch vụ tương tự bạn có thể yêu thích
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Tuyển chọn những điểm đến và trải nghiệm chất lượng tương đương tại Phú Quốc
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate?.(CATEGORY_TITLES[type].route)}
              className="text-xs font-semibold text-[#0c3b40] hover:underline hidden sm:inline-flex items-center gap-1"
            >
              <span>Xem tất cả danh mục</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedItems.map((relItem: any) => (
              <div
                key={relItem.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  window.scrollTo({ top: 0, behavior: "smooth" })
                  onNavigate?.("service-detail", undefined, { type, item: relItem })
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    window.scrollTo({ top: 0, behavior: "smooth" })
                    onNavigate?.("service-detail", undefined, { type, item: relItem })
                  }
                }}
                className="group cursor-pointer rounded-2xl overflow-hidden bg-white border border-slate-200/80 shadow-xs hover:shadow-lg hover:border-[#0c3b40]/30 transition-all duration-300"
              >
                <div className="relative aspect-[16/11] w-full overflow-hidden bg-slate-100">
                  <Image
                    src={relItem.imageUrl}
                    alt={relItem.title}
                    fill
                    className="object-cover group-hover:scale-105 motion-reduce:transform-none motion-reduce:transition-none transition-transform duration-200"
                    sizes="(max-width: 640px) 100vw, 25vw"
                  />
                  <div className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/60 text-white backdrop-blur-xs flex items-center gap-1">
                    <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                    <span>{Number(relItem.rating || 0).toFixed(1)}</span>
                  </div>
                </div>

                <div className="p-3.5">
                  <h3 className="font-bold text-xs sm:text-sm text-slate-900 group-hover:text-[#0c3b40] transition-colors truncate">
                    {relItem.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {relItem.location || relItem.area || relItem.category || "Phú Quốc, Việt Nam"}
                  </p>
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
                    <div className="font-extrabold text-xs text-[#0c3b40]">
                      {relItem.formattedPrice || formatCurrency(Number(relItem.pricePerNight || relItem.price || 0))}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-600 group-hover:text-[#0c3b40] transition-colors flex items-center gap-0.5">
                      <span>Xem</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>}
      </div>

      {/* 6. Lightbox Fullscreen Gallery Modal */}
      {galleryModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-between p-4 sm:p-6 backdrop-blur-md">
          {/* Top header */}
          <div className="w-full max-w-6xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-white">
            <div className="text-sm font-semibold">
              Ảnh {currentGalleryIndex + 1} / {galleryImages.length} · {activeItem.title}
            </div>

            {/* Category tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto py-1">
              {[
                { id: "all", label: "Tất cả ảnh" },
                { id: "room", label: "Phòng & Villa" },
                { id: "pool", label: "Hồ bơi" },
                { id: "beach", label: "Bãi biển riêng" },
                { id: "dining", label: "Ẩm thực & Tiện ích" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setGalleryCategory(tab.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    galleryCategory === tab.id
                      ? "bg-white text-slate-900 shadow-sm"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setGalleryModalOpen(false)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors self-end sm:self-auto"
              aria-label="Đóng thư viện ảnh"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Photo with Controls */}
          <div className="relative w-full max-w-4xl h-[55vh] sm:h-[65vh] my-auto flex items-center justify-center">
            <button
              type="button"
              onClick={() => setCurrentGalleryIndex((prev) => (prev > 0 ? prev - 1 : galleryImages.length - 1))}
              className="absolute left-2 sm:-left-12 z-10 p-2.5 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
              aria-label="Ảnh trước"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <div className="relative w-full h-full rounded-2xl overflow-hidden shadow-2xl">
              <Image
                src={galleryImages[currentGalleryIndex]}
                alt={`${activeItem.title} ảnh toàn cảnh`}
                fill
                className="object-contain"
                sizes="(max-width: 1024px) 100vw, 1024px"
              />
            </div>

            <button
              type="button"
              onClick={() => setCurrentGalleryIndex((prev) => (prev < galleryImages.length - 1 ? prev + 1 : 0))}
              className="absolute right-2 sm:-right-12 z-10 p-2.5 rounded-full bg-white/20 hover:bg-white/40 text-white backdrop-blur-xs transition-colors"
              aria-label="Ảnh tiếp theo"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          {/* Thumbnails strip */}
          <div className="w-full max-w-4xl flex items-center justify-center gap-2 overflow-x-auto py-2">
            {galleryImages.map((img: string, idx: number) => (
              <button
                key={`grid-photo-${img}`}
                type="button"
                onClick={() => setCurrentGalleryIndex(idx)}
                className={`relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                  currentGalleryIndex === idx ? "border-amber-400 scale-105" : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                <Image src={img} alt="Thumbnail" fill className="object-cover" sizes="64px" />
              </button>
            ))}
          </div>
        </div>
      )}

      {supplyBooking && !bookingModalOpen && !galleryModalOpen && <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-3 border-t bg-white px-4 py-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <div className="text-sm"><span className="block text-xs text-slate-500">Tạm tính</span><strong>{supplyError ? "Chưa có báo giá" : waitingForSupply ? "Chờ báo giá" : formatCurrency(totalAmount)}</strong></div>
        <a href="#service-booking" onClick={event => { event.preventDefault(); document.getElementById("service-booking")?.scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"}) }} className="rounded-xl bg-[#0c3b40] px-4 py-2 text-sm font-semibold text-white">Xem lịch và giá</a>
      </div>}
      {/* 7. Booking Confirmation Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 duration-150">
            {bookingSuccess ? (
              <div className="p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                  Đã ghi nhận yêu cầu đặt chỗ
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-sm mx-auto">
                  {bookingSuccessMessage || `Yêu cầu đặt dịch vụ ${activeItem.title} đã được ghi nhận.`}
                </p>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 text-left space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Mã đặt chỗ:</span>
                    <span className="font-mono font-bold text-slate-900">{bookingCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Gói dịch vụ:</span>
                    <span className="font-semibold text-slate-900">
                      {type === "stay" ? currentRatePlan.name : activeItem.title}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Khách hàng:</span>
                    <span className="font-semibold text-slate-900">{customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Thời gian:</span>
                    <span className="font-semibold text-slate-900">
                      {checkInDate}{endDate !== checkInDate && ` đến ${endDate}`} ({byTrip ? "1 chuyến" : `${numberOfNights} ${type === "stay" ? "đêm" : "ngày"}`})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Số lượng khách:</span>
                    <span className="font-semibold text-slate-900">
                      {quantity > 1 ? quantity + " xe · " : ""}{adultCount} người lớn {childCount > 0 ? `· ${childCount} trẻ em` : ""}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Tổng thanh toán:</span>
                    <span className="font-extrabold text-[#0c3b40]">
                      {formatCurrency(confirmedAmount ?? paymentSession?.amount ?? payableAmount)}
                    </span>
                  </div>
                  {customerNotes && (
                    <div className="flex justify-between items-start pt-1.5 border-t border-slate-200/60">
                      <span className="text-slate-400 shrink-0">Yêu cầu đặc biệt:</span>
                      <span className="font-medium text-slate-800 text-right italic ml-2">"{customerNotes}"</span>
                    </div>
                  )}
                </div>

                {sepayPaidLive ? (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                    ✓ Đã nhận thanh toán chuyển khoản SePay thành công! Đơn đặt của bạn đã được tự động xác nhận và chuyển tới đối tác.
                  </div>
                ) : confirmedAmount === 0 ? <p>Đơn đã được thanh toán đầy đủ bằng ưu đãi.</p> : paymentMethod === "checkin" ? (
                  <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-left space-y-3">
                    <div className="flex items-center gap-2.5 text-xs text-amber-950 font-bold px-1">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center text-amber-800 shrink-0">
                        <FileCheck className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="block text-amber-950 font-bold text-sm">Thanh toán trực tiếp với đối tác</span>
                        <span className="text-[11px] font-normal text-amber-800">Đối tác sẽ xác nhận địa điểm và hình thức thu tiền.</span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-700 space-y-2 bg-white/90 p-3.5 rounded-xl border border-amber-200/70">
                      <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                        <span className="text-slate-500">Hình thức thanh toán:</span>
                        <span className="font-bold text-amber-900 bg-amber-100/80 px-2 py-0.5 rounded-md text-[11px]">
                          Trực tiếp với đối tác
                        </span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Ngày bắt đầu dự kiến:</span>
                        <span className="font-semibold text-slate-900">{checkInDate}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500">Số tiền cần thanh toán:</span>
                        <span className="font-extrabold text-emerald-800 text-xs">
                          {formatCurrency(confirmedAmount ?? paymentSession?.amount ?? payableAmount)}
                        </span>
                      </div>
                      {customerNotes && (
                        <div className="pt-2 border-t border-slate-100">
                          <span className="text-slate-500 block mb-0.5">Yêu cầu đặc biệt đã ghi nhận:</span>
                          <span className="font-semibold text-amber-900 italic">"{customerNotes}"</span>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-amber-950/80 leading-relaxed px-1">
                      Vui lòng giữ mã <span className="font-mono font-bold text-slate-900">{bookingCode}</span> để tra cứu đơn và xuất trình khi nhận dịch vụ.
                    </p>
                  </div>
                ) : (
                  paymentSession?.qrCodeUrl ?
                  <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200/80 text-center space-y-3">
                    <div className="flex items-center justify-between text-xs text-emerald-900 font-semibold px-1">
                      <span>Quét mã VietQR chuyển khoản</span>
                      <span className="text-[11px] bg-emerald-200/80 text-emerald-800 px-2 py-0.5 rounded-full font-mono font-bold">
                        Giữ chỗ 15 phút
                      </span>
                    </div>

                    <div className="bg-white p-3 rounded-xl border border-emerald-200 shadow-sm inline-block mx-auto">
                      <img
                        src={paymentSession?.qrCodeUrl}
                        alt="VietQR thanh toán đặt chỗ STAYEA"
                        className="w-48 h-auto mx-auto object-contain rounded-lg"
                      />
                    </div>

                    <div className="text-[11px] text-slate-600 space-y-1 text-left bg-white/80 p-3 rounded-xl border border-emerald-100 font-mono">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Ngân hàng:</span>
                        <span className="font-bold text-slate-800">
                          {paymentSession?.paymentInstructions?.bankName || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Số tài khoản:</span>
                        <span className="font-bold text-slate-800 font-mono">
                          {paymentSession?.paymentInstructions?.accountNumber || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Chủ tài khoản:</span>
                        <span className="font-bold text-slate-800">
                          {paymentSession?.paymentInstructions?.accountName || "—"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Nội dung CK:</span>
                        <span className="font-bold text-emerald-700 font-mono">
                          {paymentSession?.paymentInstructions?.transferContent || `STAYEA ${bookingCode}`}
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500 italic">
                      * Hệ thống tự động xác nhận đơn ngay khi nhận được thông báo chuyển khoản thành công từ SePay.
                    </p>
                  </div>
                : <p>Chưa có hướng dẫn chuyển khoản. Vui lòng liên hệ hỗ trợ với mã đặt dịch vụ.</p>)}

                <div className="pt-2 flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingModalOpen(false)
                      onNavigate?.("bookings")
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white font-bold text-xs shadow-md transition-all"
                  >
                    Xem đơn đặt dịch vụ
                  </button>
                  <button
                    type="button"
                    onClick={() => setBookingModalOpen(false)}
                    className="py-3 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition-colors"
                  >
                    Tiếp tục khám phá
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking}>
                <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Xác nhận đặt dịch vụ</h2>
                    <p className="text-xs text-slate-500">{activeItem.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookingModalOpen(false)}
                    className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                  {/* Summary Box */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-slate-900">
                        {type === "stay" ? currentRatePlan.name : activeItem.title}
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {quantity > 1 ? quantity + " xe · " : ""}{checkInDate} → {endDate} · {adultCount} lớn {childCount > 0 ? `· ${childCount} trẻ em` : ""}
                      </div>
                    </div>
                    <div className="font-extrabold text-[#0c3b40] text-sm">
                      {formatCurrency(totalAmount)}
                    </div>
                  </div>

                  {/* Customer Information Inputs */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Họ và tên người đặt *
                      </label>
                      <input
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                        placeholder="Ví dụ: Nguyễn Văn An"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Số điện thoại *
                        </label>
                        <input
                          type="tel"
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          className="w-full text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                          placeholder="0912..."
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Email nhận xác nhận *
                        </label>
                        <input
                          type="email"
                          required
                          value={customerEmail}
                          onChange={(e) => setCustomerEmail(e.target.value)}
                          className="w-full text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                          placeholder="email@example.com"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Yêu cầu đặc biệt (tùy chọn)
                      </label>
                      <textarea
                        rows={2}
                        value={customerNotes}
                        onChange={(e) => setCustomerNotes(e.target.value)}
                        className="w-full text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2 focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                        placeholder="Ví dụ: Cần xe đón lúc 10h sáng, phòng tầng cao yên tĩnh..."
                      />
                    </div>
                  </div>

                  {/* Airport Transfer Cross-Sell Add-on (vnego/taxinoibai bundle) */}
                  {(type === "stay" || type === "package") && (
                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-700">
                          Đặt kèm xe đón Sân bay PQC (Giá ưu đãi)
                        </label>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          Tiết kiệm đến 15%
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setAirportTransferAddon(null)}
                          className={`p-2 rounded-xl border text-left transition-all ${
                            airportTransferAddon === null
                              ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <div className="font-semibold">Không cần</div>
                          <div className="text-[10px] text-slate-400">Tự di chuyển</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAirportTransferAddon("sedan_4")}
                          className={`p-2 rounded-xl border text-left transition-all ${
                            airportTransferAddon === "sedan_4"
                              ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <div className="font-bold">Sedan 4 chỗ</div>
                          <div className="text-[10px] text-emerald-700 font-semibold">+220.000 đ</div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAirportTransferAddon("suv_7")}
                          className={`p-2 rounded-xl border text-left transition-all ${
                            airportTransferAddon === "suv_7"
                              ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                              : "border-slate-200 text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          <div className="font-bold">SUV 7 chỗ</div>
                          <div className="text-[10px] text-emerald-700 font-semibold">+280.000 đ</div>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Promo / Voucher Code Input */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-700">
                      Mã ưu đãi / Voucher STAYEA
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={voucherCodeInput}
                        onChange={(e) => setVoucherCodeInput(e.target.value.toUpperCase())}
                        placeholder="Nhập mã (VD: STAYEA10, PHUQUOC500)..."
                        className="flex-1 text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2 font-mono uppercase focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromoCode}
                        disabled={isCheckingPromo}
                        className="px-3.5 py-2 rounded-xl border border-[#0c3b40] text-[#0c3b40] hover:bg-[#0c3b40]/5 text-xs font-bold transition-colors disabled:opacity-60"
                      >
                        {isCheckingPromo ? "Đang kiểm..." : "Áp dụng"}
                      </button>
                    </div>
                    {promoError && (
                      <p className="text-[11px] text-rose-600 font-medium">{promoError}</p>
                    )}
                    {appliedPromo && (
                      <div className="flex items-center justify-between text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        <span>
                          Đã áp dụng mã <strong className="font-mono">{appliedPromo.code}</strong>
                        </span>
                        <span className="font-bold">-{formatCurrency(appliedPromo.discountAmount)}</span>
                      </div>
                    )}
                  </div>

                  {/* Referral / CTV Code Input */}
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-700">
                      Mã giới thiệu CTV / Bạn bè (Giảm 5%, tối đa 150.000đ)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={referralCodeInput}
                        onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
                        placeholder="Nhập mã thẻ Stayea Club (VD: STY-1234-VIP)"
                        className="flex-1 text-xs text-slate-900 border border-slate-200 rounded-xl px-3 py-2 font-mono uppercase focus:outline-hidden focus:ring-1 focus:ring-[#0c3b40]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const code = referralCodeInput.trim().toUpperCase()
                          if (!code) {
                            setAppliedReferral(null)
                            return
                          }
                          const res = await stayeaApi.validateReferralCode(code)
                          if (res?.isValid && res.referralCode) {
                            setAppliedReferral({
                              referralCode: res.referralCode,
                              discountPercent: res.discountPercent ?? 5,
                              maxDiscountVnd: res.maxDiscountVnd ?? 150_000,
                            })
                          } else {
                            setAppliedReferral(null)
                            toast.error(res?.message || "Mã giới thiệu không hợp lệ.")
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors"
                      >
                        Kiểm tra
                      </button>
                    </div>
                    {appliedReferral && referralDiscountAmount > 0 && (
                      <div className="flex items-center justify-between text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                        <span>
                          Đã áp dụng mã giới thiệu <strong className="font-mono">{appliedReferral.referralCode}</strong>
                        </span>
                        <span className="font-bold">-{formatCurrency(referralDiscountAmount)}</span>
                      </div>
                    )}
                  </div>

                  {/* Payment Method Selector */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <label className="block text-xs font-semibold text-slate-700">
                      Phương thức thanh toán
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setPaymentMethod("vietqr")}
                        onKeyDown={(e) => { if (e.key === 'Enter') setPaymentMethod("vietqr") }}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          paymentMethod === "vietqr"
                            ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        Chuyển khoản VietQR 24/7
                      </div>
                      {!supplyBooking && <>
<div
                        role="button"
                        tabIndex={0}
                        onClick={() => setPaymentMethod("card")}
                        onKeyDown={(e) => { if (e.key === 'Enter') setPaymentMethod("card") }}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          paymentMethod === "card"
                            ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        Thẻ tín dụng / Ghi nợ
                      </div>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setPaymentMethod("momo")}
                        onKeyDown={(e) => { if (e.key === 'Enter') setPaymentMethod("momo") }}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          paymentMethod === "momo"
                            ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        Ví MoMo / ZaloPay
                      </div>
                       </>}
                    <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setPaymentMethod("checkin")}
                        onKeyDown={(e) => { if (e.key === 'Enter') setPaymentMethod("checkin") }}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          paymentMethod === "checkin"
                            ? "border-[#0c3b40] bg-[#0c3b40]/5 font-bold text-[#0c3b40]"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {type === "transport" ? "Thanh toán khi nhận xe" : type === "stay" ? "Thanh toán khi nhận phòng" : "Thanh toán với đối tác"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-5 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] text-slate-400">Tổng thanh toán:</div>
                    <div className="text-base font-extrabold text-[#0c3b40]">{formatCurrency(payableAmount)}</div>
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmittingBooking || waitingForSupply}
                    className="py-3 px-6 rounded-xl bg-[#0c3b40] hover:bg-[#072528] text-white font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-75 flex items-center gap-2"
                  >
                    {isSubmittingBooking && <Clock className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSubmittingBooking ? "Đang xử lý..." : "Xác nhận đặt chỗ"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

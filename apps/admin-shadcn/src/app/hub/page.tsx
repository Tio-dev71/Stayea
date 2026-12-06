"use client"

import { useEffect, useState } from "react"
import { PartnerPortalPage } from "@/features/partner-portal"
import { stayeaApi } from "@/lib/stayea-api-service"
import { clearAllAuth, getUser } from "@/lib/token"
import { toast } from "sonner"

export default function HubPage() {
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [isAuth, setIsAuth] = useState(false)

  useEffect(() => {
    let active = true
    const verifyPartnerAccess = async () => {
      const u = getUser()
      if (!u || !u.email) {
        window.location.href = "/login?redirectTo=/hub"
        return
      }

      // Always verify live session role from API (never trust spoofable localStorage alone)
      let liveRole = String(u.role || "").toUpperCase()
      try {
        const profile = await stayeaApi.getProfile()
        if (profile?.role) {
          liveRole = String(profile.role).toUpperCase()
        }
      } catch {
        // fallback to cached role if offline
      }

      // Role Guard: Admin should be returned to Admin Portal WITHOUT wiping their Admin session
      if (liveRole === "ADMIN") {
        toast.info(
          "Tài khoản Quản trị viên (ADMIN) không dùng cho Cổng Đối tác — đang chuyển về Cổng Quản trị."
        )
        setTimeout(() => {
          window.location.href =
            window.location.hostname.endsWith("stayea.com")
              ? "https://admin.stayea.com/stayea/hosts"
              : "/stayea/hosts"
        }, 900)
        return
      }

      if (liveRole === "PARTNER") {
        if (active) {
          setIsAuth(true)
          setCheckingAuth(false)
        }
        return
      }

      toast.error("Tài khoản của bạn chưa được kích hoạt quyền Đối tác STAYEA.")
      setTimeout(() => {
        window.location.href = "/partner"
      }, 1200)
    }

    verifyPartnerAccess()
    return () => {
      active = false
    }
  }, [])

  const handleLogout = async () => {
    try {
      await stayeaApi.logout()
    } catch {}
    clearAllAuth()
    window.location.href = "/login"
  }

  const handleNavigateHome = () => {
    window.open("https://stayea.com", "_blank", "noopener,noreferrer")
  }

  if (checkingAuth || !isAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-500 font-medium">Đang kiểm tra quyền truy cập Partner Hub...</p>
        </div>
      </div>
    )
  }

  return (
    <PartnerPortalPage
      onLogout={handleLogout}
      onNavigateHome={handleNavigateHome}
    />
  )
}

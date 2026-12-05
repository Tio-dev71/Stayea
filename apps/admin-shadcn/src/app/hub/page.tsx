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

      const roleUpper = String(u.role || "").toUpperCase()

      // Role Guard: Tài khoản Quản trị viên (ADMIN) không được phép dùng Cổng Đối tác
      if (roleUpper === "ADMIN") {
        clearAllAuth()
        toast.error(
          "Tài khoản Quản trị viên (ADMIN) không dùng cho Cổng Đối tác. Vui lòng truy cập Cổng Quản trị tại https://admin.stayea.com."
        )
        setTimeout(() => {
          window.location.href = "/login"
        }, 1500)
        return
      }

      if (roleUpper === "PARTNER") {
        if (active) {
          setIsAuth(true)
          setCheckingAuth(false)
        }
        return
      }

      // Refresh profile in case user just registered as Partner and local cache still has USER
      try {
        const profile = await stayeaApi.getProfile()
        const liveRole = String(profile?.role || "").toUpperCase()
        if (liveRole === "PARTNER") {
          if (active) {
            setIsAuth(true)
            setCheckingAuth(false)
          }
          return
        }
      } catch {
        // ignore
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
    window.open("https://stayea.com", "_blank")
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

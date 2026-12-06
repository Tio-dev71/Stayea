"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react"
import { stayeaApi } from "@/lib/stayea-api-service"
import type { AdminFleetQueueItem } from "@/lib/stayea-api-service"
import { useStayeaRealtime } from "@/lib/stayea-realtime"

function todayYmd() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
}

interface AdminFleetReviewTableProps {
  onUpdated?: (pendingCount: number) => void
}

export function AdminFleetReviewTable({ onUpdated }: AdminFleetReviewTableProps) {
  const [items, setItems] = useState<AdminFleetQueueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<"all" | "pending" | "verified" | "expired">("all")
  const [search, setSearch] = useState("")
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
  const [verifyingAll, setVerifyingAll] = useState(false)

  const today = todayYmd()

  const loadQueue = async () => {
    setLoading(true)
    try {
      const rows = await stayeaApi.getAdminFleetQueue()
      setItems(rows)
      onUpdated?.(rows.filter((r) => !r.verifiedAt).length)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thể tải danh sách đội xe.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadQueue()
  }, [])

  useStayeaRealtime(
    "admin",
    {
      "fleet:updated": () => {
        void loadQueue()
      },
    },
    {
      onSync: () => {
        void loadQueue()
      },
    }
  )

  const stats = useMemo(() => {
    const total = items.length
    const verified = items.filter((v) => Boolean(v.verifiedAt)).length
    const pending = total - verified
    const expired = items.filter((v) => v.insuranceUntil < today).length
    const verifiable = items.filter((v) => !v.verifiedAt && v.insuranceUntil >= today)
    return { total, verified, pending, expired, verifiable }
  }, [items, today])

  const filtered = useMemo(() => {
    return items.filter((v) => {
      const isExpired = v.insuranceUntil < today
      if (filter === "pending" && v.verifiedAt) return false
      if (filter === "verified" && !v.verifiedAt) return false
      if (filter === "expired" && !isExpired) return false
      if (search.trim()) {
        const q = search.toLowerCase().trim()
        return (
          v.plate.toLowerCase().includes(q) ||
          v.partnerName.toLowerCase().includes(q) ||
          v.serviceTitle.toLowerCase().includes(q) ||
          v.registrationReference.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [items, filter, search, today])

  const handleVerifyOne = async (item: AdminFleetQueueItem) => {
    setVerifyingId(item.id)
    try {
      await stayeaApi.adminFleet(item.partnerId, item)
      toast.success(`Đã xác minh xe biển số ${item.plate}`)
      await loadQueue()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Không thể xác minh xe.")
    } finally {
      setVerifyingId(null)
    }
  }

  const handleVerifyAllValid = async () => {
    if (stats.verifiable.length === 0) return
    setVerifyingAll(true)
    let okCount = 0
    let failCount = 0
    try {
      for (const item of stats.verifiable) {
        try {
          await stayeaApi.adminFleet(item.partnerId, item)
          okCount++
        } catch {
          failCount++
        }
      }
      if (okCount > 0) toast.success(`Đã xác minh ${okCount} phương tiện hợp lệ.`)
      if (failCount > 0) toast.warning(`${failCount} phương tiện chưa thể xác minh (kiểm tra lại hạn bảo hiểm).`)
      await loadQueue()
    } finally {
      setVerifyingAll(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Tổng xe đã đăng ký</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <div className="text-xs font-medium text-amber-800">Chờ Admin xác minh</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">{stats.pending}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-emerald-800">Đã xác minh (đủ điều kiện)</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700">{stats.verified}</div>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs">
          <div className="text-xs font-medium text-rose-800">Bảo hiểm đã hết hạn</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">{stats.expired}</div>
        </div>
      </div>

      {/* Filter & Bulk Action Toolbar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: `Tất cả (${stats.total})` },
                { id: "pending", label: `Chờ xác minh (${stats.pending})` },
                { id: "verified", label: `Đã xác minh (${stats.verified})` },
                { id: "expired", label: `Hết hạn BH (${stats.expired})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-[#0c3b40] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm biển số, đối tác, dòng xe..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 focus:outline-none focus:border-emerald-600 w-56"
              />
            </div>

            {stats.verifiable.length > 0 && (
              <button
                type="button"
                disabled={verifyingAll}
                onClick={handleVerifyAllValid}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {verifyingAll
                    ? "Đang xác minh..."
                    : `Xác minh tất cả xe hợp lệ (${stats.verifiable.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadQueue()}
              disabled={loading}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Tải lại</span>
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/70">
                <th className="py-3 px-4 font-semibold">Biển số</th>
                <th className="py-3 px-4 font-semibold">Dịch vụ xe / Đối tác</th>
                <th className="py-3 px-4 font-semibold">Hồ sơ đăng ký</th>
                <th className="py-3 px-4 font-semibold">Hạn bảo hiểm</th>
                <th className="py-3 px-4 font-semibold">Trạng thái</th>
                <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Đang tải danh sách phương tiện...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Chưa có phương tiện nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                filtered.map((v) => {
                  const isExpired = v.insuranceUntil < today
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 font-mono font-bold text-slate-900 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg">
                          <Car className="w-3.5 h-3.5 text-teal-700" />
                          {v.plate}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{v.serviceTitle}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Đối tác: <span className="font-medium text-slate-700">{v.partnerName}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700">
                        {v.registrationReference}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <span className={isExpired ? "font-bold text-rose-600" : "font-medium text-slate-700"}>
                            {v.insuranceUntil}
                          </span>
                          {isExpired && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              <AlertTriangle className="w-3 h-3" /> Hết hạn
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {v.verifiedAt ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Đã xác minh ({v.status === "rented" ? "Đang thuê" : v.status === "maintenance" ? "Bảo dưỡng" : "Sẵn sàng"})
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                            <Clock className="w-3.5 h-3.5" />
                            Chờ xác minh
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {v.verifiedAt ? (
                          <span className="text-[11px] text-slate-400">
                            {new Date(v.verifiedAt).toLocaleDateString("vi-VN")}
                          </span>
                        ) : isExpired ? (
                          <span className="text-[11px] font-medium text-rose-600">
                            Cần đối tác gia hạn BH
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={verifyingId === v.id || verifyingAll}
                            onClick={() => handleVerifyOne(v)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{verifyingId === v.id ? "Đang duyệt..." : "Xác minh xe"}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

"use client"

import type { RealtimeConnectionStatus } from "@/lib/stayea-realtime"

interface LiveStatusPillProps {
  status: RealtimeConnectionStatus
  className?: string
}

export function LiveStatusPill({ status, className = "" }: LiveStatusPillProps) {
  const isConnected = status === "connected"
  const isReconnecting = status === "reconnecting"

  return (
    <span
      role="status"
      aria-live="polite"
      title={
        isConnected
          ? "Kết nối đồng bộ trực tiếp đang hoạt động (không cần F5)"
          : isReconnecting
            ? "Đang tự động kết nối lại máy chủ đồng bộ..."
            : "Đang thiết lập kết nối đồng bộ..."
      }
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
        isConnected
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : isReconnecting
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : "border-slate-200 bg-slate-50 text-slate-600"
      } ${className}`}
    >
      <span className="relative flex h-2 w-2">
        {isConnected && (
          <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
        )}
        <span
          className={`relative inline-flex h-2 w-2 rounded-full ${
            isConnected
              ? "bg-emerald-500"
              : isReconnecting
                ? "bg-amber-500"
                : "bg-slate-400"
          }`}
        />
      </span>
      <span>
        {isConnected ? "Trực tiếp" : isReconnecting ? "Đang nối lại..." : "Đang kết nối..."}
      </span>
    </span>
  )
}

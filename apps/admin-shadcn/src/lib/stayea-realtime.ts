"use client"

import { useEffect, useRef, useState } from "react"
import { getRefreshToken, setRefreshToken, setToken } from "@/lib/token"

export type RealtimeConnectionStatus = "connecting" | "connected" | "reconnecting"

export interface StayeaStreamEvent<T = any> {
  event: string
  channel: string
  payload: T
  timestamp: number
}

type EventHandler<T = any> = (payload: T, rawEvent: StayeaStreamEvent<T>) => void

interface Subscriber {
  onEvent: (event: StayeaStreamEvent) => void
  onStatus?: (status: RealtimeConnectionStatus) => void
  onReconnect?: () => void
}

interface ChannelConnection {
  channel: string
  eventSource: EventSource | null
  status: RealtimeConnectionStatus
  hasConnectedOnce: boolean
  retryCount: number
  reconnectTimer: ReturnType<typeof setTimeout> | null
  subscribers: Set<Subscriber>
  closed: boolean
}

const activeChannels = new Map<string, ChannelConnection>()
let refreshInFlight: Promise<boolean> | null = null

function getRealtimeStreamUrl(channel: string): string {
  const ch = encodeURIComponent(channel.trim())
  // Always use same-origin /api rewrite/Nginx proxy so first-party auth cookies work across stayea.com, hub.stayea.com, and admin.stayea.com
  return `/api/stayea/realtime/stream?channel=${ch}`
}

function isPublicChannel(channel: string): boolean {
  const lower = channel.toLowerCase().trim()
  return lower === "global" || lower.startsWith("public:service:")
}

async function tryRefreshSessionCookie(): Promise<boolean> {
  if (typeof window === "undefined") return false
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = (async () => {
    try {
      const refreshToken = getRefreshToken()
      if (!refreshToken) return false
      const res = await fetch("/api/auth/refresh-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ refreshToken }),
      })
      if (!res.ok) return false
      const data = await res.json()
      const payload = data?.data ?? data
      if (payload?.accessToken) {
        setToken(payload.accessToken)
        if (payload.refreshToken) setRefreshToken(payload.refreshToken)
        return true
      }
      return false
    } catch {
      return false
    } finally {
      refreshInFlight = null
    }
  })()
  return refreshInFlight
}

function notifyStatus(conn: ChannelConnection, status: RealtimeConnectionStatus) {
  conn.status = status
  for (const sub of conn.subscribers) {
    sub.onStatus?.(status)
  }
}

function openChannelConnection(conn: ChannelConnection) {
  if (conn.closed || typeof window === "undefined") return

  try {
    if (conn.eventSource) {
      conn.eventSource.close()
      conn.eventSource = null
    }

    const url = getRealtimeStreamUrl(conn.channel)
    const es = new EventSource(url, { withCredentials: true })
    conn.eventSource = es

    es.onopen = () => {
      const wasReconnect = conn.hasConnectedOnce
      conn.hasConnectedOnce = true
      conn.retryCount = 0
      notifyStatus(conn, "connected")
      if (wasReconnect) {
        for (const sub of conn.subscribers) {
          sub.onReconnect?.()
        }
      }
    }

    es.onmessage = (e) => {
      try {
        if (!e.data) return
        const parsed = JSON.parse(e.data) as StayeaStreamEvent
        if (parsed && parsed.event && parsed.event !== "ping" && parsed.event !== "connected") {
          for (const sub of conn.subscribers) {
            sub.onEvent(parsed)
          }
        }
      } catch {
        // ignore malformed or heartbeat messages
      }
    }

    es.onerror = () => {
      if (conn.eventSource === es) {
        es.close()
        conn.eventSource = null
      }
      if (conn.closed) return

      notifyStatus(conn, "reconnecting")
      const baseDelay = Math.min(15_000, 1_500 * Math.pow(1.6, conn.retryCount))
      const jitter = Math.floor(Math.random() * 500)
      conn.retryCount++

      if (conn.reconnectTimer) clearTimeout(conn.reconnectTimer)
      conn.reconnectTimer = setTimeout(async () => {
        if (conn.closed) return
        // Refresh short-lived JWT cookie before reconnecting on private channels
        if (!isPublicChannel(conn.channel)) {
          await tryRefreshSessionCookie()
        }
        if (!conn.closed) {
          openChannelConnection(conn)
        }
      }, baseDelay + jitter)
    }
  } catch {
    if (!conn.closed) {
      notifyStatus(conn, "reconnecting")
      conn.reconnectTimer = setTimeout(() => openChannelConnection(conn), 5_000)
    }
  }
}

/**
 * Shared multiplexed SSE subscription manager (1 EventSource per channel per browser tab)
 */
export function subscribeToStayeaStream(
  channel: string,
  onEvent: (event: StayeaStreamEvent) => void,
  onStatusOrError?: (status: RealtimeConnectionStatus) => void,
  onReconnect?: () => void
): () => void {
  if (typeof window === "undefined") {
    return () => {}
  }

  const key = channel.trim()
  let conn = activeChannels.get(key)
  if (!conn) {
    conn = {
      channel: key,
      eventSource: null,
      status: "connecting",
      hasConnectedOnce: false,
      retryCount: 0,
      reconnectTimer: null,
      subscribers: new Set(),
      closed: false,
    }
    activeChannels.set(key, conn)
    openChannelConnection(conn)
  }

  const sub: Subscriber = { onEvent, onStatus: onStatusOrError, onReconnect }
  conn.subscribers.add(sub)
  onStatusOrError?.(conn.status)

  return () => {
    const existing = activeChannels.get(key)
    if (!existing) return
    existing.subscribers.delete(sub)
    if (existing.subscribers.size === 0) {
      existing.closed = true
      if (existing.reconnectTimer) clearTimeout(existing.reconnectTimer)
      if (existing.eventSource) {
        existing.eventSource.close()
        existing.eventSource = null
      }
      activeChannels.delete(key)
    }
  }
}

interface UseStayeaRealtimeOptions {
  /** Called on reconnect, tab visibility resume, or network online to guarantee zero missed updates */
  onSync?: () => void
}

/**
 * React Hook to subscribe to Stayea Realtime Events with shared multiplexing,
 * JWT auto-refresh reconnect, and tab-resume resync.
 */
export function useStayeaRealtime(
  channel: string | null | undefined,
  handlers: Record<string, EventHandler>,
  options?: UseStayeaRealtimeOptions
): RealtimeConnectionStatus {
  const [status, setStatus] = useState<RealtimeConnectionStatus>("connecting")
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers
  const syncRef = useRef(options?.onSync)
  syncRef.current = options?.onSync

  useEffect(() => {
    if (!channel || channel.trim() === "") return

    let hiddenAt = 0
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now()
      } else if (document.visibilityState === "visible" && hiddenAt > 0 && Date.now() - hiddenAt > 3_000) {
        syncRef.current?.()
      }
    }
    const handleOnline = () => {
      syncRef.current?.()
    }

    document.addEventListener("visibilitychange", handleVisibility)
    window.addEventListener("online", handleOnline)

    const unsubscribe = subscribeToStayeaStream(
      channel,
      (evt) => {
        const handler = handlersRef.current[evt.event]
        if (typeof handler === "function") {
          handler(evt.payload, evt)
        }
        const allHandler = handlersRef.current["*"]
        if (typeof allHandler === "function") {
          allHandler(evt.payload, evt)
        }
      },
      (nextStatus) => setStatus(nextStatus),
      () => syncRef.current?.()
    )

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility)
      window.removeEventListener("online", handleOnline)
      unsubscribe()
    }
  }, [channel])

  return status
}

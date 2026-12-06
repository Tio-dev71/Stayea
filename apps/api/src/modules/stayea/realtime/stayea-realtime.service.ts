import { createClient } from "@keyv/redis"
import { Injectable, Logger, Optional } from "@nestjs/common"
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { OnEvent } from "@nestjs/event-emitter"
import { Observable, Subject, interval, map, merge, filter, takeUntil } from "rxjs"

import type { Env } from "@/app/config/env.schema"

const REDIS_PUBSUB_CHANNEL = "stayea:realtime:events"

export interface StayeaRealtimeMessage {
  type: string
  channel: string
  data: any
  timestamp: number
}

interface RedisPubSubClient {
  isReady: boolean
  isOpen: boolean
  publish(channel: string, message: string): Promise<unknown>
  quit(): Promise<unknown>
}

@Injectable()
export class StayeaRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(StayeaRealtimeService.name)
  private readonly eventBus$ = new Subject<StayeaRealtimeMessage>()
  private readonly destroy$ = new Subject<void>()
  private pubClient: RedisPubSubClient | null = null
  private subClient: RedisPubSubClient | null = null
  private destroyed = false

  constructor(@Optional() private readonly configService?: ConfigService<Env, true>) {}

  onModuleInit() {
    const nodeEnv = this.configService?.get("NODE_ENV", { infer: true }) || process.env["NODE_ENV"]
    const redisUrl =
      this.configService?.get("REDIS_URL", { infer: true }) || process.env["REDIS_URL"]
    if (nodeEnv === "test" || !redisUrl) {
      return
    }

    // Never block NestJS HTTP bootstrap waiting on Redis; connect in background and fall back to local bus if unreachable.
    void this.connectRedisPubSub(redisUrl)
  }

  private async connectRedisPubSub(redisUrl: string) {
    const socketOptions = {
      connectTimeout: 3000,
      reconnectStrategy: (retries: number) =>
        retries >= 5 ? new Error("Redis Pub/Sub reconnect limit reached") : Math.min(retries * 500, 3000),
    }

    const pub = createClient({ url: redisUrl, socket: socketOptions })
    const sub = createClient({ url: redisUrl, socket: socketOptions })

    pub.on("error", (err) => {
      this.logger.warn(`[Realtime Redis Pub] ${err instanceof Error ? err.message : String(err)}`)
    })
    sub.on("error", (err) => {
      this.logger.warn(`[Realtime Redis Sub] ${err instanceof Error ? err.message : String(err)}`)
    })

    let timeoutHandle: ReturnType<typeof setTimeout> | null = null
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error("Redis Pub/Sub connect timed out after 5s")), 5000)
      })

      await Promise.race([Promise.all([pub.connect(), sub.connect()]), timeoutPromise])
      if (timeoutHandle) {
        clearTimeout(timeoutHandle)
        timeoutHandle = null
      }

      if (this.destroyed) {
        await Promise.allSettled([
          pub.isOpen ? pub.quit() : Promise.resolve(),
          sub.isOpen ? sub.quit() : Promise.resolve(),
        ])
        return
      }

      await sub.subscribe(REDIS_PUBSUB_CHANNEL, (raw) => {
        try {
          const parsed = JSON.parse(raw) as StayeaRealtimeMessage
          if (parsed && typeof parsed.type === "string" && typeof parsed.channel === "string") {
            this.eventBus$.next(parsed)
          }
        } catch {
          // ignore malformed pub/sub message
        }
      })

      this.pubClient = pub
      this.subClient = sub
      this.logger.log("Stayea realtime cross-worker Redis Pub/Sub active")
    } catch (err) {
      if (timeoutHandle) {
        clearTimeout(timeoutHandle)
      }
      await Promise.allSettled([
        pub.isOpen ? pub.disconnect() : Promise.resolve(),
        sub.isOpen ? sub.disconnect() : Promise.resolve(),
      ])
      this.logger.warn(
        `Redis Pub/Sub unavailable; falling back to local in-memory realtime bus: ${
          err instanceof Error ? err.message : String(err)
        }`
      )
    }
  }

  async onModuleDestroy() {
    this.destroyed = true
    this.destroy$.next()
    this.destroy$.complete()
    this.eventBus$.complete()
    const sub = this.subClient
    const pub = this.pubClient
    this.subClient = null
    this.pubClient = null
    await Promise.allSettled([
      sub?.isOpen ? sub.quit() : Promise.resolve(),
      pub?.isOpen ? pub.quit() : Promise.resolve(),
    ])
  }

  /**
   * Get an observable SSE stream for a specific channel
   * (e.g. 'partner:ptn_xxx', 'admin', 'user:usr_yyy', 'public:service:svc_zzz', or 'global')
   */
  getChannelStream(targetChannel: string): Observable<{ data: string }> {
    const channelTrimmed = (targetChannel || "global").trim()
    const channelLower = channelTrimmed.toLowerCase()

    // 1. Strict channel filtering (never leak private partner/user/admin messages to global or public channels)
    const events$ = this.eventBus$.pipe(
      filter((msg) => {
        const msgChannel = (msg.channel || "").trim()
        const msgChannelLower = msgChannel.toLowerCase()
        if (channelLower === "global") {
          return msgChannelLower === "global"
        }
        if (channelLower.startsWith("public:service:")) {
          return msgChannel === channelTrimmed
        }
        if (channelLower === "admin") {
          return (
            msgChannelLower === "admin" ||
            msgChannelLower.startsWith("admin:") ||
            msgChannelLower === "global"
          )
        }
        return msgChannel === channelTrimmed || msgChannelLower === "global"
      }),
      map((msg) => ({
        data: JSON.stringify({
          event: msg.type,
          channel: msg.channel,
          payload: msg.data,
          timestamp: msg.timestamp,
        }),
      }))
    )

    // 2. Keep-alive heartbeat ping every 20 seconds so reverse proxies (Nginx) never drop connection
    const heartbeat$ = interval(20000).pipe(
      takeUntil(this.destroy$),
      map(() => ({
        data: JSON.stringify({
          event: "ping",
          channel: channelTrimmed,
          payload: { alive: true },
          timestamp: Date.now(),
        }),
      }))
    )

    return merge(events$, heartbeat$)
  }

  /**
   * Broadcast message to a specific channel across all PM2 cluster workers via Redis Pub/Sub
   */
  broadcast(channel: string, event: string, data: any) {
    const payload: StayeaRealtimeMessage = {
      type: event,
      channel: (channel || "global").trim(),
      data,
      timestamp: Date.now(),
    }
    this.logger.debug(`[Realtime Broadcast] Channel: ${payload.channel} | Event: ${event}`)

    if (this.pubClient?.isReady) {
      this.pubClient.publish(REDIS_PUBSUB_CHANNEL, JSON.stringify(payload)).catch((err) => {
        this.logger.warn(
          `Redis publish failed, delivering locally: ${err instanceof Error ? err.message : String(err)}`
        )
        this.eventBus$.next(payload)
      })
      return
    }

    this.eventBus$.next(payload)
  }

  // -------------------------------------------------------------
  // Domain Event Listeners (NestJS EventEmitter2)
  // -------------------------------------------------------------

  @OnEvent("stayea.booking.created")
  handleBookingCreated(payload: any) {
    this.broadcast("admin", "booking:created", payload)
    if (payload?.userId) {
      this.broadcast(`user:${payload.userId}`, "booking:created", payload)
    }
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "partner:order:created", payload)
    }
    if (payload?.serviceId) {
      this.broadcast(`public:service:${payload.serviceId}`, "availability:changed", {
        serviceId: payload.serviceId,
        reason: "booking_created",
      })
    }
  }

  @OnEvent("stayea.booking.updated")
  handleBookingUpdated(payload: any) {
    this.broadcast("admin", "booking:updated", payload)
    if (payload?.userId) {
      this.broadcast(`user:${payload.userId}`, "booking:updated", payload)
    }
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "booking:updated", payload)
    }
  }

  @OnEvent("stayea.payment.updated")
  handlePaymentUpdated(payload: any) {
    this.broadcast("admin", "payment:updated", payload)
    if (payload?.userId) {
      this.broadcast(`user:${payload.userId}`, "payment:updated", payload)
      this.broadcast(`user:${payload.userId}`, "booking:updated", payload)
    }
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "partner:order:updated", payload)
    }
  }

  @OnEvent("stayea.partner.updated")
  handlePartnerUpdated(payload: any) {
    this.broadcast("admin", "partner:updated", payload)
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "partner:updated", payload)
    }
  }

  @OnEvent("stayea.service.updated")
  handleServiceUpdated(payload: any) {
    this.broadcast("admin", "service:updated", payload)
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "service:updated", payload)
    }
    if (payload?.serviceId) {
      this.broadcast(`public:service:${payload.serviceId}`, "availability:changed", {
        serviceId: payload.serviceId,
        reason: "service_updated",
      })
    }
  }

  @OnEvent("stayea.fleet.updated")
  handleFleetUpdated(payload: any) {
    this.broadcast("admin", "fleet:updated", payload)
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "fleet:updated", payload)
    }
    if (payload?.serviceId) {
      this.broadcast(`public:service:${payload.serviceId}`, "availability:changed", {
        serviceId: payload.serviceId,
        reason: "fleet_updated",
      })
    }
  }

  @OnEvent("stayea.inventory.updated")
  handleInventoryUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "inventory:updated", payload)
    }
    if (payload?.serviceId) {
      this.broadcast(`public:service:${payload.serviceId}`, "availability:changed", {
        serviceId: payload.serviceId,
        reason: "inventory_updated",
      })
    }
  }

  @OnEvent("stayea.partner.order.created")
  handlePartnerOrderCreated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "partner:order:created", payload)
    }
    this.broadcast("admin", "partner:order:created", payload)
  }

  @OnEvent("stayea.partner.order.updated")
  handlePartnerOrderUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "partner:order:updated", payload)
    }
    this.broadcast("admin", "partner:order:updated", payload)
    if (payload?.userId) {
      this.broadcast(`user:${payload.userId}`, "booking:updated", payload)
    }
  }

  @OnEvent("stayea.pms.room.updated")
  handlePmsRoomUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "pms:room:updated", payload)
    }
  }

  @OnEvent("stayea.pms.reservation.created")
  handlePmsReservationCreated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "pms:reservation:created", payload)
      this.broadcast(`partner:${payload.partnerId}`, "pms:room:updated", payload)
    }
  }

  @OnEvent("stayea.pms.reservation.updated")
  handlePmsReservationUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "pms:reservation:updated", payload)
      this.broadcast(`partner:${payload.partnerId}`, "pms:room:updated", payload)
    }
  }

  @OnEvent("stayea.pms.folio.updated")
  handlePmsFolioUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "pms:folio:updated", payload)
    }
  }

  @OnEvent("stayea.pms.stock.updated")
  handlePmsStockUpdated(payload: any) {
    if (payload?.partnerId) {
      this.broadcast(`partner:${payload.partnerId}`, "pms:stock:updated", payload)
    }
  }

  @OnEvent("stayea.notification.created")
  handleNotificationCreated(payload: any) {
    if (payload?.recipientType === "partner" && payload?.recipientId) {
      this.broadcast(`partner:${payload.recipientId}`, "notification:new", payload)
    } else if (payload?.recipientType === "user" && payload?.recipientId) {
      this.broadcast(`user:${payload.recipientId}`, "notification:new", payload)
    } else if (payload?.recipientType === "admin") {
      this.broadcast("admin", "notification:new", payload)
    } else if (payload?.recipientType === "all_partners") {
      // Never leak partner-wide notifications onto the unauthenticated public global channel
      this.broadcast("admin", "notification:new", payload)
      this.broadcast("partners:all", "notification:new", payload)
    } else if (payload?.recipientType === "all_users") {
      this.broadcast("users:all", "notification:new", payload)
    }
  }
}


import crypto from "node:crypto"
import {
  Controller,
  ForbiddenException,
  Get,
  Logger,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger"
import type { Request, Response } from "express"

import type { Env } from "@/app/config/env.schema"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"
import { StayeaRealtimeService } from "@/modules/stayea/realtime/stayea-realtime.service"
import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"

interface VerifiedJwt {
  sub: string
  email?: string
  roles?: string[]
  role?: string
  exp?: number
}

@ApiTags("Stayea Realtime Stream")
@Controller("stayea/realtime")
export class StayeaRealtimeController {
  private readonly logger = new Logger(StayeaRealtimeController.name)

  constructor(
    private readonly realtimeService: StayeaRealtimeService,
    private readonly configService: ConfigService<Env, true>,
    private readonly partnerService: StayeaPartnerService
  ) {}

  private extractToken(req: Request): string | null {
    const authHeader = req.headers.authorization
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      return authHeader.slice(7).trim()
    }
    const rawCookie = req.headers.cookie || ""
    for (const pair of rawCookie.split(";")) {
      const idx = pair.indexOf("=")
      if (idx > 0) {
        const key = pair.slice(0, idx).trim()
        if (key === "token") {
          return decodeURIComponent(pair.slice(idx + 1).trim())
        }
      }
    }
    return null
  }

  private verifyJwt(token: string): VerifiedJwt | null {
    try {
      const secret = this.configService.get("JWT_SECRET", { infer: true })
      const parts = token.split(".")
      if (parts.length !== 3 || !secret) return null
      const [headerB64, payloadB64, signatureB64] = parts
      if (!headerB64 || !payloadB64 || !signatureB64) return null

      const expectedSig = crypto
        .createHmac("sha256", secret)
        .update(`${headerB64}.${payloadB64}`)
        .digest("base64url")

      const sigBuf = Buffer.from(signatureB64)
      const expBuf = Buffer.from(expectedSig)
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        return null
      }

      const payload = JSON.parse(
        Buffer.from(payloadB64, "base64url").toString("utf8")
      ) as VerifiedJwt
      if (payload.exp && Date.now() >= payload.exp * 1000) {
        return null
      }
      return payload
    } catch {
      return null
    }
  }

  @Get("stream")
  @Public()
  @ApiOperation({
    summary: "Establish real-time Server-Sent Events (SSE) stream (authenticated per channel)",
  })
  @ApiQuery({
    name: "channel",
    required: false,
    description: "Channel identifier (e.g. partner:ptn_xxx, admin, user:usr_yyy, or global)",
  })
  async stream(
    @Query("channel") channel: string | undefined,
    @Req() req: Request,
    @Res() res: Response
  ): Promise<void> {
    const rawChannel = (channel || "global").trim()
    const lowerChannel = rawChannel.toLowerCase()
    let targetChannel = rawChannel

    const isPublicServiceChannel = lowerChannel.startsWith("public:service:")
    if (lowerChannel === "global") {
      targetChannel = "global"
    } else if (isPublicServiceChannel) {
      const serviceId = rawChannel.slice("public:service:".length).trim()
      if (!/^[a-zA-Z0-9_-]{3,80}$/.test(serviceId)) {
        throw new ForbiddenException("Kênh realtime dịch vụ không hợp lệ")
      }
      targetChannel = `public:service:${serviceId}`
    } else {
      const token = this.extractToken(req)
      const jwtUser = token ? this.verifyJwt(token) : null
      if (!jwtUser?.sub) {
        throw new UnauthorizedException("Vui lòng đăng nhập để kết nối kênh realtime này")
      }

      const roles = Array.isArray(jwtUser.roles)
        ? jwtUser.roles
        : jwtUser.role
          ? [jwtUser.role]
          : []
      const isAdmin = roles.includes("ADMIN")

      if (lowerChannel === "admin" || lowerChannel.startsWith("admin:")) {
        if (!isAdmin) {
          throw new ForbiddenException("Không có quyền truy cập kênh realtime quản trị")
        }
        targetChannel = lowerChannel
      } else if (lowerChannel.startsWith("partner:")) {
        const partnerId = rawChannel.slice("partner:".length).trim()
        const resolvedId = await this.partnerService.resolveAuthorizedPartnerId(
          jwtUser.sub,
          roles,
          partnerId
        )
        targetChannel = `partner:${resolvedId}`
      } else if (lowerChannel.startsWith("user:")) {
        const userId = rawChannel.slice("user:".length).trim()
        if (!isAdmin && userId !== jwtUser.sub) {
          throw new ForbiddenException("Không có quyền truy cập kênh realtime người dùng khác")
        }
        targetChannel = `user:${userId}`
      } else {
        throw new ForbiddenException("Kênh realtime không hợp lệ")
      }
    }

    // Configure headers for SSE stream
    res.setHeader("Content-Type", "text/event-stream")
    res.setHeader("Cache-Control", "no-cache, no-transform")
    res.setHeader("Connection", "keep-alive")
    res.setHeader("X-Accel-Buffering", "no")
    res.flushHeaders?.()

    // Send immediate connected handshake
    res.write(
      `data: ${JSON.stringify({
        event: "connected",
        channel: targetChannel,
        payload: { ready: true },
        timestamp: Date.now(),
      })}\n\n`
    )

    // Subscribe to domain event stream
    const subscription = this.realtimeService
      .getChannelStream(targetChannel)
      .subscribe({
        next: (msg) => {
          if (!res.writableEnded) {
            res.write(`data: ${msg.data}\n\n`)
          }
        },
        error: (err) => {
          this.logger.error(`SSE stream error on channel ${targetChannel}:`, err)
          if (!res.writableEnded) {
            res.end()
          }
        },
      })

    // Clean up subscription when client disconnects
    req.on("close", () => {
      subscription.unsubscribe()
      if (!res.writableEnded) {
        res.end()
      }
    })
  }
}

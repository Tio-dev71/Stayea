import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Request,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"

import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { UseEnvelope } from "@/shared-kernel/infrastructure/decorators/use-envelope.decorator"

import {
  CreateNotificationDto,
  MarkReadDto,
} from "@/modules/stayea/notification/dtos/notification.dto"
import { StayeaNotificationService } from "@/modules/stayea/notification/stayea-notification.service"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@ApiTags("Stayea - Notification Center")
@ApiBearerAuth()
@Controller("stayea/notifications")
export class StayeaNotificationController {
  constructor(
    private readonly notifService: StayeaNotificationService,
    private readonly partnerService: StayeaPartnerService
  ) {}

  private async resolveReaderIdentity(
    req: { user: { id: string; roles?: string[] } },
    requestedRole?: "user" | "partner" | "admin",
    requestedReaderId?: string
  ): Promise<{ readerId: string; readerRole: "user" | "partner" | "admin" }> {
    const roles = req.user.roles || []
    const isAdmin = roles.includes("ADMIN")

    if (requestedRole === "admin" && isAdmin) {
      return { readerId: req.user.id, readerRole: "admin" }
    }

    if (requestedRole === "partner" && (roles.includes("PARTNER") || isAdmin)) {
      const authorizedPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
        req.user.id,
        roles,
        requestedReaderId
      )
      return { readerId: authorizedPartnerId, readerRole: "partner" }
    }

    return { readerId: req.user.id, readerRole: "user" }
  }

  @Roles("ADMIN")
  @Post("broadcast")
  @UseEnvelope()
  @ApiOperation({
    summary: "Admin broadcast or send direct notification to Hub partners, Users, or All",
  })
  async createBroadcast(
    @Request() req: { user: { id: string; name?: string } },
    @Body() dto: CreateNotificationDto
  ) {
    const senderId = req.user.id
    const senderName = dto.senderName || req.user.name || "Ban Quản Trị STAYEA"
    return this.notifService.createNotification(senderId, senderName, dto)
  }

  @Get("my")
  @UseEnvelope()
  @ApiOperation({
    summary: "Get notifications for current authenticated user, partner, or admin",
  })
  async getMyNotifications(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Query("readerId") readerId?: string,
    @Query("role") role: "user" | "partner" | "admin" = "user",
    @Query("limit") limit = "30"
  ) {
    const resolved = await this.resolveReaderIdentity(req, role, readerId)
    return this.notifService.getNotificationsForReader(
      resolved.readerId,
      resolved.readerRole,
      Math.min(Number(limit) || 30, 100)
    )
  }

  @Post(":id/read")
  @UseEnvelope()
  @ApiOperation({ summary: "Mark a notification as read" })
  async markRead(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") id: string,
    @Body() body: MarkReadDto
  ) {
    const resolved = await this.resolveReaderIdentity(
      req,
      body.readerRole,
      body.readerId
    )
    return this.notifService.markAsRead(id, resolved.readerId, resolved.readerRole)
  }

  @Post("read-all")
  @UseEnvelope()
  @ApiOperation({ summary: "Mark all notifications as read" })
  async markAllRead(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Body() body: MarkReadDto
  ) {
    const resolved = await this.resolveReaderIdentity(
      req,
      body.readerRole,
      body.readerId
    )
    return this.notifService.markAllAsRead(resolved.readerId, resolved.readerRole)
  }

  @Roles("ADMIN")
  @Get("admin/history")
  @UseEnvelope()
  @ApiOperation({ summary: "Admin view: Get all sent broadcast notifications" })
  async getAdminHistory(@Query("limit") limit = "50") {
    return this.notifService.getAdminBroadcastHistory(Math.min(Number(limit) || 50, 100))
  }

  @Roles("ADMIN")
  @Delete("admin/:id")
  @UseEnvelope()
  @ApiOperation({ summary: "Admin delete a notification" })
  async deleteNotification(@Param("id") id: string) {
    return this.notifService.deleteNotification(id)
  }
}

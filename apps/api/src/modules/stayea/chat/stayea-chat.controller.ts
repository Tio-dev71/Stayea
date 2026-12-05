import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Request,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"
import { Throttle } from "@nestjs/throttler"

import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"
import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { SendChatMessageDto, StartCustomerChatDto } from "@/modules/stayea/chat/dtos/chat.dto"
import { StayeaChatService } from "@/modules/stayea/chat/stayea-chat.service"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@ApiTags("Stayea - Realtime Chat & Messages")
@Controller("stayea/chat")
export class StayeaChatController {
  constructor(
    private readonly chatService: StayeaChatService,
    private readonly partnerService: StayeaPartnerService
  ) {}

  // -------------------------------------------------------------
  // Public Customer Chat (STAYEA AI Widget / Mobile Web)
  // -------------------------------------------------------------

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("customer/start")
  @ApiOperation({ summary: "Customer starts chat with consultant from STAYEA AI widget" })
  async startCustomerChat(@Body() dto: StartCustomerChatDto, @Request() req: any) {
    const userId = req?.user?.id || req?.user?.sub
    return this.chatService.startCustomerChat(dto, userId)
  }

  // -------------------------------------------------------------
  // General Conversation Messages
  // -------------------------------------------------------------

  @Public()
  @Get("conversations/:id/messages")
  @ApiOperation({ summary: "Get message history of a conversation" })
  async getMessages(
    @Param("id") id: string,
    @Request() req: { user?: { id?: string; roles?: string[] } },
    @Query("markReadBy") markReadBy?: "admin" | "participant",
    @Query("sessionId") sessionId?: string,
    @Headers("x-chat-session") headerSessionId?: string
  ) {
    const roles = req?.user?.roles || []
    const isAdmin = roles.includes("ADMIN")
    const effectiveSession = sessionId || headerSessionId
    return this.chatService.getMessages(id, isAdmin ? markReadBy : "participant", {
      userId: req?.user?.id,
      isAdmin,
      sessionId: effectiveSession,
    })
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post("conversations/:id/messages")
  @ApiOperation({ summary: "Send a message into conversation" })
  async sendMessage(
    @Param("id") id: string,
    @Body() dto: SendChatMessageDto,
    @Request() req: { user?: { id?: string; roles?: string[] } },
    @Query("sessionId") sessionId?: string,
    @Headers("x-chat-session") headerSessionId?: string
  ) {
    const roles = req?.user?.roles || []
    const isAdmin = roles.includes("ADMIN")
    const safeSenderType = isAdmin ? (dto.senderType || "admin") : "customer"
    const effectiveSession = sessionId || headerSessionId

    if (!isAdmin && dto.senderType === "admin") {
      throw new ForbiddenException("Không có quyền gửi tin nhắn với vai trò quản trị")
    }

    return this.chatService.sendMessage(
      id,
      { ...dto, senderType: safeSenderType },
      { userId: req?.user?.id, isAdmin, sessionId: effectiveSession }
    )
  }

  // -------------------------------------------------------------
  // Admin View: List all conversations
  // -------------------------------------------------------------

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Get("conversations")
  @ApiOperation({ summary: "Admin list conversations with filter and search" })
  async getConversations(
    @Query("type") type?: string,
    @Query("search") search?: string
  ) {
    return this.chatService.getConversations({ type, search })
  }

  // -------------------------------------------------------------
  // Partner Hub & Host Chat Endpoints
  // -------------------------------------------------------------

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Get("partner/:partnerId")
  @ApiOperation({ summary: "Get or create partner conversation with admin" })
  async getPartnerConversation(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("partnerId") partnerId: string
  ) {
    const authorizedPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.chatService.getOrCreatePartnerConversation(authorizedPartnerId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Post("partner/:partnerId/messages")
  @ApiOperation({ summary: "Send message in partner-admin conversation" })
  async sendPartnerMessage(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("partnerId") partnerId: string,
    @Body() dto: SendChatMessageDto
  ) {
    const authorizedPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    const isAdmin = Boolean(req.user.roles?.includes("ADMIN"))
    const chat = await this.chatService.getOrCreatePartnerConversation(authorizedPartnerId)
    return this.chatService.sendMessage(
      chat.conversation.id,
      {
        ...dto,
        senderType: isAdmin ? (dto.senderType || "admin") : "partner",
        senderId: req.user.id,
      },
      { userId: req.user.id, isAdmin: true }
    )
  }
}

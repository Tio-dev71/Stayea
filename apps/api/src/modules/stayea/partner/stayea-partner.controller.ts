import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Request,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"
import { Throttle } from "@nestjs/throttler"

import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"
import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { UseEnvelope } from "@/shared-kernel/infrastructure/decorators/use-envelope.decorator"

import {
  BulkUpdateInventoryDto,
  CreateDraftOrderDto,
  CreatePartnerServiceDto,
  PartnerOrderRespondDto,
  RegisterPartnerDto,
  UpdatePartnerProfileDto,
  UpdatePartnerServiceDto,
} from "@/modules/stayea/partner/dtos/partner.dto"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@ApiTags("Stayea - Partner Hub")
@Controller("stayea/partner")
export class StayeaPartnerController {
  constructor(private readonly partnerService: StayeaPartnerService) {}

  // -------------------------------------------------------------
  // Public / AI Agent Endpoints
  // -------------------------------------------------------------

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post("orders/draft")
  @ApiOperation({
    summary: "AI Agent or Customer creates draft order for Admin review (Status: pending_admin)",
  })
  async createDraftOrder(@Body() dto: CreateDraftOrderDto) {
    // Public draft endpoint can never spoof admin_manual source
    return this.partnerService.createDraftOrder({
      ...dto,
      source: dto.source === "ai_agent" ? "ai_agent" : "direct_customer",
    })
  }

  @Public()
  @Get("catalog/services")
  @ApiOperation({ summary: "Get all active services across partners for discovery / AI catalog" })
  async getCatalogServices(
    @Query("type") type?: string,
    @Query("search") search?: string,
    @Query("location") location?: string
  ) {
    return this.partnerService.getAllActiveServices({ type, search, location })
  }

  @Public()
  @Get("catalog/inventory")
  @ApiOperation({ summary: "Check service calendar availability by service ID" })
  async checkAvailability(
    @Query("serviceId") serviceId: string,
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string
  ) {
    return this.partnerService.getInventory(serviceId, startDate, endDate)
  }

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Get("directory")
  @ApiOperation({ summary: "Admin: Get partner directory" })
  async getPartnerDirectory() {
    return this.partnerService.getAllPartnersForAdmin()
  }

  // -------------------------------------------------------------
  // Partner Authenticated / Self-Service Endpoints
  // -------------------------------------------------------------

  @ApiBearerAuth()
  @Post("register")
  @ApiOperation({ summary: "Register current authenticated user as a STAYEA Partner" })
  async register(
    @Request() req: { user: { id: string } },
    @Body() dto: RegisterPartnerDto
  ) {
    return this.partnerService.registerPartner(req.user.id, dto)
  }

  @ApiBearerAuth()
  @Get("profile")
  @UseEnvelope()
  @ApiOperation({ summary: "Get partner profile for current user" })
  async getProfile(@Request() req: { user: { id: string } }) {
    const profile = await this.partnerService.getProfileByUserId(req.user.id)
    return profile
  }

  @ApiBearerAuth()
  @Get("my-profiles")
  @UseEnvelope()
  @ApiOperation({ summary: "Get all partner facilities/branches for current user" })
  async getMyProfiles(@Request() req: { user: { id: string } }) {
    return this.partnerService.getAllProfilesByUserId(req.user.id)
  }

  @ApiBearerAuth()
  @Patch("profile")
  @UseEnvelope()
  @ApiOperation({ summary: "Update partner profile" })
  async updateProfile(
    @Request() req: { user: { id: string } },
    @Body() dto: UpdatePartnerProfileDto
  ) {
    return this.partnerService.updateProfile(req.user.id, dto)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Get("summary")
  @UseEnvelope()
  @ApiOperation({ summary: "Get partner dashboard KPIs, recent orders and metrics" })
  async getSummary(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.getPartnerSummary(targetPartnerId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Get("services")
  @UseEnvelope()
  @ApiOperation({ summary: "Get all services of current partner" })
  async getMyServices(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.getPartnerServices(targetPartnerId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Post("services")
  @UseEnvelope()
  @ApiOperation({ summary: "Create a new partner service (Homestay, Car fleet, Tour)" })
  async createService(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Body() dto: CreatePartnerServiceDto
  ) {
    const partnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      dto.partnerId
    )
    return this.partnerService.createService(partnerId, dto)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Patch("services/:id")
  @UseEnvelope()
  @ApiOperation({ summary: "Update service details, price, images" })
  async updateService(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") serviceId: string,
    @Body() dto: UpdatePartnerServiceDto,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.updateService(targetPartnerId, serviceId, dto)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Delete("services/:id")
  @UseEnvelope()
  @ApiOperation({ summary: "Delete service" })
  async deleteService(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") serviceId: string,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.deleteService(targetPartnerId, serviceId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Post("inventory/bulk")
  @UseEnvelope()
  @ApiOperation({ summary: "Bulk update availability / prices for date ranges" })
  async bulkUpdateInventory(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Body() dto: BulkUpdateInventoryDto,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.bulkUpdateInventory(targetPartnerId, dto)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Get("orders")
  @UseEnvelope()
  @ApiOperation({ summary: "Get all orders assigned to current partner" })
  async getMyOrders(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Query("partnerId") partnerId?: string,
    @Query("status") status?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.partnerService.getPartnerOrders(targetPartnerId, status)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Patch("orders/:id/respond")
  @UseEnvelope()
  @ApiOperation({ summary: "Partner accepts or declines order sent from Admin" })
  async respondOrder(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") orderId: string,
    @Body() dto: PartnerOrderRespondDto,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    if (!targetPartnerId) throw new BadRequestException("Chưa có hồ sơ đối tác")
    return this.partnerService.partnerRespondOrder(targetPartnerId, orderId, dto)
  }
}

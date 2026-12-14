import { Request } from "@nestjs/common"
import { StayeaFleetService } from "./stayea-fleet.service.js"
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"

import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { UseEnvelope } from "@/shared-kernel/infrastructure/decorators/use-envelope.decorator"

import { AdminVerifyFleetVehicleDto } from "@/modules/stayea/partner/dtos/fleet.dto"
import {
  AdminApproveOrderDto,
  AdminCreatePartnerDto,
  AdminUpdatePartnerStatusDto,
  AdminUpdateServiceStatusDto,
} from "@/modules/stayea/partner/dtos/partner.dto"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@ApiTags("Stayea - Admin Partner Management")
@Controller("stayea/admin/partners")
@ApiBearerAuth()
@Roles("ADMIN")
export class StayeaPartnerAdminController {
  constructor(private readonly partnerService: StayeaPartnerService, private readonly fleet: StayeaFleetService) {}

  @Get("fleet/queue")
  @ApiOperation({ summary: "Admin: List all partner fleet vehicles across the platform (unverified first)" })
  fleetQueue() {
    return this.fleet.listAllForAdmin()
  }

  @Get(":partnerId/fleet")
  fleetList(@Param("partnerId") partnerId: string) {
    return this.fleet.reviewList(partnerId)
  }

  @Patch(":partnerId/fleet/:id/verify")
  verifyVehicle(
    @Param("partnerId") partnerId: string,
    @Param("id") id: string,
    @Request() req: { user: { id: string } },
    @Body() input: AdminVerifyFleetVehicleDto
  ) {
    return this.fleet.verify(partnerId, id, req.user.id, input.registrationReference, input.insuranceUntil)
  }

  @Post()
  @UseEnvelope()
  @ApiOperation({ summary: "Create a new partner profile directly (Admin only)" })
  async createPartner(@Body() dto: AdminCreatePartnerDto) {
    return this.partnerService.adminCreatePartner(dto)
  }

  @Get()
  @UseEnvelope()
  @ApiOperation({ summary: "List all partner profiles with filter (Admin only)" })
  async getPartners(
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("type") type?: string
  ) {
    return this.partnerService.getAllPartnersForAdmin({ search, status, type })
  }

  @Patch(":id/status")
  @UseEnvelope()
  @ApiOperation({ summary: "Approve, suspend or adjust partner commission rate" })
  async updatePartnerStatus(
    @Param("id") id: string,
    @Body() dto: AdminUpdatePartnerStatusDto
  ) {
    return this.partnerService.adminUpdatePartnerStatus(id, dto)
  }

  @Get("orders/queue")
  @UseEnvelope()
  @ApiOperation({ summary: "View orders in approval queue (e.g. pending_admin, sent_to_partner)" })
  async getOrders(
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("partnerId") partnerId?: string
  ) {
    return this.partnerService.getAdminOrders({ status, search, partnerId })
  }

  @Patch("orders/:id/approve")
  @UseEnvelope()
  @ApiOperation({ summary: "Admin approves order and dispatches to partner (transitions to sent_to_partner)" })
  async approveOrder(
    @Param("id") orderId: string,
    @Body() dto: AdminApproveOrderDto
  ) {
    return this.partnerService.adminApproveOrder(orderId, dto)
  }

  @Patch("orders/:id/reject")
  @UseEnvelope()
  @ApiOperation({ summary: "Admin cancels or rejects an order" })
  async rejectOrder(
    @Param("id") orderId: string,
    @Body("reason") reason?: string,
    @Body("expectedStatus") expectedStatus?: string
  ) {
    return this.partnerService.adminRejectOrder(orderId, reason, expectedStatus)
  }

  @Patch("orders/:id/complete")
  @UseEnvelope()
  @ApiOperation({ summary: "Mark order as completed" })
  async completeOrder(@Param("id") orderId: string) {
    return this.partnerService.completeOrder(orderId)
  }

  @Get("catalog/services")
  @UseEnvelope()
  @ApiOperation({ summary: "List all partner services for moderation (Admin only)" })
  async getAdminServices(
    @Query("status") status?: string,
    @Query("partnerId") partnerId?: string,
    @Query("type") type?: string,
    @Query("search") search?: string
  ) {
    return this.partnerService.adminGetAllServices({ status, partnerId, type, search })
  }

  @Delete("catalog/services/:id")
  @UseEnvelope()
  @ApiOperation({ summary: "Archive a service without losing orders or vehicle records" })
  async deleteService(@Param("id") id: string) {
    return this.partnerService.adminDeleteService(id)
  }

  @Patch("catalog/services/:id/status")
  @UseEnvelope()
  @ApiOperation({ summary: "Approve or suspend a partner service listing" })
  async updateServiceStatus(
    @Param("id") id: string,
    @Body() dto: AdminUpdateServiceStatusDto
  ) {
    return this.partnerService.adminUpdateServiceStatus(id, dto)
  }
}

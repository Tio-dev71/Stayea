import { Body, Controller, Get, Param, Post, Put, Request } from '@nestjs/common'

import { Roles } from '@/shared-kernel/infrastructure/decorators/roles.decorator'

import {
  FleetHandoverDto,
  FleetReturnDto,
  SaveFleetVehicleDto,
} from '@/modules/stayea/partner/dtos/fleet.dto'

import { StayeaFleetService } from './stayea-fleet.service.js'
import { StayeaPartnerService } from './stayea-partner.service.js'

type FleetRequest = { user: { id: string; roles?: string[] }; query: { partnerId?: string } }

@Roles('PARTNER')
@Controller('stayea/partner/fleet')
export class StayeaFleetController {
  constructor(
    private readonly partners: StayeaPartnerService,
    private readonly fleet: StayeaFleetService,
  ) {}
  private owner(req: FleetRequest) {
    return this.partners.resolveAuthorizedPartnerId(req.user.id, req.user.roles, req.query.partnerId)
  }
  @Get('services/:id')
  async list(@Request() req: FleetRequest, @Param('id') id: string) {
    return this.fleet.list(await this.owner(req), id)
  }
  @Get('services/:id/handovers')
  async handovers(@Request() req: FleetRequest, @Param('id') id: string) {
    return this.fleet.openOrderHandovers(await this.owner(req), id)
  }
  @Put('services/:id')
  async save(
    @Request() req: FleetRequest,
    @Param('id') id: string,
    @Body() input: SaveFleetVehicleDto,
  ) {
    return this.fleet.save(await this.owner(req), id, input)
  }
  @Post('orders/:id/handover')
  async handover(
    @Request() req: FleetRequest,
    @Param('id') id: string,
    @Body() input: FleetHandoverDto,
  ) {
    return this.fleet.handover(await this.owner(req), req.user.id, id, input)
  }
  @Post('orders/:id/return')
  async receive(
    @Request() req: FleetRequest,
    @Param('id') id: string,
    @Body() input: FleetReturnDto,
  ) {
    return this.fleet.receive(await this.owner(req), id, input)
  }
}

import { StayeaFleetService } from "./stayea-fleet.service.js"
import { StayeaFleetController } from "./stayea-fleet.controller.js"
import { Module } from "@nestjs/common"

import { StayeaPartnerAdminController } from "@/modules/stayea/partner/stayea-partner-admin.controller"
import { StayeaPartnerController } from "@/modules/stayea/partner/stayea-partner.controller"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@Module({
  controllers: [StayeaFleetController, StayeaPartnerController, StayeaPartnerAdminController],
  providers: [StayeaFleetService, StayeaPartnerService],
  exports: [StayeaPartnerService],
})
export class StayeaPartnerModule {}

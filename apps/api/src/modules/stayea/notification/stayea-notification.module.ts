import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"

import { StayeaNotificationController } from "@/modules/stayea/notification/stayea-notification.controller"
import { StayeaNotificationService } from "@/modules/stayea/notification/stayea-notification.service"
import { StayeaPartnerModule } from "@/modules/stayea/partner/stayea-partner.module"

@Module({
  imports: [ConfigModule, StayeaPartnerModule],
  controllers: [StayeaNotificationController],
  providers: [StayeaNotificationService],
  exports: [StayeaNotificationService],
})
export class StayeaNotificationModule {}

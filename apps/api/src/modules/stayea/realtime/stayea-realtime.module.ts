import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { StayeaPartnerModule } from "@/modules/stayea/partner/stayea-partner.module"
import { StayeaRealtimeController } from "@/modules/stayea/realtime/stayea-realtime.controller"
import { StayeaRealtimeService } from "@/modules/stayea/realtime/stayea-realtime.service"

@Module({
  imports: [ConfigModule, StayeaPartnerModule],
  controllers: [StayeaRealtimeController],
  providers: [StayeaRealtimeService],
  exports: [StayeaRealtimeService],
})
export class StayeaRealtimeModule {}


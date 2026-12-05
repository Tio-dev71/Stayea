import { Module } from "@nestjs/common"

import { StayeaChatController } from "@/modules/stayea/chat/stayea-chat.controller"
import { StayeaChatService } from "@/modules/stayea/chat/stayea-chat.service"
import { StayeaPartnerModule } from "@/modules/stayea/partner/stayea-partner.module"

@Module({
  imports: [StayeaPartnerModule],
  controllers: [StayeaChatController],
  providers: [StayeaChatService],
  exports: [StayeaChatService],
})
export class StayeaChatModule {}

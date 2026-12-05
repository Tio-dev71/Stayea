import { Module } from "@nestjs/common"

import { StayeaBlogController } from "@/modules/stayea/blog/stayea-blog.controller"
import { StayeaBlogService } from "@/modules/stayea/blog/stayea-blog.service"
import { StayeaPartnerModule } from "@/modules/stayea/partner/stayea-partner.module"

@Module({
  imports: [StayeaPartnerModule],
  controllers: [StayeaBlogController],
  providers: [StayeaBlogService],
  exports: [StayeaBlogService],
})
export class StayeaBlogModule {}

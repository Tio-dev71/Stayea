import { FlightRequestController } from "./flight-request.controller.js"
import { FlightRequestService } from "./flight-request.service.js"
import { Module } from "@nestjs/common"

import { StayeaBookingController } from "@/modules/stayea/booking/stayea-booking.controller"
import { StayeaBookingService } from "@/modules/stayea/booking/stayea-booking.service"
import { StayeaNotificationModule } from "@/modules/stayea/notification/stayea-notification.module"

@Module({
  imports: [StayeaNotificationModule],
  controllers: [StayeaBookingController, FlightRequestController],
  providers: [StayeaBookingService, FlightRequestService],
  exports: [StayeaBookingService],
})
export class StayeaBookingModule {}

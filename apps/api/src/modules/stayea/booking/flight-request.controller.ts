import { Body, Controller, Get, Param, Patch, Post, Query, Request } from "@nestjs/common"
import { Throttle } from "@nestjs/throttler"
import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"
import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { FlightRequestService } from "./flight-request.service.js"

@Controller("stayea/flight-requests")
export class FlightRequestController {
  constructor(private readonly service: FlightRequestService) {}

  @Public()
  @Post()
  @Throttle({ default: { limit: 6, ttl: 60000 } })
  create(@Body() body: unknown) {
    return this.service.create(body)
  }

  @Roles("ADMIN")
  @Get()
  list(@Query("page") page = "0", @Query("all") all = "false") {
    return this.service.list(Number(page), all === "true")
  }

  @Roles("ADMIN")
  @Patch(":id")
  change(@Param("id") id: string, @Request() req: { user: { id: string } }, @Body() body: unknown) {
    return this.service.change(id, req.user.id, body)
  }
}

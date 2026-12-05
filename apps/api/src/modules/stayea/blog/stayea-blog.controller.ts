import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
} from "@nestjs/common"
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger"

import { Public } from "@/shared-kernel/infrastructure/decorators/public.decorator"
import { Roles } from "@/shared-kernel/infrastructure/decorators/roles.decorator"
import { StayeaBlogService } from "@/modules/stayea/blog/stayea-blog.service"
import { CreateBlogDto, UpdateBlogDto } from "@/modules/stayea/blog/dtos/blog.dto"
import { StayeaPartnerService } from "@/modules/stayea/partner/stayea-partner.service"

@ApiTags("stayea-blogs")
@Controller("stayea/blogs")
export class StayeaBlogController {
  constructor(
    private readonly blogService: StayeaBlogService,
    private readonly partnerService: StayeaPartnerService
  ) {}

  // ==========================================
  // 1. PUBLIC ENDPOINTS (Customers, AI Concierge)
  // ==========================================

  @Public()
  @Get()
  @ApiOperation({ summary: "Get published blogs / travel guides" })
  async getPublishedBlogs(
    @Query("category") category?: string,
    @Query("search") search?: string,
    @Query("partnerId") partnerId?: string,
    @Query("limit") limit?: number,
    @Query("offset") offset?: number
  ) {
    return this.blogService.getPublishedBlogs({
      category,
      search,
      partnerId,
      limit: limit ? Number(limit) : 20,
      offset: offset ? Number(offset) : 0,
    })
  }

  // ==========================================
  // 2. ADMIN ENDPOINTS (STAYEA Portal)
  // ==========================================

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Get("admin/all")
  @ApiOperation({ summary: "Admin: Get all blogs (drafts, published, archived)" })
  async getAllBlogsForAdmin(
    @Query("search") search?: string,
    @Query("status") status?: string,
    @Query("category") category?: string
  ) {
    return this.blogService.getAllBlogsForAdmin({ search, status, category })
  }

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Post("admin")
  @ApiOperation({ summary: "Admin: Create a new blog / travel article" })
  async createAdminBlog(@Body() dto: CreateBlogDto) {
    return this.blogService.createBlog(dto, undefined, "Ban Quản Trị STAYEA")
  }

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Put("admin/:id")
  @ApiOperation({ summary: "Admin: Update blog article" })
  async updateAdminBlog(
    @Param("id") id: string,
    @Body() dto: UpdateBlogDto
  ) {
    return this.blogService.updateBlog(id, dto)
  }

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Delete("admin/:id")
  @ApiOperation({ summary: "Admin: Delete blog article" })
  async deleteAdminBlog(@Param("id") id: string) {
    return this.blogService.deleteBlog(id)
  }

  @ApiBearerAuth()
  @Roles("ADMIN")
  @Patch("admin/:id/status")
  @ApiOperation({ summary: "Admin: Update blog status" })
  async updateBlogStatus(
    @Param("id") id: string,
    @Body("status") status: "draft" | "published" | "archived"
  ) {
    if (!status || !["draft", "published", "archived"].includes(status)) {
      throw new BadRequestException("Trạng thái bài viết không hợp lệ (draft | published | archived)")
    }
    return this.blogService.updateBlog(id, { status })
  }

  // ==========================================
  // 3. PARTNER HUB ENDPOINTS (hub.stayea.com)
  // ==========================================

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Get("partner/my")
  @ApiOperation({ summary: "Partner: Get all articles for a partner" })
  async getPartnerBlogs(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.blogService.getPartnerBlogs(targetPartnerId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Post("partner")
  @ApiOperation({ summary: "Partner: Create a new blog / travel article" })
  async createPartnerBlog(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Body() dto: CreateBlogDto,
    @Query("partnerId") partnerId?: string
  ) {
    const finalPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      dto.partnerId || partnerId
    )
    return this.blogService.createBlog(dto, finalPartnerId)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Put("partner/:id")
  @ApiOperation({ summary: "Partner: Update blog article" })
  async updatePartnerBlog(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") id: string,
    @Body() dto: UpdateBlogDto,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.blogService.updateBlog(id, dto, targetPartnerId, true)
  }

  @ApiBearerAuth()
  @Roles("PARTNER")
  @Delete("partner/:id")
  @ApiOperation({ summary: "Partner: Delete blog article" })
  async deletePartnerBlog(
    @Request() req: { user: { id: string; roles?: string[] } },
    @Param("id") id: string,
    @Query("partnerId") partnerId?: string
  ) {
    const targetPartnerId = await this.partnerService.resolveAuthorizedPartnerId(
      req.user.id,
      req.user.roles,
      partnerId
    )
    return this.blogService.deleteBlog(id, targetPartnerId, true)
  }

  // ==========================================
  // 4. DETAIL ENDPOINT (Must be last to avoid route conflicts)
  // ==========================================

  @Public()
  @Get(":idOrSlug")
  @ApiOperation({ summary: "Get published blog article details by ID or Slug" })
  async getBlogDetail(@Param("idOrSlug") idOrSlug: string) {
    return this.blogService.getBlogByIdOrSlug(idOrSlug)
  }
}

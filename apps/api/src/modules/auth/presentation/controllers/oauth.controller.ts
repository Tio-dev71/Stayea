import { randomBytes } from 'node:crypto'
import { CACHE_MANAGER } from '@nestjs/cache-manager'
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  Optional,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AuthGuard } from '@nestjs/passport'
import { ApiOperation, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'

import { OAuthService } from '@/modules/auth/application/services/oauth.service'
import { Public } from '@/shared-kernel/infrastructure/decorators/public.decorator'

import type { Env } from '@/app/config/env.schema'
import type { OAuthUserProfile } from '@/modules/auth/application/ports/oauth.port'
import type { Cache } from 'cache-manager'
import type { Request, Response } from 'express'

type OAuthRequest = Request & { user?: OAuthUserProfile }
interface StoredOAuthTokens {
  accessToken: string
  refreshToken: string
}

@ApiTags('auth')
@Controller('auth/oauth')
@Public()
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name)
  private readonly fallbackCodes = new Map<string, { payload: StoredOAuthTokens; expiresAt: number }>()

  constructor(
    private readonly oauthService: OAuthService,
    private readonly configService: ConfigService<Env, true>,
    @Optional() @Inject(CACHE_MANAGER) private readonly cacheManager?: Cache,
  ) {}

  // ── Google Server OAuth ──────────────────────────────────────────────────

  @Get('google')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Initiate Google OAuth login' })
  initiateGoogle() {
    // Passport AuthGuard('google') handles the redirect — this method is never reached
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Google OAuth callback' })
  async googleCallback(@Req() req: OAuthRequest, @Res() res: Response) {
    await this.handleCallback(req, res)
  }

  // ── GitHub Server OAuth ──────────────────────────────────────────────────

  @Get('github')
  @UseGuards(AuthGuard('github'))
  @ApiOperation({ summary: 'Initiate GitHub OAuth login' })
  initiateGithub() {
    // Passport AuthGuard('github') handles the redirect — this method is never reached
  }

  @Get('github/callback')
  @UseGuards(AuthGuard('github'))
  @ApiOperation({ summary: 'GitHub OAuth callback' })
  async githubCallback(@Req() req: OAuthRequest, @Res() res: Response) {
    await this.handleCallback(req, res)
  }

  // ── Single-Use Authorization Code Exchange ───────────────────────────────

  @Post('exchange')
  @HttpCode(200)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiOperation({ summary: 'Exchange short-lived single-use OAuth code for session tokens' })
  async exchangeCode(
    @Body() dto: { code?: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<StoredOAuthTokens> {
    const code = dto?.code?.trim()
    if (!code || code.length < 32) {
      throw new BadRequestException('Invalid OAuth exchange code')
    }

    const cacheKey = `oauth:code:${code}`
    let tokens: StoredOAuthTokens | undefined

    if (this.cacheManager) {
      tokens = await this.cacheManager.get<StoredOAuthTokens>(cacheKey)
      if (tokens) {
        await this.cacheManager.del(cacheKey)
      }
    }
    if (!tokens) {
      const mem = this.fallbackCodes.get(code)
      this.fallbackCodes.delete(code)
      if (mem && mem.expiresAt > Date.now()) {
        tokens = mem.payload
      }
    }

    if (!tokens) {
      throw new UnauthorizedException('OAuth exchange code is invalid or expired')
    }

    const isProd = process.env['NODE_ENV'] === 'production'
    const common = {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax' as const,
      path: '/',
      ...(isProd ? { domain: '.stayea.com' } : {}),
    }
    res.cookie('token', tokens.accessToken, { ...common, maxAge: 7 * 24 * 60 * 60 * 1000 })
    res.cookie('refreshToken', tokens.refreshToken, { ...common, maxAge: 30 * 24 * 60 * 60 * 1000 })
    return tokens
  }

  // ── Shared ────────────────────────────────────────────────────────────────

  private async handleCallback(req: OAuthRequest, res: Response) {
    const frontendUrl =
      this.configService.get('FRONTEND_URL', { infer: true }) || 'https://stayea.com'

    try {
      if (!req.user) {
        return res.redirect(`${frontendUrl}/login?error=oauth_failed`)
      }

      const { accessToken, refreshToken } = await this.oauthService.findOrCreateUser(req.user)
      const code = randomBytes(32).toString('hex')
      const payload: StoredOAuthTokens = { accessToken, refreshToken }

      if (this.cacheManager) {
        await this.cacheManager.set(`oauth:code:${code}`, payload, 60_000)
      } else {
        this.fallbackCodes.set(code, { payload, expiresAt: Date.now() + 60_000 })
      }

      return res.redirect(`${frontendUrl}/oauth/callback?code=${encodeURIComponent(code)}`)
    } catch (error: unknown) {
      const err = error as Error
      this.logger.error(`OAuth callback failed: ${err?.message}`, err?.stack)
      return res.redirect(`${frontendUrl}/login?error=oauth_error`)
    }
  }
}

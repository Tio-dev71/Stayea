import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Request,
  Res,
} from '@nestjs/common'
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { Response } from 'express'

import { AuthService } from '@/modules/auth/application/services/auth.service'
import { LoginDto, LoginResponseDto } from '@/modules/auth/presentation/dtos/login.dto'
import {
  LogoutDto,
  LogoutResponseDto,
  LogoutAllResponseDto,
} from '@/modules/auth/presentation/dtos/logout.dto'
import {
  RefreshTokenDto,
  RefreshTokenResponseDto,
} from '@/modules/auth/presentation/dtos/refresh-token.dto'
import { RegisterDto, RegisterResponseDto } from '@/modules/auth/presentation/dtos/register.dto'
import {
  RevokeSessionDto,
  RevokeSessionResponseDto,
} from '@/modules/auth/presentation/dtos/revoke-session.dto'
import { SessionResponseDto } from '@/modules/auth/presentation/dtos/session-response.dto'
import { SessionsListResponseDto } from '@/modules/auth/presentation/dtos/sessions-list-response.dto'
import { Public } from '@/shared-kernel/infrastructure/decorators/public.decorator'

import type { RoleType } from '@/shared-kernel/domain/value-objects/role.vo'

function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return undefined
}

function setAuthCookies(res: Response | undefined, accessToken?: string, refreshToken?: string) {
  if (!res || typeof res.cookie !== 'function') return
  const isProd = process.env['NODE_ENV'] === 'production'
  const common = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    ...(isProd ? { domain: '.stayea.com' } : {}),
  }
  if (accessToken) {
    res.cookie('token', accessToken, { ...common, maxAge: 7 * 24 * 60 * 60 * 1000 })
  }
  if (refreshToken) {
    res.cookie('refreshToken', refreshToken, { ...common, maxAge: 30 * 24 * 60 * 60 * 1000 })
  }
}

function clearAuthCookies(res: Response | undefined) {
  if (!res || typeof res.clearCookie !== 'function') return
  const isProd = process.env['NODE_ENV'] === 'production'
  const opts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
  }
  res.clearCookie('token', opts)
  res.clearCookie('refreshToken', opts)
  if (isProd) {
    res.clearCookie('token', { ...opts, domain: '.stayea.com' })
    res.clearCookie('refreshToken', { ...opts, domain: '.stayea.com' })
  }
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(201)
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a new user' })
  @ApiResponse({ status: 201, type: RegisterResponseDto })
  async register(
    @Body() dto: RegisterDto,
    @Res({ passthrough: true }) res?: Response,
  ): Promise<RegisterResponseDto> {
    const result = await this.authService.register(dto.email, dto.password, dto.name)
    setAuthCookies(res, result.accessToken, result.refreshToken)
    return result
  }

  @Post('login')
  @HttpCode(200)
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'User login' })
  @ApiResponse({ status: 200, type: LoginResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Request() req: {
      headers: Record<string, string | string[] | undefined>
      socket?: { remoteAddress?: string }
    },
    @Res({ passthrough: true }) res?: Response,
  ): Promise<LoginResponseDto> {
    const deviceContext = {
      ipAddress:
        (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ??
        req.socket?.remoteAddress,
      userAgent: req.headers['user-agent'] as string | undefined,
    }
    const result = await this.authService.login(dto.email, dto.password, deviceContext)
    setAuthCookies(res, result.accessToken, result.refreshToken)
    return result
  }

  /**
   * No JwtAuthGuard: when the access token has expired, the refresh token is used to obtain a new one,
   * so Bearer authentication cannot pass at that point.
   * Refresh rotates the refresh token (the old one is revoked).
   */
  @Post('refresh-token')
  @HttpCode(200)
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Refresh access token',
    description:
      'Use a refresh token (body or HttpOnly cookie) to obtain a new access token',
  })
  @ApiResponse({ status: 200, type: RefreshTokenResponseDto })
  async refreshToken(
    @Body() dto: RefreshTokenDto,
    @Request() req?: { headers?: Record<string, string | string[] | undefined> },
    @Res({ passthrough: true }) res?: Response,
  ): Promise<RefreshTokenResponseDto> {
    const token =
      dto?.refreshToken || readCookie(req?.headers?.['cookie'] as string | undefined, 'refreshToken')
    if (!token) {
      throw new BadRequestException('Refresh Token must not be empty')
    }
    const result = await this.authService.refreshToken(token)
    setAuthCookies(res, result.accessToken, result.refreshToken)
    return result
  }

  @Get('session')

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current session info' })
  @ApiResponse({ status: 200, type: SessionResponseDto })
  async getSession(
    @Request() req: Express.Request & {
      user: { id: string; email: string; roles: string[]; sessionId: string }
    },
  ): Promise<SessionResponseDto> {
    const role = (req.user.roles[0] as RoleType | undefined) ?? 'USER'
    return this.authService.getSession(req.user.sessionId, req.user.id, req.user.email, role)
  }

  @Get('sessions')

  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions' })
  @ApiResponse({ status: 200, type: SessionsListResponseDto })
  async listSessions(
    @Request() req: Express.Request & { user: { id: string; sessionId: string } },
  ): Promise<SessionsListResponseDto> {
    return this.authService.listSessions(req.user.id, req.user.sessionId)
  }

  @Post('logout')
  @HttpCode(200)
  @Public()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Logout (single device)' })
  @ApiResponse({ status: 200, type: LogoutResponseDto })
  async logout(
    @Body() dto?: LogoutDto,
    @Request() req?: { headers?: Record<string, string | string[] | undefined> },
    @Res({ passthrough: true }) res?: Response,
  ): Promise<LogoutResponseDto> {
    clearAuthCookies(res)
    const token =
      dto?.refreshToken || readCookie(req?.headers?.['cookie'] as string | undefined, 'refreshToken')
    if (!token) {
      return {
        success: true,
        message: 'Logged out successfully',
      }
    }
    const success = await this.authService.logout(token)
    return {
      success,
      message: success
        ? 'Logged out successfully'
        : 'Logout failed: session not found or already expired',
    }
  }

  @Post('revoke-session')
  @HttpCode(200)

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific session' })
  @ApiResponse({ status: 200, type: RevokeSessionResponseDto })
  async revokeSession(
    @Body() dto: RevokeSessionDto,
    @Request() req: Express.Request & { user: { id: string; sessionId: string } },
  ): Promise<RevokeSessionResponseDto> {
    return this.authService.revokeSession(dto.sessionId, req.user.id, req.user.sessionId)
  }

  @Post('revoke-sessions')
  @HttpCode(200)

  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke all sessions' })
  @ApiResponse({ status: 200, type: LogoutAllResponseDto })
  async revokeSessions(
    @Request() req: Express.Request & { user: { id: string } },
  ): Promise<LogoutAllResponseDto> {
    const revokedCount = await this.authService.revokeAllSessions(req.user.id)
    return {
      revokedCount,
      message: `All sessions revoked successfully. Total: ${revokedCount}`,
    }
  }
}

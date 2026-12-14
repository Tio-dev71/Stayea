import { NextResponse } from 'next/server'
import type { NextProxy, ProxyConfig, NextRequest } from 'next/server'

const PUBLIC_ROUTES = new Set([
  '/',
  '/about',
  '/ho-tro/ho-ngheo',
  '/host',
  '/partner',
  '/stayea-club',
  '/stay',
  '/experience',
  '/packages',
  '/transport',
  '/flight-booking',
  '/phu-quoc',
  '/deals',
  '/service-detail',
  '/terms',
  '/partner-agreement',
  '/login',
  '/register',
  '/oauth/callback',
  '/robots.txt',
  '/sitemap.xml',
])

const PARTNER_PUBLIC_ROUTES = new Set([
  '/login',
  '/register',
  '/oauth/callback',
  '/terms',
  '/partner-agreement',
  '/robots.txt',
  '/sitemap.xml',
])

export const proxy: NextProxy = (request: NextRequest) => {
  const token = request.cookies.get('token')?.value
  const { pathname } = request.nextUrl
  const hostname = request.headers.get('host')?.toLowerCase() || ''
  const isStaticOrApi =
    pathname.startsWith('/api') ||
    /\.(png|jpg|jpeg|gif|webp|svg|ico|woff2?|txt|xml)$/i.test(pathname)

  if (isStaticOrApi) {
    return NextResponse.next()
  }

  // Enforce authentication on Partner Hub subdomains except auth/legal routes
  if (hostname.startsWith('partner.') || hostname.startsWith('hub.')) {
    if (!PARTNER_PUBLIC_ROUTES.has(pathname) && !token) {
      const loginUrl = new URL(`/login?redirectTo=${encodeURIComponent(pathname)}`, request.url)
      return NextResponse.redirect(loginUrl)
    }
    return NextResponse.next()
  }

  // Allow public catalog, marketing, and auth routes
  if (pathname === '/' || PUBLIC_ROUTES.has(pathname)) {
    return NextResponse.next()
  }

  // Require auth token for customer account (/bookings, /profile, /payment, /hub, etc.) and admin (/stayea/*) routes
  if (!token) {
    const loginUrl = new URL(`/login?redirectTo=${encodeURIComponent(pathname)}`, request.url)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config: ProxyConfig = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}

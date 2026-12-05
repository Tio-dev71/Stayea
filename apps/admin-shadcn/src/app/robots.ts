import { env } from '@/config/env'

import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: [
          '/stayea',
          '/stayea/',
          '/hub',
          '/hub/',
          '/payment',
          '/bookings',
          '/settings',
          '/profile',
          '/account-info',
          '/add-payment',
          '/my-deals',
          '/plans',
          '/favorites',
          '/reviews',
          '/api/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}

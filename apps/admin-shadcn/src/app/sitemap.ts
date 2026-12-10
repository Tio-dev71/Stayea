import { env } from '@/config/env'

import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '')
  const now = new Date()
  const routes: Array<{ path: string; changeFrequency: 'daily' | 'weekly' | 'monthly'; priority: number }> = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/stay', changeFrequency: 'daily', priority: 0.9 },
    { path: '/experience', changeFrequency: 'daily', priority: 0.9 },
    { path: '/packages', changeFrequency: 'daily', priority: 0.9 },
    { path: '/transport', changeFrequency: 'daily', priority: 0.9 },
    { path: '/phu-quoc', changeFrequency: 'weekly', priority: 0.85 },
    { path: '/deals', changeFrequency: 'daily', priority: 0.85 },
    { path: '/stayea-club', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/ho-tro/ho-ngheo', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/host', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/partner', changeFrequency: 'monthly', priority: 0.6 },
  ]

  return routes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }))
}

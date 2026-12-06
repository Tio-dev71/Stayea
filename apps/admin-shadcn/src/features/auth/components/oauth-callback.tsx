'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

import { setToken, setRefreshToken, setUser } from '@/lib/token'

export function OAuthCallbackPage() {
  const searchParams = useSearchParams()

  useEffect(() => {
    const token = searchParams.get('token')
    const refreshToken = searchParams.get('refreshToken')

    if (token && refreshToken) {
      setToken(token)
      setRefreshToken(refreshToken)
      if (typeof window !== 'undefined') {
        localStorage.setItem('stayea_auth_state', 'logged_in')
      }
      const rawReturn = searchParams.get('returnUrl') || searchParams.get('redirectTo') || '/'
      const returnUrl = /^\/(?![/\\])/.test(rawReturn) ? rawReturn : '/'
      // Retrieve user profile to store user cookie with role (e.g. ADMIN)
      import('@/lib/stayea-api-service').then(({ stayeaApi }) => {
        stayeaApi.getProfile().then((profile) => {
          if (profile && typeof window !== 'undefined') {
            setUser({
              id: profile.id,
              email: profile.email,
              name: profile.name || profile.displayName || profile.email,
              displayName: profile.displayName || null,
              avatarUrl: profile.avatarUrl || null,
              role: profile.role || 'USER',
            })
          }
        }).finally(() => {
          window.location.href = returnUrl
        })
      }).catch(() => {
        window.location.href = returnUrl
      })
    } else {
      window.location.href = '/login'
    }
  }, [searchParams])

  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-muted-foreground">Đang hoàn tất đăng nhập STAYEA...</p>
    </div>
  )
}

'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect } from 'react'

import { setToken, setRefreshToken, setUser } from '@/lib/token'

export function OAuthCallbackPage() {
  const searchParams = useSearchParams()

  useEffect(() => {
    const code = searchParams.get('code')
    const legacyToken = searchParams.get('token')
    const legacyRefresh = searchParams.get('refreshToken')
    const rawReturn = searchParams.get('returnUrl') || searchParams.get('redirectTo') || '/'
    const returnUrl = /^\/(?![/\\])/.test(rawReturn) ? rawReturn : '/'

    const finalizeLogin = (token: string, refreshToken: string) => {
      setToken(token)
      setRefreshToken(refreshToken)
      if (typeof window !== 'undefined') {
        localStorage.setItem('stayea_auth_state', 'logged_in')
      }
      import('@/lib/stayea-api-service')
        .then(({ stayeaApi }) => {
          stayeaApi
            .getProfile()
            .then((profile) => {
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
            })
            .finally(() => {
              window.location.href = returnUrl
            })
        })
        .catch(() => {
          window.location.href = returnUrl
        })
    }

    if (code) {
      fetch('/api/auth/oauth/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code }),
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('exchange_failed')
          const body = await res.json()
          const payload = body?.data ?? body
          if (payload?.accessToken && payload?.refreshToken) {
            finalizeLogin(payload.accessToken, payload.refreshToken)
          } else {
            window.location.href = '/login?error=oauth_exchange'
          }
        })
        .catch(() => {
          window.location.href = '/login?error=oauth_exchange'
        })
      return
    }

    if (legacyToken && legacyRefresh) {
      finalizeLogin(legacyToken, legacyRefresh)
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

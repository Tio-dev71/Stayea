import {
  USER_ROLE_REPOSITORY,
  type UserRoleRepository,
} from '@/modules/auth/application/ports/user-role.repository.port'

/**
 * E2E authentication helpers
 *
 * Uses the real login flow to obtain access tokens,
 * ensuring end-to-end authenticity.
 */
import { createRequest } from './create-request.js'

import type { INestApplication } from '@nestjs/common'
import type { Agent } from 'supertest'

/**
 * Register and login a test user, returning the access token.
 * Emails should use the e2ePrefix from globalThis to ensure namespace isolation.
 */
export async function registerAndLogin(
  app: INestApplication,
  email: string,
  password: string,
  name = 'Test User',
  role?: 'ADMIN',
): Promise<string> {
  const registration = await createRequest(app)
    .post('/api/auth/register')
    .send({ email, password, name })
    .expect(201)
  if (role)
    await app.get<UserRoleRepository>(USER_ROLE_REPOSITORY).setRole(registration.body.user.id, role)

  const loginRes = await createRequest(app)
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200)

  const body = loginRes.body as { accessToken: string }
  return body.accessToken
}

/**
 * Attach the Bearer token to a SuperTest agent chain.
 */
export function withToken(req: Agent, token: string): Agent {
  return req.set('Authorization', `Bearer ${token}`) as unknown as Agent
}

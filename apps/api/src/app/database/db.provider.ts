import { Logger } from '@nestjs/common'
import * as schema from '@workspace/database'
import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import type { DrizzleModuleOptions } from './db.port.js'

const logger = new Logger('DatabasePool')

/**
 * Creates a Drizzle database instance with safe timeouts and pool error handling.
 */
export function createDrizzleInstance(options: DrizzleModuleOptions) {
  const pool = new Pool({
    connectionString: options.connectionString,
    max: options.pool?.max ?? 5,
    min: options.pool?.min ?? 1,
    idleTimeoutMillis: options.pool?.idleTimeoutMillis ?? 30_000,
    connectionTimeoutMillis: options.pool?.connectionTimeoutMillis ?? 5000,
    options: '-c statement_timeout=15000 -c lock_timeout=5000',
  })

  pool.on('error', (err) => {
    logger.error(`Unexpected PostgreSQL idle client error: ${err.message}`, err.stack)
  })

  return drizzle({ client: pool, schema })
}

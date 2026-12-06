import { Global, Inject, Module, Optional } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import { DB_TOKEN } from './db.port.js'
import { createDrizzleInstance } from './db.provider.js'

import type { DrizzleAsyncOptions } from './db.port.js'
import type { Env } from '@/app/config/env.schema'
import type { DynamicModule, OnApplicationShutdown } from '@nestjs/common'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'

/**
 * Drizzle database module
 *
 * Uses the Dynamic Module pattern, similar to @nestjs/typeorm
 * - forRoot(): configure with the default ConfigService
 * - forRootAsync(): configure with a custom factory function
 */
@Global() // @global-approved: 数据库连接，所有 context 的 repository 都依赖
@Module({})
export class DrizzleModule implements OnApplicationShutdown {
  constructor(
    @Optional()
    @Inject(DB_TOKEN)
    private readonly db?: NodePgDatabase<Record<string, unknown>> & {
      $client?: { end?: () => Promise<void> }
    },
  ) {}

  async onApplicationShutdown() {
    if (this.db?.$client?.end) {
      await this.db.$client.end()
    }
  }
  /**
   * Create the global database connection using the default ConfigService.
   * Should be called once in AppModule.
   */
  static forRoot(): DynamicModule {
    return {
      module: DrizzleModule,
      providers: [
        {
          provide: DB_TOKEN,
          inject: [ConfigService],
          useFactory: (configService: ConfigService<Env, true>) => {
            return createDrizzleInstance({
              connectionString: configService.get('DATABASE_URL', {
                infer: true,
              }),
              pool: {
                max: configService.get('DB_POOL_MAX', { infer: true }),
                min: configService.get('DB_POOL_MIN', { infer: true }),
                idleTimeoutMillis: configService.get('DB_POOL_IDLE_TIMEOUT', {
                  infer: true,
                }),
                connectionTimeoutMillis: configService.get('DB_POOL_CONNECTION_TIMEOUT', {
                  infer: true,
                }),
              },
            })
          },
        },
      ],
      exports: [DB_TOKEN],
    }
  }

  /**
   * Create the global database connection using a custom factory function.
   * Use this when more flexible configuration is needed.
   *
   * @example
   * DrizzleModule.forRootAsync({
   *   imports: [ConfigModule],
   *   inject: [ConfigService],
   *   useFactory: (config: ConfigService) => ({
   *     connectionString: config.get('DATABASE_URL'),
   *     pool: { max: 20 },
   *   }),
   * })
   */
  static forRootAsync(options: DrizzleAsyncOptions): DynamicModule {
    return {
      module: DrizzleModule,
      imports: options.imports ?? [],
      providers: [
        {
          provide: DB_TOKEN,
          inject: options.inject ?? [],
          useFactory: async (...args: unknown[]) => {
            const moduleOptions = await options.useFactory(...args)
            return createDrizzleInstance(moduleOptions)
          },
        },
      ],
      exports: [DB_TOKEN],
    }
  }
}

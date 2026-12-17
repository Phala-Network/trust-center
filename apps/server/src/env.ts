import {createEnv} from '@t3-oss/env-core'
import {z} from 'zod'

export const env = createEnv({
  server: {
    // Server configuration
    PORT: z.coerce.number().positive().default(3000),
    HOST: z.string().default('localhost'),
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('production'),

    // S3 configuration
    S3_ENDPOINT: z.string(),
    S3_ACCESS_KEY_ID: z.string(),
    S3_SECRET_ACCESS_KEY: z.string(),
    S3_BUCKET: z.string(),

    DSTACK_VERIFIER_URL: z.url().default('http://dstack-verifier:8080'),

    // Verification flags (optional)
    VERIFICATION_FLAGS: z.string().optional(),

    // Intel Trust Authority
    INTEL_TRUST_AUTHORITY_API_KEY: z.string().optional(),

    // Database configuration
    DATABASE_URL: z
      .string()
      .default('postgresql://localhost:5432/dstack_verifier'),

    // Queue configuration
    REDIS_URL: z.string().default('redis://localhost:6379'),
    QUEUE_NAME: z.string().default('verification-queue'),
    QUEUE_CONCURRENCY: z.string().default('5'),
    QUEUE_MAX_ATTEMPTS: z.string().default('1'), // No automatic retries - we handle retries at app level with 30min cooldown
    QUEUE_BACKOFF_DELAY: z.string().default('2000'),

    // Sync service configuration (Phala Cloud API)
    PHALA_CLOUD_API_KEY: z.string().optional(),
    TRUST_CENTER_API_TOKEN: z.string().optional(),
    PHALA_CLOUD_API_URL: z.string().url().default('https://cloud-api.phala.com'),

    // Cron API authentication (required)
    CRON_API_KEY: z.string().min(1, 'CRON_API_KEY must not be empty'),

    // Cron patterns (configurable)
    CLEANUP_CRON_PATTERN: z.string().default('0 0 * * *'), // Default: daily at midnight
    PROFILE_CRON_PATTERN: z.string().default('*/10 * * * *'), // Default: every 10 minutes
    APP_CRON_PATTERN: z.string().default('*/1 * * * *'), // Default: every 1 minute
    TASKS_CRON_PATTERN: z.string().default('*/5 * * * *'), // Default: every 5 minutes

    BASE_RPC_URL: z.string().optional(),
    ETHEREUM_RPC_URL: z.string().optional(),
  },
  runtimeEnv: process.env,
})

export function getTrustCenterApiToken(): string | undefined {
  return env.TRUST_CENTER_API_TOKEN || env.PHALA_CLOUD_API_KEY
}

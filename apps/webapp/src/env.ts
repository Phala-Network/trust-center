import {createEnv} from '@t3-oss/env-nextjs'
import {z} from 'zod'

export const env = createEnv({
  server: {
    DATABASE_POSTGRES_URL: z.string(),
    S3_ENDPOINT: z.string().optional(),
    S3_ACCESS_KEY_ID: z.string().optional(),
    S3_SECRET_ACCESS_KEY: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    PHALA_CLOUD_API_URL: z
      .string()
      .url()
      .default('https://cloud-api.phala.com'),
    TRUST_CENTER_API_TOKEN: z.string().optional(),
    TRUST_CENTER_ACCESS_TOKEN: z.string().optional(),
  },
  client: {
    NEXT_PUBLIC_S3_BUCKET_URL: z.url().optional(),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_S3_BUCKET_URL: process.env.NEXT_PUBLIC_S3_BUCKET_URL,
  },
})

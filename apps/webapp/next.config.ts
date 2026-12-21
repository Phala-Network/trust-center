import type {NextConfig} from 'next'

const allowedDevOrigins = process.env.ALLOWED_DEV_ORIGINS
  ?.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const nextConfig: NextConfig = {
  ...(allowedDevOrigins?.length ? {allowedDevOrigins} : {}),
  async headers() {
    return [
      {
        // Allow /widget routes to be embedded in any iframe
        source: '/widget/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: 'frame-ancestors https: http://localhost:* http://127.0.0.1:*',
          },
        ],
      },
      {
        // Allow all other routes to be embedded only by *.phala.com, *.phala.network, *.clawdi.ai, and *.redpill.ai
        source: '/((?!widget).*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "frame-ancestors 'self' https://*.phala.com https://*.phala.network https://*.clawdi.ai https://*.redpill.ai http://localhost:* https://localhost:* http://*.localhost:* https://*.localhost:*",
          },
        ],
      },
    ]
  },
}

export default nextConfig

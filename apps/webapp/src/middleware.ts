import {type NextRequest, NextResponse} from 'next/server'

import {
  ACCESS_TOKEN_COOKIE,
  constantTimeEqual,
  extractAccessToken,
  isHttpsRequest,
} from '@/lib/access-auth'

const MAINTENANCE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Phala Trust Center - Under construction</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
    font-family: system-ui, -apple-system, sans-serif; background: #fff; color: #111; }
  @media (prefers-color-scheme: dark) { body { background: #0a0a0a; color: #eee; } }
  main { text-align: center; padding: 24px 16px; max-width: 480px; }
  h1 { font-size: 24px; font-weight: 600; margin: 0 0 12px; }
  p { margin: 4px 0; opacity: .7; line-height: 1.5; }
</style>
</head>
<body>
<main>
  <h1>Under construction</h1>
  <p>Phala Trust Center is temporarily unavailable for maintenance.</p>
</main>
</body>
</html>`

const EMBED_ALLOWED_DOMAINS = [
  '.phala.com',
  '.phala.network',
  '.clawdi.ai',
  '.redpill.ai',
]

const EMBED_CSP =
  "frame-ancestors 'self' https://*.phala.com https://*.phala.network https://*.clawdi.ai https://*.redpill.ai http://localhost:* https://localhost:* http://*.localhost:* https://*.localhost:*"

function isAllowedEmbedHost(url: string): boolean {
  try {
    const hostname = new URL(url).hostname
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true
    return EMBED_ALLOWED_DOMAINS.some(
      (domain) => hostname === domain.slice(1) || hostname.endsWith(domain),
    )
  } catch {
    return false
  }
}

function handleEmbedGuard(request: NextRequest): NextResponse {
  const referer = request.headers.get('referer') || ''
  const origin = request.headers.get('origin') || ''
  const host = request.headers.get('host') || ''

  const isDevelopment =
    host.includes('localhost') || host.includes('127.0.0.1')
  const isAllowedReferer = isAllowedEmbedHost(referer)
  const isAllowedOrigin = isAllowedEmbedHost(origin)
  const isDirectAccess = !referer && !origin

  if (isDirectAccess && !isDevelopment) {
    return new NextResponse(
      'Forbidden: Embed only accessible via iframe from *.phala.com, *.phala.network, *.clawdi.ai, or *.redpill.ai',
      {
        status: 403,
        headers: {'Content-Type': 'text/plain'},
      },
    )
  }

  if (
    !isDirectAccess &&
    !isAllowedReferer &&
    !isAllowedOrigin &&
    !isDevelopment
  ) {
    return new NextResponse(
      'Forbidden: Embed only accessible via iframe from *.phala.com, *.phala.network, *.clawdi.ai, or *.redpill.ai',
      {
        status: 403,
        headers: {'Content-Type': 'text/plain'},
      },
    )
  }

  const response = NextResponse.next()
  response.headers.set('Content-Security-Policy', EMBED_CSP)
  return response
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const expectedToken = process.env.TRUST_CENTER_ACCESS_TOKEN?.trim()
  const extracted = expectedToken ? extractAccessToken(request) : null
  const isAuthorized = Boolean(
    expectedToken &&
      extracted &&
      constantTimeEqual(extracted.token, expectedToken),
  )

  if (!isAuthorized) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        {error: 'Unauthorized'},
        {
          status: 401,
          headers: {'Cache-Control': 'no-store'},
        },
      )
    }

    return new NextResponse(MAINTENANCE_HTML, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Retry-After': '3600',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  }

  if (extracted?.source === 'query') {
    const redirectUrl = request.nextUrl.clone()
    redirectUrl.searchParams.delete('token')
    const response = NextResponse.redirect(redirectUrl, 302)
    response.headers.set('Cache-Control', 'no-store')
    response.cookies.set(ACCESS_TOKEN_COOKIE, expectedToken!, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: isHttpsRequest(request),
    })
    return response
  }

  if (pathname.includes('/embed')) {
    return handleEmbedGuard(request)
  }

  return NextResponse.next()
}

export const config = {
  matcher: '/:path*',
}

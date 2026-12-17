import type {NextRequest} from 'next/server'
import {NextResponse} from 'next/server'

import {proxyTrustCenterLookup} from '@/lib/lookup-proxy'

export async function GET(request: NextRequest) {
  const domain = request.nextUrl.searchParams.get('domain')?.trim()
  if (!domain) {
    return NextResponse.json({error: 'domain is required'}, {status: 400})
  }
  const params = new URLSearchParams({domain})
  return proxyTrustCenterLookup(
    '/api/v1/trust-center/lookups/certificates',
    params,
  )
}

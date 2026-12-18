import {type NextRequest, NextResponse} from 'next/server'

import {proxyTrustCenterLookup} from '@/lib/lookup-proxy'

interface RouteParams {
  params: Promise<{
    'crtsh-id': string
  }>
}

export async function GET(_request: NextRequest, {params}: RouteParams) {
  const {'crtsh-id': crtshId} = await params
  if (!/^\d+$/.test(crtshId)) {
    return NextResponse.json({error: 'Invalid crtsh-id'}, {status: 400})
  }
  return proxyTrustCenterLookup(
    `/api/v1/trust-center/lookups/certificates/${encodeURIComponent(crtshId)}`,
  )
}

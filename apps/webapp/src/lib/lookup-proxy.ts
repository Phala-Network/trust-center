import 'server-only'

import {NextResponse} from 'next/server'

import {env} from '@/env'

export async function proxyTrustCenterLookup(
  path: string,
  searchParams?: URLSearchParams,
): Promise<NextResponse> {
  const baseUrl = env.PHALA_CLOUD_API_URL.replace(/\/$/, '')
  const query = searchParams?.toString()
  const url = `${baseUrl}${path}${query ? `?${query}` : ''}`

  const headers: Record<string, string> = {
    Accept: 'application/json',
  }
  if (env.TRUST_CENTER_API_TOKEN) {
    headers.Authorization = `Bearer ${env.TRUST_CENTER_API_TOKEN}`
  }

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })

    const contentType = response.headers.get('content-type') || ''
    if (!response.ok) {
      return NextResponse.json(
        {error: `Upstream lookup failed (${response.status})`},
        {
          status: response.status >= 400 && response.status < 600 ? response.status : 502,
          headers: {'Cache-Control': 'no-store'},
        },
      )
    }

    if (contentType.includes('application/json')) {
      const json = await response.json()
      return NextResponse.json(json, {
        headers: {'Cache-Control': 'no-store'},
      })
    }

    const text = await response.text()
    return new NextResponse(text, {
      status: 200,
      headers: {
        'Content-Type': contentType || 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'Upstream lookup failed',
      },
      {status: 502, headers: {'Cache-Control': 'no-store'}},
    )
  }
}

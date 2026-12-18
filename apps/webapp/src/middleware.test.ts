import {afterEach, describe, expect, test} from 'bun:test'
import {NextRequest} from 'next/server'

import {ACCESS_TOKEN_COOKIE} from './lib/access-auth'
import {middleware} from './middleware'

const originalToken = process.env.TRUST_CENTER_ACCESS_TOKEN

afterEach(() => {
  if (originalToken === undefined) {
    delete process.env.TRUST_CENTER_ACCESS_TOKEN
  } else {
    process.env.TRUST_CENTER_ACCESS_TOKEN = originalToken
  }
})

describe('webapp relaunch & TRUST_CENTER_ACCESS_TOKEN middleware', () => {
  test('serves open public pages and APIs when TRUST_CENTER_ACCESS_TOKEN is unset', () => {
    delete process.env.TRUST_CENTER_ACCESS_TOKEN

    const resPage = middleware(new NextRequest('https://trust.phala.com/'))
    expect(resPage.status).toBe(200)

    const resApi = middleware(
      new NextRequest('https://trust.phala.com/api/apps'),
    )
    expect(resApi.status).toBe(200)
  })

  test('enforces embed origin/CSP guard in open-public mode when TRUST_CENTER_ACCESS_TOKEN is unset', () => {
    delete process.env.TRUST_CENTER_ACCESS_TOKEN

    const resDenied = middleware(
      new NextRequest('https://trust.phala.com/app/abc/embed', {
        headers: {host: 'trust.phala.com'},
      }),
    )
    expect(resDenied.status).toBe(403)

    const resAllowed = middleware(
      new NextRequest('https://trust.phala.com/app/abc/embed', {
        headers: {
          host: 'trust.phala.com',
          referer: 'https://cloud.phala.com/apps/abc',
        },
      }),
    )
    expect(resAllowed.status).toBe(200)
    expect(resAllowed.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'self' https://*.phala.com",
    )
  })

  test('returns 401 on unauthorized pages and /api/* when TRUST_CENTER_ACCESS_TOKEN is set', async () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    const resPage = middleware(new NextRequest('https://trust.phala.com/'))
    expect(resPage.status).toBe(401)
    expect(resPage.headers.get('cache-control')).toBe('no-store')
    expect(resPage.headers.get('x-robots-tag')).toBe('noindex, nofollow')

    const resApi = middleware(
      new NextRequest('https://trust.phala.com/api/apps'),
    )
    expect(resApi.status).toBe(401)
    expect(resApi.headers.get('cache-control')).toBe('no-store')
    expect(await resApi.json()).toEqual({error: 'Unauthorized'})
  })

  test('allows token-gated requests via Bearer, X-Trust-Center-Token, cookie, and ?token= 302 redirect', () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    expect(
      middleware(
        new NextRequest('https://trust.phala.com/api/apps', {
          headers: {authorization: 'Bearer secret-token-123'},
        }),
      ).status,
    ).toBe(200)

    expect(
      middleware(
        new NextRequest('https://trust.phala.com/app/abc', {
          headers: {'x-trust-center-token': 'secret-token-123'},
        }),
      ).status,
    ).toBe(200)

    expect(
      middleware(
        new NextRequest('https://trust.phala.com/app/abc', {
          headers: {cookie: `${ACCESS_TOKEN_COOKIE}=secret-token-123`},
        }),
      ).status,
    ).toBe(200)

    const resRedirect = middleware(
      new NextRequest(
        'https://trust.phala.com/app/abc?foo=bar&token=secret-token-123',
      ),
    )
    expect(resRedirect.status).toBe(302)
    expect(resRedirect.headers.get('location')).toBe(
      'https://trust.phala.com/app/abc?foo=bar',
    )
    expect(resRedirect.headers.get('cache-control')).toBe('no-store')
    const setCookie = resRedirect.headers.get('set-cookie') || ''
    expect(setCookie).toContain(`${ACCESS_TOKEN_COOKIE}=secret-token-123`)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie.toLowerCase()).toContain('samesite=lax')
    expect(setCookie).toContain('Path=/')
    expect(setCookie).toContain('Secure')
  })
})

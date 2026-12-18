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

describe('webapp maintenance & TRUST_CENTER_ACCESS_TOKEN middleware', () => {
  test('returns 503 maintenance HTML on page requests when token is unset or missing', async () => {
    delete process.env.TRUST_CENTER_ACCESS_TOKEN
    const resUnset = middleware(new NextRequest('https://trust.phala.com/'))
    expect(resUnset.status).toBe(503)
    expect(resUnset.headers.get('cache-control')).toBe('no-store')
    expect(resUnset.headers.get('x-robots-tag')).toBe('noindex, nofollow')
    expect(await resUnset.text()).toContain('Under construction')

    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'
    const resMissing = middleware(new NextRequest('https://trust.phala.com/'))
    expect(resMissing.status).toBe(503)
    expect(resMissing.headers.get('cache-control')).toBe('no-store')
    expect(resMissing.headers.get('x-robots-tag')).toBe('noindex, nofollow')
  })

  test('returns 401 JSON on /api/* when token is missing or wrong', async () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    const resMissing = middleware(
      new NextRequest('https://trust.phala.com/api/apps'),
    )
    expect(resMissing.status).toBe(401)
    expect(resMissing.headers.get('cache-control')).toBe('no-store')
    expect(await resMissing.json()).toEqual({error: 'Unauthorized'})

    const resWrong = middleware(
      new NextRequest('https://trust.phala.com/api/apps', {
        headers: {authorization: 'Bearer wrong-token'},
      }),
    )
    expect(resWrong.status).toBe(401)
    expect(await resWrong.json()).toEqual({error: 'Unauthorized'})
  })

  test('allows requests with valid Authorization Bearer, X-Trust-Center-Token, or cookie', () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    const resBearer = middleware(
      new NextRequest('https://trust.phala.com/api/apps', {
        headers: {authorization: 'Bearer secret-token-123'},
      }),
    )
    expect(resBearer.status).toBe(200)

    const resHeader = middleware(
      new NextRequest('https://trust.phala.com/app/abc', {
        headers: {'x-trust-center-token': 'secret-token-123'},
      }),
    )
    expect(resHeader.status).toBe(200)

    const resCookie = middleware(
      new NextRequest('https://trust.phala.com/app/abc', {
        headers: {cookie: `${ACCESS_TOKEN_COOKIE}=secret-token-123`},
      }),
    )
    expect(resCookie.status).toBe(200)
  })

  test('redirects 302 stripping ?token= and sets HttpOnly cookie on valid query token', () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    const res = middleware(
      new NextRequest(
        'https://trust.phala.com/app/abc?foo=bar&token=secret-token-123',
      ),
    )
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe(
      'https://trust.phala.com/app/abc?foo=bar',
    )
    expect(res.headers.get('cache-control')).toBe('no-store')
    const setCookie = res.headers.get('set-cookie') || ''
    expect(setCookie).toContain(`${ACCESS_TOKEN_COOKIE}=secret-token-123`)
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie.toLowerCase()).toContain('samesite=lax')
    expect(setCookie).toContain('Path=/')
    expect(setCookie).toContain('Secure')
  })

  test('enforces embed origin/CSP guard when authorized on /app/:id/embed', () => {
    process.env.TRUST_CENTER_ACCESS_TOKEN = 'secret-token-123'

    const resDenied = middleware(
      new NextRequest('https://trust.phala.com/app/abc/embed', {
        headers: {
          host: 'trust.phala.com',
          cookie: `${ACCESS_TOKEN_COOKIE}=secret-token-123`,
        },
      }),
    )
    expect(resDenied.status).toBe(403)

    const resAllowed = middleware(
      new NextRequest('https://trust.phala.com/app/abc/embed', {
        headers: {
          host: 'trust.phala.com',
          referer: 'https://cloud.phala.com/apps/abc',
          cookie: `${ACCESS_TOKEN_COOKIE}=secret-token-123`,
        },
      }),
    )
    expect(resAllowed.status).toBe(200)
    expect(resAllowed.headers.get('content-security-policy')).toContain(
      "frame-ancestors 'self' https://*.phala.com",
    )
  })
})

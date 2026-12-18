import type {NextRequest} from 'next/server'

export const ACCESS_TOKEN_COOKIE = 'tc_access_token'

export type TokenSource = 'header' | 'cookie' | 'query'

export interface ExtractedAccessToken {
  token: string
  source: TokenSource
}

const textEncoder = new TextEncoder()

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a)
  const bBytes = textEncoder.encode(b)
  if (aBytes.length !== bBytes.length) return false

  let diff = 0
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i]! ^ bBytes[i]!
  }
  return diff === 0
}

export function extractAccessToken(
  request: NextRequest,
): ExtractedAccessToken | null {
  const authHeader = request.headers.get('authorization')
  if (authHeader && authHeader.slice(0, 7).toLowerCase() === 'bearer ') {
    const token = authHeader.slice(7).trim()
    if (token) {
      return {token, source: 'header'}
    }
  }

  const headerToken = request.headers.get('x-trust-center-token')?.trim()
  if (headerToken) {
    return {token: headerToken, source: 'header'}
  }

  const cookieToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value?.trim()
  if (cookieToken) {
    return {token: cookieToken, source: 'cookie'}
  }

  if (request.method === 'GET') {
    const queryToken = request.nextUrl.searchParams.get('token')?.trim()
    if (queryToken) {
      return {token: queryToken, source: 'query'}
    }
  }

  return null
}

export function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  if (forwardedProto) {
    return forwardedProto === 'https'
  }
  return request.nextUrl.protocol === 'https:'
}

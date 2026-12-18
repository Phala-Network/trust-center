import 'server-only'

import {createHash, createHmac} from 'node:crypto'

import {env} from '@/env'

function sha256Hex(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex')
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

function encodeS3Path(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')
}

/**
 * Fetches a private report JSON object from S3/R2 using AWS SigV4.
 * Falls back to NEXT_PUBLIC_S3_BUCKET_URL only when server S3 env vars are unset.
 */
export async function fetchPrivateReportJson(
  s3Key: string,
): Promise<unknown | null> {
  const endpoint = env.S3_ENDPOINT
  const accessKeyId = env.S3_ACCESS_KEY_ID
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY
  const bucket = env.S3_BUCKET

  if (endpoint && accessKeyId && secretAccessKey && bucket) {
    const cleanEndpoint = endpoint.replace(/\/$/, '')
    const parsedEndpoint = new URL(cleanEndpoint)
    const normalizedKey = s3Key.replace(/^\/+/, '')
    const basePath = parsedEndpoint.pathname.replace(/\/$/, '')
    const canonicalUri = `${basePath}/${encodeURIComponent(bucket)}/${encodeS3Path(normalizedKey)}`
    const url = `${parsedEndpoint.origin}${canonicalUri}`

    const now = new Date()
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
    const dateStamp = amzDate.slice(0, 8)
    const region = 'auto'
    const service = 's3'
    const payloadHash = sha256Hex('')

    const canonicalHeaders =
      `host:${parsedEndpoint.host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`
    const signedHeaders = 'host;x-amz-content-sha256;x-amz-date'

    const canonicalRequest = [
      'GET',
      canonicalUri,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n')

    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join('\n')

    const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp)
    const kRegion = hmacSha256(kDate, region)
    const kService = hmacSha256(kRegion, service)
    const kSigning = hmacSha256(kService, 'aws4_request')
    const signature = createHmac('sha256', kSigning)
      .update(stringToSign, 'utf8')
      .digest('hex')

    const authorization =
      `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'x-amz-date': amzDate,
        'x-amz-content-sha256': payloadHash,
        Authorization: authorization,
      },
      cache: 'no-store',
    })

    if (!response.ok) {
      return null
    }
    return response.json()
  }

  if (env.NEXT_PUBLIC_S3_BUCKET_URL) {
    const cleanBase = env.NEXT_PUBLIC_S3_BUCKET_URL.replace(/\/$/, '')
    const normalizedKey = s3Key.replace(/^\/+/, '')
    const response = await fetch(`${cleanBase}/${normalizedKey}`, {
      method: 'GET',
      cache: 'no-store',
    })
    if (!response.ok) {
      return null
    }
    return response.json()
  }

  return null
}

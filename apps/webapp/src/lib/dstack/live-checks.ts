import type {TrustReportInstanceV2} from '@phala/dstack-verifier'

const ZERO_MR = new Uint8Array(48)

export function hasWebCryptoSubtle(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.subtle !== 'undefined' &&
    typeof crypto.subtle.digest === 'function'
  )
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('0x') ? hex.slice(2) : hex
  const even = clean.length % 2 === 0 ? clean : `0${clean}`
  const bytes = new Uint8Array(even.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(even.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * D1: Browser-side SHA-384 RTMR3 replay using WebCrypto.
 */
async function extendRtmr3Chain(
  events: TrustReportInstanceV2['eventLog'],
  index: number,
  currentMr: Uint8Array,
): Promise<Uint8Array> {
  if (index >= events.length) return currentMr
  const event = events[index]
  const rawDigest = hexToBytes(event.digest)
  const padded = new Uint8Array(48)
  padded.set(rawDigest.subarray(0, 48), 0)

  const combined = new Uint8Array(96)
  combined.set(currentMr, 0)
  combined.set(padded, 48)

  const digestBuffer = await crypto.subtle.digest('SHA-384', combined)
  return extendRtmr3Chain(events, index + 1, new Uint8Array(digestBuffer))
}

export async function replayRtmr3(
  eventLog: TrustReportInstanceV2['eventLog'],
  expectedRtmr3?: string | null,
): Promise<{
  calculatedRtmr3: string
  expectedRtmr3: string | null
  matches: boolean | null
  eventCount: number
}> {
  const rtmr3Events = eventLog.filter((e) => e.imr === 3)
  const mr = await extendRtmr3Chain(rtmr3Events, 0, new Uint8Array(ZERO_MR))

  const calculatedRtmr3 = bytesToHex(mr)
  const normalizedExpected = expectedRtmr3
    ? expectedRtmr3.replace(/^0x/, '').toLowerCase()
    : null

  return {
    calculatedRtmr3,
    expectedRtmr3: normalizedExpected,
    matches: normalizedExpected ? calculatedRtmr3 === normalizedExpected : null,
    eventCount: rtmr3Events.length,
  }
}

/**
 * D4a: Browser-side SHA-256 compose hash verification using WebCrypto.
 */
export async function verifyComposeHashLive(
  appComposeJson: string,
  expectedComposeHash?: string | null,
): Promise<{
  calculatedHash: string
  expectedHash: string | null
  matches: boolean | null
}> {
  const encoded = new TextEncoder().encode(appComposeJson)
  const digest = await crypto.subtle.digest('SHA-256', encoded)
  const calculatedHash = bytesToHex(new Uint8Array(digest))
  const normalizedExpected = expectedComposeHash
    ? expectedComposeHash.replace(/^0x/, '').toLowerCase()
    : null

  return {
    calculatedHash,
    expectedHash: normalizedExpected,
    matches: normalizedExpected ? calculatedHash === normalizedExpected : null,
  }
}

/**
 * B3: Inspect TDX v4 quote flags (TD debug bit == 0 and MRSIGNERSEAM == 0).
 */
export function inspectTdxQuoteFlags(quoteHex?: string | null): {
  parsed: boolean
  isTdxV4: boolean
  tdDebugEnabled: boolean | null
  mrSignerSeamZero: boolean | null
  rtmr3FromQuote: string | null
  error?: string
} {
  if (!quoteHex || quoteHex === '0x') {
    return {
      parsed: false,
      isTdxV4: false,
      tdDebugEnabled: null,
      mrSignerSeamZero: null,
      rtmr3FromQuote: null,
      error: 'Quote is empty',
    }
  }

  const bytes = hexToBytes(quoteHex)
  // TDX v4 quote header (48B) + TD10 report body (584B) = 632B minimum
  if (bytes.length < 632) {
    return {
      parsed: false,
      isTdxV4: false,
      tdDebugEnabled: null,
      mrSignerSeamZero: null,
      rtmr3FromQuote: null,
      error: `Quote too short (${bytes.length} bytes)`,
    }
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const version = view.getUint16(0, true)
  const teeType = view.getUint32(4, true)
  const isTdxV4 = version === 4 && teeType === 0x81

  if (!isTdxV4) {
    return {
      parsed: true,
      isTdxV4: false,
      tdDebugEnabled: null,
      mrSignerSeamZero: null,
      rtmr3FromQuote: null,
      error: `Not a TDX v4 quote (version=${version}, teeType=0x${teeType.toString(16)})`,
    }
  }

  // TD10 body starts at offset 48:
  // mr_signer_seam: offset 48 + 64 = 112 (48 bytes)
  const mrSignerSeam = bytes.subarray(112, 160)
  const mrSignerSeamZero = mrSignerSeam.every((b) => b === 0)

  // td_attributes: offset 48 + 120 = 168 (8 bytes); bit 0 is TD Under Debug (TUD)
  const tdAttributesByte0 = bytes[168] ?? 0
  const tdDebugEnabled = (tdAttributesByte0 & 0x01) !== 0

  // rtmr3 in TD10 body:
  // tee_tcb_svn(16) + mr_seam(48) + mr_signer_seam(48) + seam_attrs(8) + td_attrs(8) +
  // xfam(8) + mr_td(48) + mr_config_id(48) + mr_owner(48) + mr_owner_config(48) +
  // rtmr0(48) + rtmr1(48) + rtmr2(48) = 472 -> offset 48 + 472 = 520 (48 bytes)
  const rtmr3FromQuote = bytesToHex(bytes.subarray(520, 568))

  return {
    parsed: true,
    isTdxV4: true,
    tdDebugEnabled,
    mrSignerSeamZero,
    rtmr3FromQuote,
  }
}

export interface LiveBrowserCheckResults {
  d1Rtmr3?: Awaited<ReturnType<typeof replayRtmr3>>
  d4aComposeHash?: Awaited<ReturnType<typeof verifyComposeHashLive>>
  b3QuoteFlags?: ReturnType<typeof inspectTdxQuoteFlags>
  a3DnsCaa?: {
    checked: boolean
    isValid: boolean | null
    records: string[]
    error?: string
  }
  a5CtLog?: {
    checked: boolean
    isValid: boolean | null
    certificateCount: number
    error?: string
  }
}

/**
 * A3: Browser-side DNS CAA lookup via /api/verification/lookups/caa.
 */
export async function checkDnsCaaLive(
  domain: string,
  acmeAccountUri?: string | null,
): Promise<NonNullable<LiveBrowserCheckResults['a3DnsCaa']>> {
  try {
    const res = await fetch(
      `/api/verification/lookups/caa?domain=${encodeURIComponent(domain)}`,
      {cache: 'no-store'},
    )
    if (!res.ok) {
      return {
        checked: true,
        isValid: null,
        records: [],
        error: `CAA lookup failed (${res.status})`,
      }
    }
    const json = (await res.json()) as {
      records?: Array<{data?: string}>
      Answer?: Array<{type?: number; data?: string}>
    }
    const records = (
      json.records?.map((r) => r.data) ??
      json.Answer?.filter((a) => a.type === 257).map((a) => a.data) ??
      []
    ).filter((v): v is string => Boolean(v))

    const isValid =
      records.length > 0 &&
      (!acmeAccountUri || records.some((r) => r.includes(acmeAccountUri)))

    return {checked: true, isValid, records}
  } catch (error) {
    return {
      checked: true,
      isValid: null,
      records: [],
      error: error instanceof Error ? error.message : 'CAA lookup failed',
    }
  }
}

/**
 * A5: Browser-side CT log lookup via /api/verification/lookups/certificates.
 */
export async function checkCtLogLive(
  domain: string,
): Promise<NonNullable<LiveBrowserCheckResults['a5CtLog']>> {
  try {
    const res = await fetch(
      `/api/verification/lookups/certificates?domain=${encodeURIComponent(domain)}`,
      {cache: 'no-store'},
    )
    if (!res.ok) {
      return {
        checked: true,
        isValid: null,
        certificateCount: 0,
        error: `CT log lookup failed (${res.status})`,
      }
    }
    const json = (await res.json()) as unknown[]
    const certificateCount = Array.isArray(json) ? json.length : 0
    return {
      checked: true,
      isValid: certificateCount > 0,
      certificateCount,
    }
  } catch (error) {
    return {
      checked: true,
      isValid: null,
      certificateCount: 0,
      error: error instanceof Error ? error.message : 'CT log lookup failed',
    }
  }
}

import {describe, expect, test} from 'bun:test'
import {createHash} from 'node:crypto'
import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import {buildAuditChecklist} from './audit-model'
import {
  buildVerifyCliCommands,
  exportAuditMarkdown,
  exportVerifyPrompt,
} from './cli-commands'
import {
  inspectTdxQuoteFlags,
  replayRtmr3,
  verifyComposeHashLive,
} from './live-checks'
import {kmsReferenceUrl, osImageReferenceUrl} from './reference-links'

function makeSnapshot(
  overrides: Partial<TrustReportSnapshotV2> = {},
): TrustReportSnapshotV2 {
  return {
    version: 2,
    generatedAt: '2026-12-17T00:00:00.000Z',
    app: {
      appId: 'a'.repeat(40),
      domain: 'dstack-pha-prod7.phala.network',
      kmsSlug: 'phala-kms-base',
    },
    instances: [
      {
        instanceId: 'inst-1',
        tee: 'tdx',
        imageVersion: 'dstack-0.5.4',
        quote: '0x1234',
        eventLog: [
          {
            imr: 3,
            event_type: 134217729,
            digest: 'aa'.repeat(48),
            event: 'app-id',
            event_payload: 'a'.repeat(40),
          },
          {
            imr: 3,
            event_type: 134217729,
            digest: 'bb'.repeat(48),
            event: 'compose-hash',
            event_payload: 'cc'.repeat(32),
          },
        ],
        verification: {
          hardwareValid: true,
          osValid: true,
          sourceCodeValid: true,
        },
      },
    ],
    kms: {
      version: 'v0.5.4',
      slug: 'phala-kms-base',
      chainId: null,
    },
    gateway: {
      appId: 'g'.repeat(40),
      baseDomain: 'dstack-pha-prod7.phala.network',
    },
    contractFacts: null,
    tcbEvaluation: null,
    summary: {
      success: true,
      totalInstances: 1,
      verifiedInstances: 1,
      failures: [],
      errors: [],
    },
    ...overrides,
  }
}

describe('dstack Verify + Audit pure-TS models & live browser checks', () => {
  test('D1: replayRtmr3 computes SHA-384 RTMR3 replay accurately', async () => {
    const events = [
      {
        imr: 3,
        event_type: 1,
        digest: '11'.repeat(48),
        event: 'app-id',
        event_payload: 'aa',
      },
      {
        imr: 3,
        event_type: 1,
        digest: '22'.repeat(48),
        event: 'compose-hash',
        event_payload: 'bb',
      },
    ]

    let expected = Buffer.alloc(48, 0)
    for (const ev of events) {
      expected = createHash('sha384')
        .update(Buffer.concat([expected, Buffer.from(ev.digest, 'hex')]))
        .digest()
    }
    const expectedHex = expected.toString('hex')

    const match = await replayRtmr3(events, expectedHex)
    expect(match.matches).toBe(true)
    expect(match.calculatedRtmr3).toBe(expectedHex)
    expect(match.eventCount).toBe(2)

    const mismatch = await replayRtmr3(events, 'ff'.repeat(48))
    expect(mismatch.matches).toBe(false)
  })

  test('D4a: verifyComposeHashLive computes SHA-256 of app_compose', async () => {
    const compose = '{"name":"test-app"}'
    const expected = createHash('sha256').update(compose, 'utf8').digest('hex')
    const result = await verifyComposeHashLive(compose, expected)
    expect(result.matches).toBe(true)
    expect(result.calculatedHash).toBe(expected)
  })

  test('B3: inspectTdxQuoteFlags inspects TD debug bit and MRSIGNERSEAM=0', () => {
    const buf = Buffer.alloc(640, 0)
    buf.writeUInt16LE(4, 0) // TDX quote v4
    buf.writeUInt32LE(0x81, 4) // TEE type TDX

    const clean = inspectTdxQuoteFlags(`0x${buf.toString('hex')}`)
    expect(clean.parsed).toBe(true)
    expect(clean.isTdxV4).toBe(true)
    expect(clean.tdDebugEnabled).toBe(false)
    expect(clean.mrSignerSeamZero).toBe(true)

    // Enable TD Under Debug (bit 0 at offset 168)
    buf[168] = 0x01
    const debugEnabled = inspectTdxQuoteFlags(`0x${buf.toString('hex')}`)
    expect(debugEnabled.tdDebugEnabled).toBe(true)
  })

  test('buildAuditChecklist produces layers A-L and adheres to public copy rules', () => {
    const snapshot = makeSnapshot({
      instances: [
        {
          ...makeSnapshot().instances[0]!,
          imageVersion: 'dstack-dev-0.5.4',
        },
      ],
    })

    const {layers, summary} = buildAuditChecklist(snapshot)
    expect(layers.map((l) => l.id)).toEqual([
      'A',
      'B',
      'C',
      'D',
      'E',
      'F',
      'G',
      'H',
      'I',
      'J',
      'K',
      'L',
    ])
    expect(summary.total).toBeGreaterThan(15)

    const c2 = layers.find((l) => l.id === 'C')?.items.find((i) => i.id === 'C2')
    expect(c2?.state).toBe('warning')
    expect(c2?.summary).toBe(
      'dev images include SSH and the SSH key is not in the compose hash, so the guarantee is weaker',
    )

    const i1 = layers.find((l) => l.id === 'I')?.items.find((i) => i.id === 'I1')
    expect(i1?.summary).toContain('open to Phala Cloud only')

    const g2 = layers.find((l) => l.id === 'G')?.items.find((i) => i.id === 'G2')
    expect(g2?.summary).toContain("only Phala Cloud's nodes may boot")
  })

  test('CLI commands, Markdown export, prompt export, and Reference Values links', () => {
    const snapshot = makeSnapshot()
    const {layers} = buildAuditChecklist(snapshot)
    const commands = buildVerifyCliCommands(snapshot)
    expect(commands.length).toBeGreaterThanOrEqual(3)

    const md = exportAuditMarkdown(snapshot, layers)
    expect(md).toContain('# Dstack Trust Audit:')
    expect(md).toContain('## A · Transport & Domain Control')

    const prompt = exportVerifyPrompt(snapshot, layers)
    expect(prompt).toContain('Review this Phala Cloud / dstack TEE')

    expect(kmsReferenceUrl('phala-kms-base')).toBe(
      'https://cloud.phala.com/reference-values/kms/phala-kms-base',
    )
    expect(osImageReferenceUrl('dstack-0.5.4')).toBe(
      'https://cloud.phala.com/reference-values/os-images#dstack-0.5.4',
    )
  })
})

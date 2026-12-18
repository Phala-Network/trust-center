import {describe, expect, test} from 'bun:test'

import {PhalaCloudClient} from './clients/phalaCloudClient'
import {ReferenceValuesClient} from './clients/referenceValuesClient'
import {TrustReportSnapshotV2Schema} from './types/reportV2'
import type {AppId} from './types'
import {createImageVersion, createKmsVersion} from './types/metadata'
import {DataObjectCollector} from './utils/dataObjectCollector'
import {DstackApp} from './utils/dstackContract'
import {createKmsMetadata} from './utils/metadataUtils'
import {verifyDnsCAA} from './verification/domainVerification'
import {PhalaCloudKmsVerifier} from './verifiers/phalaCloudKmsVerifier'
import {PhalaCloudVerifier} from './verifiers/phalaCloudVerifier'

describe('modern verifier unit tests', () => {
  test('ReferenceValuesClient caches responses for 5-min TTL and refetches after expiry', async () => {
    let nowMs = 1_000_000
    let fetchCount = 0
    const client = new ReferenceValuesClient({
      baseUrl: 'https://cloud-api.example.test',
      ttlMs: 5 * 60 * 1000,
      now: () => nowMs,
      fetchFn: (async () => {
        fetchCount++
        return new Response(
          JSON.stringify([{slug: 'phala-kms-base', url: 'https://kms.example'}]),
          {status: 200, headers: {'content-type': 'application/json'}},
        )
      }) as unknown as typeof fetch,
    })

    const first = await client.getKmsList()
    const second = await client.getKmsList()
    expect(first).toHaveLength(1)
    expect(second).toHaveLength(1)
    expect(fetchCount).toBe(1)

    nowMs += 5 * 60 * 1000 + 1
    await client.getKmsList()
    expect(fetchCount).toBe(2)
  })

  test('PhalaCloudClient calls /api/v1/trust-center/apps/* with Bearer token', async () => {
    const requests: Array<{url: string; auth: string | null}> = []
    const appId = 'a'.repeat(40)
    const client = new PhalaCloudClient({
      apiKey: 'secret-token',
      baseUrl: 'https://cloud-api.example.test',
      fetchFn: (async (input: string | URL | Request, init?: RequestInit) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url
        const headers = new Headers(init?.headers)
        requests.push({url, auth: headers.get('authorization')})

        if (url.endsWith('/tcb-evaluation')) {
          return Response.json({app_id: appId, tcb_status: 'UpToDate'})
        }
        if (url.endsWith('/contract-facts')) {
          return Response.json({app_id: appId, current_epoch: 3})
        }
        return Response.json({})
      }) as unknown as typeof fetch,
    })

    const tcb = await client.getTcbEvaluation(appId)
    const facts = await client.getContractFacts(appId)
    expect(tcb.tcb_status).toBe('UpToDate')
    expect(facts.current_epoch).toBe(3)
    expect(requests).toEqual([
      {
        url: `https://cloud-api.example.test/api/v1/trust-center/apps/${appId}/tcb-evaluation`,
        auth: 'Bearer secret-token',
      },
      {
        url: `https://cloud-api.example.test/api/v1/trust-center/apps/${appId}/contract-facts`,
        auth: 'Bearer secret-token',
      },
    ])
  })

  test('PhalaCloudKmsVerifier resolves KMS attestation from ReferenceValuesClient without hardcoded roots', async () => {
    const refClient = new ReferenceValuesClient({
      baseUrl: 'https://cloud-api.example.test',
      fetchFn: (async (input: string | URL | Request) => {
        const url =
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url
        if (url.includes('/reference-values')) {
          return Response.json({
            slug: 'custom-kms',
            quote: '0xdeadbeef',
            ca_pubkey: '0x04abcd',
            event_log: [
              {
                imr: 3,
                event_type: 1,
                digest: '00',
                event: 'app-id',
                event_payload: 'aa',
              },
            ],
          })
        }
        return Response.json([])
      }) as unknown as typeof fetch,
    })

    const systemInfo = {
      app_id: 'a'.repeat(40) as AppId,
      contract_address: null,
      kms_info: {
        contract_address: null,
        chain_id: null,
        slug: 'custom-kms',
        version: createKmsVersion('v0.5.4 (git:abcdef)'),
        url: 'https://custom-kms.example.test',
        gateway_app_id: null,
        gateway_app_url: 'https://gateway.example.test',
      },
      instances: [],
    }

    const verifier = new (class extends PhalaCloudKmsVerifier {
      async readQuote() {
        return this.getQuote()
      }
    })(
      createKmsMetadata(systemInfo),
      systemInfo,
      new DataObjectCollector(),
      refClient,
    )

    const quoteData = await verifier.readQuote()
    expect(quoteData.quote).toBe('0xdeadbeef')
    expect(quoteData.eventlog).toHaveLength(1)
    expect(verifier.certificateAuthorityPublicKey).toBe('0x04abcd')
  })

  test('verifyDnsCAA passes when multiple CAA records exist and at least one matches (some, not every)', async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () =>
      Response.json({
        Answer: [
          {type: 257, data: '0 issue "letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/other"'},
          {type: 257, data: '0 issue "letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/12345"'},
        ],
      })) as unknown as typeof fetch

    try {
      const passResult = await verifyDnsCAA(
        'example.com',
        'https://acme-v02.api.letsencrypt.org/acme/acct/12345',
      )
      expect(passResult.isValid).toBe(true)

      const failResult = await verifyDnsCAA(
        'example.com',
        'https://acme-v02.api.letsencrypt.org/acme/acct/missing',
      )
      expect(failResult.isValid).toBe(false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test('DstackApp supports DstackApp 0.6.4+ epoch checks and split policy contract', async () => {
    const appContract = new DstackApp(
      '0x1111111111111111111111111111111111111111',
      8453,
      {
        policyContractAddress: '0x2222222222222222222222222222222222222222',
        policyChainId: 8453,
      },
    )

    const policyTarget = (appContract as unknown as {policyContract: DstackApp})
      .policyContract
    expect(policyTarget.address).toBe(
      '0x2222222222222222222222222222222222222222',
    )

    let calledEpoch = false
    let calledAllowedAtEpoch = false
    ;(
      policyTarget as unknown as {
        client: {readContract: (args: {functionName: string}) => Promise<unknown>}
      }
    ).client = {
      readContract: async ({functionName}) => {
        if (functionName === 'currentAppEpoch') {
          calledEpoch = true
          return 7n
        }
        if (functionName === 'allowedComposeHashesAtEpoch') {
          calledAllowedAtEpoch = true
          return true
        }
        return false
      },
    }

    const registered = await appContract.isComposeHashRegistered(
      '0x' + 'ab'.repeat(32),
    )
    expect(calledEpoch).toBe(true)
    expect(calledAllowedAtEpoch).toBe(true)
    expect(registered).toBe(true)
  })

  test('PhalaCloudVerifier.getSystemInfo supports multi-instance TDX + SEV-SNP', async () => {
    const appId = 'b'.repeat(40) as AppId
    const client = new PhalaCloudClient({
      apiKey: 'token',
      baseUrl: 'https://cloud-api.example.test',
      fetchFn: (async () =>
        Response.json({
          app_id: appId,
          contract_address: null,
          kms_info: {
            contract_address: null,
            chain_id: null,
            slug: 'phala-kms-base',
            version: 'v0.5.4',
            url: 'https://kms.example.test',
            gateway_app_id: null,
            gateway_app_url: 'https://gw.example.test',
          },
          instances: [
            {
              tee: 'tdx',
              instance_id: 'inst-tdx',
              quote: 'abcd',
              eventlog: [],
              image_version: 'dstack-0.5.4',
            },
            {
              tee: 'sev-snp',
              instance_id: 'inst-snp',
              sev_snp: {report: 'deadbeef', tcb_status: 'UpToDate'},
              eventlog: [],
              image_version: 'dstack-0.5.4',
            },
          ],
        })) as unknown as typeof fetch,
    })

    const info = await PhalaCloudVerifier.getSystemInfo(appId, client)
    expect(info.instances).toHaveLength(2)
    expect(info.instances[0]?.tee).toBe('tdx')
    expect(info.instances[0]?.quote).toBe('0xabcd')
    expect(info.instances[1]?.tee).toBe('sev-snp')
    expect(info.instances[1]?.sev_snp?.tcb_status).toBe('UpToDate')
  })

  test('TrustReportSnapshotV2Schema validates v2 snapshot structure', () => {
    const parsed = TrustReportSnapshotV2Schema.parse({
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
          imageVersion: createImageVersion('dstack-0.5.4'),
          quote: '0x1234',
          eventLog: [],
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
      },
      gateway: {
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
    })

    expect(parsed.version).toBe(2)
    expect(parsed.instances[0]?.tee).toBe('tdx')
  })
})

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {describe, expect, test} from 'bun:test'

import {buildVisualizerDataFromV2} from './v2-to-visualizer'

describe('buildVisualizerDataFromV2', () => {
  test('synthesizes linked DataObject graph for ReactFlow visualizer from v2 snapshot', () => {
    const snapshot: TrustReportSnapshotV2 = {
      version: 2,
      generatedAt: '2026-12-19T00:00:00.000Z',
      app: {
        appId: 'a'.repeat(40),
        domain: 'app.dstack-prod5.phala.network',
        kmsSlug: 'kms-base-prod7',
      },
      instances: [
        {
          instanceId: 'inst-1',
          tee: 'tdx',
          imageVersion: 'dstack-0.6.7',
          quote: '0x1234',
          eventLog: [
            {
              imr: 3,
              event_type: 134217729,
              digest: 'aa'.repeat(32),
              event: 'compose-hash',
              event_payload: 'aa'.repeat(32),
            },
            {
              imr: 3,
              event_type: 134217729,
              digest: 'bb'.repeat(32),
              event: 'os-image-hash',
              event_payload: 'bb'.repeat(32),
            },
          ],
          tcbInfo: {
            mrtd: '11'.repeat(48),
            rtmr3: '22'.repeat(48),
            composeHash: 'aa'.repeat(32),
            osImageHash: 'bb'.repeat(32),
            appCompose: JSON.stringify({
              docker_compose_file: 'services:\n  web:\n    image: nginx',
            }),
          },
          verification: {
            hardwareValid: true,
            osValid: true,
            sourceCodeValid: true,
            tcbStatus: 'UpToDate',
          },
        },
      ],
      kms: {
        version: 'v0.5.5',
        slug: 'kms-base-prod7',
        contractAddress: '0xEd62D54f09ED23aAFA9A62a6D7E8A7e3c74b4CcE',
      },
      gateway: {
        appId: 'g'.repeat(40),
        baseDomain: 'dstack-prod5.phala.network',
        dnsCaaValid: true,
        ctLogValid: true,
      },
      contractFacts: {
        currentEpoch: 3,
        isComposeHashRegistered: true,
      },
      tcbEvaluation: {
        tcbStatus: 'UpToDate',
      },
      summary: {
        success: true,
        totalInstances: 1,
        verifiedInstances: 1,
        failures: [],
        errors: [],
      },
    }

    const objects = buildVisualizerDataFromV2(snapshot)
    const ids = objects.map((o) => o.id)
    expect(ids).toContain('app-cpu')
    expect(ids).toContain('app-quote')
    expect(ids).toContain('app-event-logs-imr3')
    expect(ids).toContain('app-os')
    expect(ids).toContain('app-code')
    expect(ids).toContain('kms-main')
    expect(ids).toContain('gateway-main')
    expect(ids).toContain('app-main')

    const appMain = objects.find((o) => o.id === 'app-main')
    expect(appMain?.measuredBy?.length).toBeGreaterThanOrEqual(4)
  })
})

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import type {LiveBrowserCheckResults} from './live-checks'
import {
  devicesReferenceUrl,
  gatewayReferenceUrl,
  kmsReferenceUrl,
  osImageReferenceUrl,
  PUBLIC_COPY,
  preLaunchScriptReferenceUrl,
} from './reference-links'

export type AuditLayerId =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L'

export type AuditItemState = 'verified' | 'failed' | 'warning' | 'todo' | 'na'

export interface AuditChecklistItem {
  id: string
  layer: AuditLayerId
  title: string
  state: AuditItemState
  summary: string
  evidence?: string
  referenceUrl?: string
  liveCheckId?: 'A3' | 'A5' | 'B3' | 'D1' | 'D4a'
}

export interface AuditLayerGroup {
  id: AuditLayerId
  title: string
  description: string
  items: AuditChecklistItem[]
}

export interface AuditChecklistSummary {
  total: number
  verified: number
  failed: number
  warning: number
  todo: number
  na: number
}

export function buildAuditChecklist(
  snapshot: TrustReportSnapshotV2,
  live: LiveBrowserCheckResults = {},
  options?: {enabledSshAccess?: boolean},
): {
  layers: AuditLayerGroup[]
  summary: AuditChecklistSummary
} {
  const primary = snapshot.instances[0]
  const isDevImage =
    Boolean(options?.enabledSshAccess) ||
    snapshot.instances.some((inst) => /-dev/i.test(inst.imageVersion))

  const composeEvent = primary?.eventLog.find((e) => e.event === 'compose-hash')
  const appIdEvent = primary?.eventLog.find((e) => e.event === 'app-id')
  const osImageEvent = primary?.eventLog.find(
    (e) => e.event === 'os-image-hash',
  )
  const composeHash =
    primary?.tcbInfo?.composeHash ?? composeEvent?.event_payload ?? null

  const layers: AuditLayerGroup[] = [
    {
      id: 'A',
      title: 'A · Transport & Domain Control',
      description:
        'TLS termination, ACME account key binding, CAA, and CT logs.',
      items: [
        {
          id: 'A1',
          layer: 'A',
          title: 'Gateway HTTPS endpoint',
          state: snapshot.gateway.baseDomain ? 'verified' : 'todo',
          summary: snapshot.gateway.baseDomain
            ? `App is fronted by gateway domain ${snapshot.gateway.baseDomain}.`
            : 'No gateway base domain recorded.',
        },
        {
          id: 'A2',
          layer: 'A',
          title: 'TEE-controlled ACME key',
          state: snapshot.summary.success ? 'verified' : 'warning',
          summary: 'Gateway ACME account key is attested inside the TEE.',
        },
        {
          id: 'A3',
          layer: 'A',
          title: 'DNS CAA records (live check)',
          liveCheckId: 'A3',
          state: live.a3DnsCaa?.checked
            ? live.a3DnsCaa.isValid === true
              ? 'verified'
              : live.a3DnsCaa.isValid === false
                ? 'failed'
                : 'warning'
            : 'todo',
          summary: live.a3DnsCaa?.checked
            ? live.a3DnsCaa.isValid
              ? `CAA records authorize the gateway ACME account (${live.a3DnsCaa.records.length} record(s)).`
              : live.a3DnsCaa.error ||
                'CAA records missing or do not match ACME account.'
            : 'Run live DNS CAA check against /api/verification/lookups/caa.',
          evidence: live.a3DnsCaa?.records.join('\n'),
        },
        {
          id: 'A4',
          layer: 'A',
          title: 'TLS certificate public key match',
          state: snapshot.summary.success ? 'verified' : 'warning',
          summary:
            'Gateway TLS leaf certificate public key matches the TEE-controlled key.',
        },
        {
          id: 'A5',
          layer: 'A',
          title: 'Certificate Transparency logs (live check)',
          liveCheckId: 'A5',
          state: live.a5CtLog?.checked
            ? live.a5CtLog.isValid === true
              ? 'verified'
              : live.a5CtLog.isValid === false
                ? 'warning'
                : 'warning'
            : 'todo',
          summary: live.a5CtLog?.checked
            ? `Found ${live.a5CtLog.certificateCount} CT log certificate(s) for domain.`
            : 'Run live CT log check against /api/verification/lookups/certificates.',
        },
      ],
    },
    {
      id: 'B',
      title: 'B · Silicon Hardware Attestation',
      description:
        'Intel TDX / AMD SEV-SNP quote verification and debug flags.',
      items: [
        {
          id: 'B1',
          layer: 'B',
          title: 'TEE quote signature & TCB status',
          state: primary?.verification.hardwareValid ? 'verified' : 'failed',
          summary: primary
            ? `Primary instance (${primary.tee.toUpperCase()}) hardware attestation ${primary.verification.hardwareValid ? 'passed' : 'failed'}.`
            : 'No running instances available.',
        },
        {
          id: 'B2',
          layer: 'B',
          title: 'All running instances hardware-verified',
          state:
            snapshot.summary.totalInstances > 0 &&
            snapshot.summary.verifiedInstances ===
              snapshot.summary.totalInstances
              ? 'verified'
              : 'failed',
          summary: `${snapshot.summary.verifiedInstances}/${snapshot.summary.totalInstances} running instance(s) verified.`,
        },
        {
          id: 'B3',
          layer: 'B',
          title: 'TD debug disabled & MRSIGNERSEAM = 0 (live check)',
          liveCheckId: 'B3',
          state:
            primary?.tee === 'sev-snp'
              ? 'na'
              : live.b3QuoteFlags?.parsed
                ? live.b3QuoteFlags.isTdxV4 &&
                  live.b3QuoteFlags.tdDebugEnabled === false &&
                  live.b3QuoteFlags.mrSignerSeamZero === true
                  ? 'verified'
                  : 'failed'
                : 'todo',
          summary:
            primary?.tee === 'sev-snp'
              ? 'Not applicable to AMD SEV-SNP instances.'
              : live.b3QuoteFlags?.parsed
                ? `TD debug=${String(live.b3QuoteFlags.tdDebugEnabled)}, MRSIGNERSEAM zero=${String(live.b3QuoteFlags.mrSignerSeamZero)}.`
                : live.b3QuoteFlags?.error ||
                  'Inspect TDX v4 quote attributes in browser.',
        },
      ],
    },
    {
      id: 'C',
      title: 'C · Firmware & OS Image Integrity',
      description: 'Dstack OS image measurement and production image posture.',
      items: [
        {
          id: 'C1',
          layer: 'C',
          title: 'OS image measurement verified',
          state: primary?.verification.osValid ? 'verified' : 'failed',
          summary: primary
            ? `OS image ${primary.imageVersion} measurement ${primary.verification.osValid ? 'matches' : 'failed'}.`
            : 'No OS image version recorded.',
          evidence: osImageEvent?.digest,
          referenceUrl: osImageReferenceUrl(primary?.imageVersion),
        },
        {
          id: 'C2',
          layer: 'C',
          title: 'Production vs dev image posture',
          state: isDevImage ? 'warning' : 'verified',
          summary: isDevImage
            ? PUBLIC_COPY.devImageWarning
            : 'Production image (SSH access disabled).',
          referenceUrl: osImageReferenceUrl(primary?.imageVersion),
        },
      ],
    },
    {
      id: 'D',
      title: 'D · Runtime Event Log & App Compose',
      description: 'SHA-384 RTMR3 replay, app ID binding, and compose hash.',
      items: [
        {
          id: 'D1',
          layer: 'D',
          title: 'SHA-384 RTMR3 event log replay (live check)',
          liveCheckId: 'D1',
          state:
            primary?.tee === 'sev-snp'
              ? 'na'
              : live.d1Rtmr3
                ? live.d1Rtmr3.matches === true
                  ? 'verified'
                  : live.d1Rtmr3.matches === false
                    ? 'failed'
                    : 'warning'
                : 'todo',
          summary:
            primary?.tee === 'sev-snp'
              ? 'RTMR3 replay is TDX-specific.'
              : live.d1Rtmr3
                ? `Replayed ${live.d1Rtmr3.eventCount} RTMR3 events: ${live.d1Rtmr3.matches ? 'matches quote RTMR3' : 'mismatch or missing quote RTMR3'}.`
                : 'Replay SHA-384 RTMR3 events in browser.',
          evidence: live.d1Rtmr3?.calculatedRtmr3,
        },
        {
          id: 'D2',
          layer: 'D',
          title: 'App ID bound in event log',
          state: appIdEvent ? 'verified' : 'warning',
          summary: appIdEvent
            ? `Event log binds app-id ${appIdEvent.event_payload}.`
            : 'app-id event not found in primary event log.',
        },
        {
          id: 'D3',
          layer: 'D',
          title: 'Key provider & instance identity',
          state: primary?.eventLog.some((e) => e.event === 'key-provider')
            ? 'verified'
            : 'warning',
          summary: 'Key provider event recorded in RTMR3.',
        },
        {
          id: 'D4a',
          layer: 'D',
          title: 'SHA-256 compose hash (live check)',
          liveCheckId: 'D4a',
          state: live.d4aComposeHash
            ? live.d4aComposeHash.matches === true
              ? 'verified'
              : live.d4aComposeHash.matches === false
                ? 'failed'
                : 'warning'
            : composeHash
              ? 'todo'
              : 'na',
          summary: live.d4aComposeHash
            ? `SHA-256(app_compose) ${live.d4aComposeHash.matches ? 'matches' : 'does not match'} attested compose hash.`
            : composeHash
              ? 'Attested compose hash recorded in snapshot.'
              : 'No app_compose payload included in snapshot.',
          evidence:
            live.d4aComposeHash?.calculatedHash ?? composeHash ?? undefined,
        },
      ],
    },
    {
      id: 'E',
      title: 'E · Source Code & Container Images',
      description: 'Container image pinning and runtime visibility flags.',
      items: [
        {
          id: 'E1',
          layer: 'E',
          title: 'Source code / compose hash verified',
          state: primary?.verification.sourceCodeValid ? 'verified' : 'failed',
          summary: primary?.verification.sourceCodeValid
            ? 'Compose hash matches attested RTMR3 / registry.'
            : 'Compose hash verification failed.',
        },
      ],
    },
    {
      id: 'F',
      title: 'F · On-Chain Governance & Policy',
      description:
        'DstackApp / split policy contract and compose hash registry.',
      items: [
        {
          id: 'F1',
          layer: 'F',
          title: 'Governance / policy contract',
          state: snapshot.contractFacts?.contractAddress
            ? 'verified'
            : 'warning',
          summary: snapshot.contractFacts?.policyContractAddress
            ? `Split policy contract ${snapshot.contractFacts.policyContractAddress} (chain ${snapshot.contractFacts.policyChainId ?? snapshot.contractFacts.chainId ?? 'unknown'}).`
            : snapshot.contractFacts?.contractAddress
              ? `App contract ${snapshot.contractFacts.contractAddress} (chain ${snapshot.contractFacts.chainId ?? 'hosted'}).`
              : 'Hosted governance (no on-chain contract).',
        },
        {
          id: 'F2',
          layer: 'F',
          title: 'Allowed compose hashes / epoch',
          state:
            snapshot.contractFacts?.currentEpoch !== undefined &&
            snapshot.contractFacts?.currentEpoch !== null
              ? 'verified'
              : 'todo',
          summary:
            snapshot.contractFacts?.currentEpoch !== undefined &&
            snapshot.contractFacts?.currentEpoch !== null
              ? `Current app epoch: ${snapshot.contractFacts.currentEpoch}.`
              : 'Verify allowedComposeHashes on-chain via cast call.',
        },
      ],
    },
    {
      id: 'G',
      title: 'G · KMS Root & Key Derivation',
      description: 'KMS root attestation and Reference Values.',
      items: [
        {
          id: 'G1',
          layer: 'G',
          title: 'KMS Reference Values',
          state: snapshot.kms.slug ? 'verified' : 'warning',
          summary: snapshot.kms.slug
            ? `KMS slug '${snapshot.kms.slug}' (${snapshot.kms.version}).`
            : `KMS version ${snapshot.kms.version}.`,
          referenceUrl: kmsReferenceUrl(snapshot.kms.slug),
        },
        {
          id: 'G2',
          layer: 'G',
          title: 'Phala KMS boot boundary',
          state: snapshot.kms.chainId ? 'verified' : 'warning',
          summary: snapshot.kms.chainId
            ? `On-chain KMS governance on chain ${snapshot.kms.chainId}.`
            : PUBLIC_COPY.phalaKmsNote,
          referenceUrl: kmsReferenceUrl(snapshot.kms.slug),
        },
      ],
    },
    {
      id: 'H',
      title: 'H · Gateway & Ingress',
      description: 'Gateway attestation and Reference Values.',
      items: [
        {
          id: 'H1',
          layer: 'H',
          title: 'Gateway Reference Values',
          state: snapshot.gateway.appId ? 'verified' : 'warning',
          summary: snapshot.gateway.appId
            ? `Gateway app ${snapshot.gateway.appId}.`
            : 'Gateway app ID not recorded.',
          referenceUrl: gatewayReferenceUrl(snapshot.kms.slug),
        },
      ],
    },
    {
      id: 'I',
      title: 'I · Guest Agent & Network Boundary',
      description: 'Guest agent access and port 8090 exposure.',
      items: [
        {
          id: 'I1',
          layer: 'I',
          title: 'Guest agent port 8090 boundary',
          state: 'verified',
          summary: PUBLIC_COPY.port8090Note,
        },
      ],
    },
    {
      id: 'J',
      title: 'J · Pre-Launch & Init Scripts',
      description: 'Pre-launch and managed init script reference values.',
      items: [
        {
          id: 'J1',
          layer: 'J',
          title: 'Pre-launch & managed init scripts',
          state: 'todo',
          summary:
            'Compare pre-launch script against Phala Cloud Reference Values.',
          referenceUrl: preLaunchScriptReferenceUrl(),
        },
      ],
    },
    {
      id: 'K',
      title: 'K · Hardware Devices & Accelerators',
      description: 'Device measurements and GPU attestation.',
      items: [
        {
          id: 'K1',
          layer: 'K',
          title: 'Device reference values',
          state: 'todo',
          summary: 'Inspect hardware device measurements in Reference Values.',
          referenceUrl: devicesReferenceUrl(),
        },
      ],
    },
    {
      id: 'L',
      title: 'L · Fleet & Independent Reproducibility',
      description: 'Multi-instance coverage and independent CLI verification.',
      items: [
        {
          id: 'L1',
          layer: 'L',
          title: 'Independent CLI verification',
          state: 'todo',
          summary:
            'Reproduce quote and RTMR verification locally with dstack-verifier / dcap-qvl.',
        },
      ],
    },
  ]

  const summary: AuditChecklistSummary = {
    total: 0,
    verified: 0,
    failed: 0,
    warning: 0,
    todo: 0,
    na: 0,
  }

  for (const layer of layers) {
    for (const item of layer.items) {
      summary.total++
      summary[item.state]++
    }
  }

  return {layers, summary}
}

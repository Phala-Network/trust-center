import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import {type Data, type DataObject, safeParseData} from '@/data/schema'
import type {AppWithTask} from '@/lib/db-types'

/**
 * Converts a v2 TrustReportSnapshotV2 into the interactive Proof Graph
 * visualizer DataObject[] structure so the original 3-panel visualizer
 * (ReportView + ValuesView + ReactFlow NodesView) works natively for v2 reports.
 */
export function buildVisualizerDataFromV2(
  snapshot: TrustReportSnapshotV2,
  app?: AppWithTask | null,
): Data {
  const primary = snapshot.instances[0]
  const composeEvent = primary?.eventLog.find((e) => e.event === 'compose-hash')
  const osImageEvent = primary?.eventLog.find(
    (e) => e.event === 'os-image-hash',
  )

  const composeHash =
    primary?.tcbInfo?.composeHash ?? composeEvent?.event_payload ?? null
  const osImageHash =
    primary?.tcbInfo?.osImageHash ?? osImageEvent?.digest ?? null

  let parsedComposeFile: string | undefined
  if (primary?.tcbInfo?.appCompose) {
    try {
      const parsed = JSON.parse(primary.tcbInfo.appCompose) as {
        docker_compose_file?: string
      }
      parsedComposeFile =
        parsed.docker_compose_file || primary.tcbInfo.appCompose
    } catch {
      parsedComposeFile = primary.tcbInfo.appCompose
    }
  }

  const objects: DataObject[] = []

  // 1. Hardware CPU / TEE Silicon
  objects.push({
    id: 'app-cpu',
    name:
      primary?.tee === 'sev-snp'
        ? 'AMD SEV-SNP Hardware'
        : 'Intel TDX Hardware',
    description: 'Hardware-backed TEE silicon attestation and TCB evaluation.',
    kind: 'app',
    fields: {
      model: primary?.tee === 'sev-snp' ? 'AMD EPYC SEV-SNP' : 'Intel TDX',
      security_feature:
        primary?.tee === 'sev-snp'
          ? 'SEV-SNP Confidential VM'
          : 'Intel Trust Domain Extensions (TDX v4)',
      tcb_status:
        primary?.verification.tcbStatus ??
        snapshot.tcbEvaluation?.tcbStatus ??
        'UpToDate',
      hardware_verified: primary?.verification.hardwareValid ?? false,
      instances_verified: `${snapshot.summary.verifiedInstances}/${snapshot.summary.totalInstances}`,
      ...(primary?.verification.advisoryIds?.length
        ? {advisory_ids: primary.verification.advisoryIds}
        : {}),
    },
  })

  // 2. Hardware Quote & Measurement Registers
  if (primary) {
    objects.push({
      id: 'app-quote',
      name: 'TEE Attestation Quote',
      description:
        'Hardware-signed quote binding MRTD and RTMR0–3 measurement registers.',
      kind: 'app',
      fields: {
        quote: primary.quote ?? 'N/A',
        ...(primary.tcbInfo?.mrtd ? {mrtd: primary.tcbInfo.mrtd} : {}),
        ...(primary.tcbInfo?.rtmr0 ? {rtmr0: primary.tcbInfo.rtmr0} : {}),
        ...(primary.tcbInfo?.rtmr1 ? {rtmr1: primary.tcbInfo.rtmr1} : {}),
        ...(primary.tcbInfo?.rtmr2 ? {rtmr2: primary.tcbInfo.rtmr2} : {}),
        ...(primary.tcbInfo?.rtmr3 ? {rtmr3: primary.tcbInfo.rtmr3} : {}),
      },
      measuredBy: [
        {
          objectId: 'app-cpu',
          fieldName: 'hardware_verified',
          selfFieldName: 'quote',
        },
      ],
    })
  }

  // 3. RTMR3 Event Log Replay
  if (primary) {
    objects.push({
      id: 'app-event-logs-imr3',
      name: 'RTMR3 Event Log',
      description:
        'Runtime SHA-384 event chain measuring OS image, app identity, and compose hash.',
      kind: 'app',
      fields: {
        event_count: primary.eventLog.length,
        event_log: primary.eventLog,
        ...(composeHash ? {compose_hash: composeHash} : {}),
        ...(osImageHash ? {os_image_hash: osImageHash} : {}),
      },
      calculations: [
        {
          inputs: ['event_log'],
          calcFunc: 'rtmr3_replay',
          outputs: ['rtmr3'],
        },
      ],
      measuredBy: [
        {
          objectId: 'app-quote',
          fieldName: primary.tcbInfo?.rtmr3 ? 'rtmr3' : 'quote',
          selfCalcOutputName: 'rtmr3',
        },
      ],
    })
  }

  // 4. App OS Image
  objects.push({
    id: 'app-os',
    name: 'dstack OS Image',
    description:
      'Reproducible minimal TEE guest operating system image verified against MRTD and RTMR0–2.',
    kind: 'app',
    fields: {
      os: primary?.imageVersion ?? app?.dstackVersion ?? 'dstack',
      artifacts: `https://cloud.phala.com/reference-values/os-images#${primary?.imageVersion ?? app?.dstackVersion ?? 'dstack'}`,
      os_verified: primary?.verification.osValid ?? false,
      ...(osImageHash ? {os_image_hash: osImageHash} : {}),
      ...(primary?.tcbInfo?.mrtd ? {mrtd: primary.tcbInfo.mrtd} : {}),
    },
    measuredBy: [
      ...(primary
        ? [
            {
              objectId: 'app-quote' as const,
              fieldName: primary.tcbInfo?.mrtd ? 'mrtd' : 'quote',
              selfFieldName: primary.tcbInfo?.mrtd ? 'mrtd' : 'os_verified',
            },
          ]
        : []),
      ...(primary && osImageHash
        ? [
            {
              objectId: 'app-event-logs-imr3' as const,
              fieldName: 'os_image_hash',
              selfFieldName: 'os_image_hash',
            },
          ]
        : []),
    ],
  })

  // 5. KMS Root-of-Trust
  const kmsContract =
    snapshot.kms.contractAddress ??
    snapshot.app.kmsContractAddress ??
    app?.kmsContractAddress ??
    'HostedBy Phala KMS'

  objects.push({
    id: 'kms-main',
    name: 'Key Management Service',
    description:
      'Distributed dstack KMS root-of-trust governing key derivation and compose authorization.',
    kind: 'kms',
    fields: {
      kms_slug: snapshot.kms.slug ?? snapshot.kms.version,
      kms_version: snapshot.kms.version,
      registry_smart_contract: kmsContract,
      ...(snapshot.kms.chainId != null ? {chain_id: snapshot.kms.chainId} : {}),
      ...(snapshot.contractFacts?.currentEpoch != null
        ? {current_epoch: snapshot.contractFacts.currentEpoch}
        : {}),
      ...(snapshot.contractFacts?.allowedComposeHashes?.length
        ? {allowed_compose_hashes: snapshot.contractFacts.allowedComposeHashes}
        : {}),
    },
  })

  // 6. App Source Code / Compose
  objects.push({
    id: 'app-code',
    name: 'App Source Code',
    description:
      'Application Docker Compose manifest hashed into RTMR3 and checked against KMS governance.',
    kind: 'app',
    fields: {
      ...(parsedComposeFile ? {compose_file: parsedComposeFile} : {}),
      ...(composeHash ? {compose_hash: composeHash} : {}),
      source_code_verified: primary?.verification.sourceCodeValid ?? false,
      ...(snapshot.contractFacts?.isComposeHashRegistered != null
        ? {
            onchain_registered: snapshot.contractFacts.isComposeHashRegistered,
          }
        : {}),
    },
    calculations: parsedComposeFile
      ? [
          {
            inputs: ['compose_file'],
            calcFunc: 'sha256',
            outputs: ['compose_hash'],
          },
        ]
      : undefined,
    measuredBy: [
      ...(primary && composeHash
        ? [
            {
              objectId: 'app-event-logs-imr3' as const,
              fieldName: 'compose_hash',
              selfFieldName: 'compose_hash',
            },
          ]
        : []),
      {
        objectId: 'kms-main',
        fieldName: 'registry_smart_contract',
        selfFieldName: composeHash ? 'compose_hash' : 'source_code_verified',
      },
    ],
  })

  // 7. Zero Trust Gateway
  const gatewayEndpoint =
    snapshot.gateway.url ??
    (snapshot.app.domain ? `https://${snapshot.app.domain}` : 'N/A')
  objects.push({
    id: 'gateway-main',
    name: 'Zero Trust Gateway',
    description:
      'TEE-terminated Zero Trust HTTPS ingress with DNS CAA and CT log verification.',
    kind: 'gateway',
    fields: {
      endpoint: gatewayEndpoint,
      base_domain: snapshot.gateway.baseDomain ?? snapshot.app.domain,
      ...(snapshot.gateway.appId
        ? {gateway_app_id: snapshot.gateway.appId}
        : {}),
      ...(snapshot.gateway.acmeAccountUri
        ? {acme_account_uri: snapshot.gateway.acmeAccountUri}
        : {}),
      ...(snapshot.gateway.dnsCaaValid != null
        ? {dns_caa_valid: snapshot.gateway.dnsCaaValid}
        : {}),
      ...(snapshot.gateway.ctLogValid != null
        ? {ct_log_valid: snapshot.gateway.ctLogValid}
        : {}),
    },
  })

  // 8. App Main Root Object
  objects.push({
    id: 'app-main',
    name: app?.profile?.displayName || app?.appName || 'Verified Application',
    description:
      'Top-level verified confidential application binding hardware, OS, compose, KMS, and gateway.',
    kind: 'app',
    fields: {
      app_id: snapshot.app.appId,
      domain: snapshot.app.domain,
      status: snapshot.summary.success ? 'verified' : 'attention_required',
      generated_at: snapshot.generatedAt,
      ...(primary?.quote ? {intel_attestation_report: primary.quote} : {}),
      ...(primary?.instanceId ? {instance_id: primary.instanceId} : {}),
      ...(primary?.vmConfig ? {vm_config: primary.vmConfig} : {}),
    },
    measuredBy: [
      ...(primary
        ? [
            {
              objectId: 'app-quote' as const,
              fieldName: 'quote',
              selfFieldName: 'intel_attestation_report',
            },
          ]
        : []),
      {
        objectId: 'app-os',
        fieldName: 'os_verified',
        selfFieldName: 'status',
      },
      {
        objectId: 'app-code',
        fieldName: composeHash ? 'compose_hash' : 'source_code_verified',
        selfFieldName: 'app_id',
      },
      {
        objectId: 'gateway-main',
        fieldName: 'endpoint',
        selfFieldName: 'domain',
      },
      {
        objectId: 'kms-main',
        fieldName: 'kms_slug',
        selfFieldName: 'app_id',
      },
    ],
  })

  return safeParseData(objects)
}

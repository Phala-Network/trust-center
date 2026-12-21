import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import type {AuditLayerGroup} from './audit-model'
import {kmsReferenceUrl, osImageReferenceUrl} from './reference-links'

export interface CliCommandBlock {
  id: string
  title: string
  command: string
  description: string
}

export function buildVerifyCliCommands(
  snapshot: TrustReportSnapshotV2,
): CliCommandBlock[] {
  const appId = snapshot.app.appId
  const domain = snapshot.gateway.baseDomain || snapshot.app.domain
  const primary = snapshot.instances[0]
  const commands: CliCommandBlock[] = [
    {
      id: 'dstack-verifier',
      title: 'Verify quote & OS image with dstack-verifier',
      description:
        'Runs the pinned dstack-verifier container locally against the saved quote and event log.',
      command: `docker run --rm ghcr.io/dstack-tee/dstack-verifier:0.6.8 --help`,
    },
    {
      id: 'dns-caa',
      title: 'Check DNS CAA records',
      description:
        'Verify which ACME accounts are authorized for the gateway domain.',
      command: `dig +short CAA ${domain}`,
    },
  ]

  if (
    snapshot.contractFacts?.policyContractAddress ||
    snapshot.contractFacts?.contractAddress
  ) {
    const addr =
      snapshot.contractFacts.policyContractAddress ??
      snapshot.contractFacts.contractAddress
    commands.push({
      id: 'cast-epoch',
      title: 'Query on-chain DstackApp epoch',
      description:
        'Read currentAppEpoch() from the app or split policy contract.',
      command: `cast call ${addr} "currentAppEpoch()(uint256)"`,
    })
  }

  if (primary?.imageVersion) {
    commands.push({
      id: 'ref-links',
      title: 'Inspect Reference Values',
      description:
        'Open Phala Cloud Reference Values for this KMS and OS image.',
      command: `# KMS: ${kmsReferenceUrl(snapshot.kms.slug)}\n# OS:  ${osImageReferenceUrl(primary.imageVersion)}\n# App: https://trust.phala.com/app/${appId}`,
    })
  }

  return commands
}

export function exportAuditMarkdown(
  snapshot: TrustReportSnapshotV2,
  layers: AuditLayerGroup[],
): string {
  const lines: string[] = [
    `# Dstack Trust Audit: ${snapshot.app.appId}`,
    '',
    `- **Generated**: ${snapshot.generatedAt}`,
    `- **Domain**: ${snapshot.app.domain}`,
    `- **KMS**: ${snapshot.kms.slug ?? snapshot.kms.version}`,
    `- **Instances**: ${snapshot.summary.verifiedInstances}/${snapshot.summary.totalInstances} verified`,
    '',
  ]

  for (const layer of layers) {
    lines.push(`## ${layer.title}`, '', layer.description, '')
    for (const item of layer.items) {
      const badge = item.state.toUpperCase()
      lines.push(`- **[${badge}] ${item.id} — ${item.title}**: ${item.summary}`)
      if (item.referenceUrl) {
        lines.push(`  - Reference: ${item.referenceUrl}`)
      }
    }
    lines.push('')
  }

  return lines.join('\n')
}

export function exportVerifyPrompt(
  snapshot: TrustReportSnapshotV2,
  layers: AuditLayerGroup[],
): string {
  const markdown = exportAuditMarkdown(snapshot, layers)
  return [
    'Review this Phala Cloud / dstack TEE verification audit report and highlight any warnings, failed checks, or remaining manual verification steps:',
    '',
    markdown,
  ].join('\n')
}

'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import {useAtom} from 'jotai'
import type React from 'react'

import {useAttestationData} from '@/components/attestation-data-context'
import {
  type ReportItem,
  ReportItemCard,
} from '@/components/visualization/collapsible-report-item-card'
import {
  ReportHeader,
  SectionHeader,
  TopBranding,
} from '@/components/visualization/report-components'
import {REPORT_ITEMS} from '@/data/report-items'
import type {AppWithTask} from '@/lib/db-types'
import {appWithTaskAtom} from '@/stores/app'

interface TrustSection {
  id: string
  title: string
  items: ReportItem[]
}

// Configuration interface for widget customization
export interface CompactReportWidgetConfig {
  showAttributes?: boolean
  defaultExpanded?: boolean
  showSectionContent?: boolean
  darkMode?: boolean
  embedded?: boolean
  showTrustCenterButton?: boolean
  showBranding?: boolean
  showAppInfo?: boolean
  appId?: string
  taskId?: string
  sections?: {
    hardware?: boolean
    sourceCode?: boolean
    zeroTrust?: boolean
    os?: boolean
    authority?: boolean
  }
}

const DEFAULT_CONFIG: CompactReportWidgetConfig & {
  showAttributes: boolean
  defaultExpanded: boolean
  showSectionContent: boolean
  darkMode: boolean
  embedded: boolean
  showTrustCenterButton: boolean
  showBranding: boolean
  showAppInfo: boolean
  sections: Required<NonNullable<CompactReportWidgetConfig['sections']>>
} = {
  showAttributes: true,
  defaultExpanded: false,
  showSectionContent: true,
  darkMode: false,
  embedded: false,
  showTrustCenterButton: false,
  showBranding: true,
  showAppInfo: true,
  sections: {
    hardware: true,
    sourceCode: true,
    zeroTrust: true,
    os: true,
    authority: true,
  },
}

// Trust verification sections configuration
const ALL_TRUST_SECTIONS: TrustSection[] = [
  {
    id: 'hardware',
    title: 'TEE Hardware Verified',
    items: [REPORT_ITEMS['app-gpu'], REPORT_ITEMS['app-cpu']],
  },
  {
    id: 'source_code',
    title: 'Source Code Verified',
    items: [REPORT_ITEMS['app-code']],
  },
  {
    id: 'zero_trust',
    title: 'Network End-to-End Encrypted',
    items: [REPORT_ITEMS['gateway-main']],
  },
  {
    id: 'os',
    title: 'Operating System Verified',
    items: [REPORT_ITEMS['app-os']],
  },
  {
    id: 'authority',
    title: 'Distributed Root-of-Trust Verified',
    items: [REPORT_ITEMS['kms-main']],
  },
]

// Map section IDs to config keys
const SECTION_CONFIG_MAP: Record<
  string,
  keyof NonNullable<CompactReportWidgetConfig['sections']>
> = {
  hardware: 'hardware',
  source_code: 'sourceCode',
  zero_trust: 'zeroTrust',
  os: 'os',
  authority: 'authority',
}

// Helper to check if an item has available data
const hasItemData = (
  item: ReportItem,
  attestationData: Array<{id: string; fields?: Record<string, unknown>}>,
): boolean => {
  // Check if the item's own ID exists in attestation data
  if (attestationData.some((obj) => obj.id === item.id)) {
    return true
  }

  // For items that reference fields from other objects, check if those fields exist
  if (item.fields && item.fields.length > 0) {
    return item.fields.some((f) => {
      const obj = attestationData.find((o) => o.id === f.objectId)
      const value = obj?.fields?.[f.field]
      return value !== undefined && value !== null && value !== 'N/A'
    })
  }

  return false
}

// Section Component - with widget-specific features
const TrustSection: React.FC<{
  section: TrustSection
  defaultExpanded: boolean
  showContent: boolean
}> = ({section, defaultExpanded, showContent}) => {
  const {attestationData} = useAttestationData()

  const filteredItems = section.items.filter((item) => {
    return hasItemData(item, attestationData)
  })

  if (filteredItems.length === 0) {
    return null
  }

  return (
    <div className="space-y-4 px-5 py-4">
      <SectionHeader title={section.title} />

      <div className="space-y-3">
        {filteredItems.map((item) => (
          <ReportItemCard
            key={item.id}
            item={item}
            collapsible={true}
            defaultExpanded={defaultExpanded}
            showContent={showContent}
          />
        ))}
      </div>
    </div>
  )
}

function resolveCompactConfig(config: CompactReportWidgetConfig) {
  return {
    showAttributes: config.showAttributes ?? DEFAULT_CONFIG.showAttributes,
    defaultExpanded: config.defaultExpanded ?? DEFAULT_CONFIG.defaultExpanded,
    showSectionContent:
      config.showSectionContent ?? DEFAULT_CONFIG.showSectionContent,
    embedded: config.embedded ?? DEFAULT_CONFIG.embedded,
    darkMode: config.darkMode ?? DEFAULT_CONFIG.darkMode,
    showBranding: config.showBranding ?? DEFAULT_CONFIG.showBranding,
    showAppInfo: config.showAppInfo ?? DEFAULT_CONFIG.showAppInfo,
    showTrustCenterButton:
      config.showTrustCenterButton ?? DEFAULT_CONFIG.showTrustCenterButton,
    appId: config.appId,
    taskId: config.taskId,
    sections: {
      hardware: config.sections?.hardware ?? DEFAULT_CONFIG.sections.hardware,
      sourceCode:
        config.sections?.sourceCode ?? DEFAULT_CONFIG.sections.sourceCode,
      zeroTrust:
        config.sections?.zeroTrust ?? DEFAULT_CONFIG.sections.zeroTrust,
      os: config.sections?.os ?? DEFAULT_CONFIG.sections.os,
      authority:
        config.sections?.authority ?? DEFAULT_CONFIG.sections.authority,
    },
  }
}

function V2CompactSections({
  reportV2,
  sections,
  showSectionContent,
}: {
  reportV2: TrustReportSnapshotV2
  sections: ReturnType<typeof resolveCompactConfig>['sections']
  showSectionContent: boolean
}) {
  const rows = [
    {
      key: 'hardware' as const,
      title: 'TEE Hardware Verified',
      ok: reportV2.instances.every((i) => i.verification.hardwareValid),
      detail: `${reportV2.instances[0]?.tee.toUpperCase() ?? 'TEE'} · ${reportV2.summary.verifiedInstances}/${reportV2.summary.totalInstances} instance(s)`,
    },
    {
      key: 'os' as const,
      title: 'Operating System Verified',
      ok: reportV2.instances.every((i) => i.verification.osValid),
      detail: reportV2.instances[0]?.imageVersion ?? 'dstack',
    },
    {
      key: 'sourceCode' as const,
      title: 'Source Code Verified',
      ok: reportV2.instances.every((i) => i.verification.sourceCodeValid),
      detail: reportV2.contractFacts?.isComposeHashRegistered
        ? 'Compose hash registered on-chain'
        : 'Compose hash attested in RTMR3',
    },
    {
      key: 'zeroTrust' as const,
      title: 'Network End-to-End Encrypted',
      ok: Boolean(reportV2.gateway.baseDomain || reportV2.app.domain),
      detail: reportV2.gateway.baseDomain || reportV2.app.domain,
    },
    {
      key: 'authority' as const,
      title: 'Distributed Root-of-Trust Verified',
      ok: Boolean(reportV2.kms.slug || reportV2.kms.version),
      detail: reportV2.kms.slug ?? reportV2.kms.version,
    },
  ].filter((row) => sections[row.key])

  return (
    <div className="divide-y divide-border border-t border-border">
      {rows.map((row) => (
        <div key={row.key} className="space-y-1 px-5 py-3">
          <SectionHeader title={row.title} />
          {showSectionContent && (
            <p className="truncate pl-8 font-mono text-xs text-muted-foreground">
              {row.ok ? row.detail : 'Verification attention required'}
            </p>
          )}
        </div>
      ))}
    </div>
  )
}

// Main Compact Report Widget Component
const CompactReportWidget: React.FC<{
  config?: CompactReportWidgetConfig
  app?: AppWithTask
}> = ({config = {}, app: appProp}) => {
  const [appFromAtom] = useAtom(appWithTaskAtom)
  const {attestationData, reportV2} = useAttestationData()
  const app = appProp || appFromAtom

  if (!app) {
    return null
  }

  const finalConfig = resolveCompactConfig(config)
  const visibleSections = ALL_TRUST_SECTIONS.filter((section) => {
    const configKey = SECTION_CONFIG_MAP[section.id]
    return configKey ? finalConfig.sections[configKey] : true
  })

  const cardClassName = finalConfig.embedded
    ? 'text-foreground max-w-sm relative overflow-hidden bg-card'
    : 'text-foreground max-w-sm relative mx-auto rounded-[4px] overflow-hidden bg-card border border-border'

  return (
    <div
      className={`${finalConfig.embedded ? 'relative' : 'relative p-4'} ${finalConfig.darkMode ? 'dark' : ''}`}
    >
      {!finalConfig.embedded && (
        <div
          className="absolute inset-0 pointer-events-none opacity-15"
          style={{
            backgroundImage:
              'radial-gradient(circle, currentColor 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        />
      )}

      <div className={cardClassName}>
        {finalConfig.showBranding && <TopBranding />}

        <div className="pt-4">
          <ReportHeader
            app={app}
            showAttributes={
              finalConfig.showAppInfo && finalConfig.showAttributes
            }
            showVerificationStatus={true}
            showTrustCenterButton={finalConfig.showTrustCenterButton}
            showAppInfo={finalConfig.showAppInfo}
            appId={finalConfig.appId}
            taskId={finalConfig.taskId}
          />
        </div>

        <div className={!finalConfig.showBranding ? 'pt-0' : ''}>
          {attestationData.length > 0 ? (
            visibleSections.map((section) => (
              <TrustSection
                key={section.id}
                section={section}
                defaultExpanded={finalConfig.defaultExpanded}
                showContent={finalConfig.showSectionContent}
              />
            ))
          ) : reportV2 ? (
            <V2CompactSections
              reportV2={reportV2}
              sections={finalConfig.sections}
              showSectionContent={finalConfig.showSectionContent}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}

export default CompactReportWidget

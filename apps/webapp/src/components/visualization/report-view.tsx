import {useAtom} from 'jotai'
import {ArrowRight, ShieldCheck} from 'lucide-react'
import {type FC, Fragment, useMemo} from 'react'

import {useAttestationData} from '@/components/attestation-data-context'
import {
  type ReportItem,
  ReportItemCard,
} from '@/components/visualization/collapsible-report-item-card'
import {ReportHeader} from '@/components/visualization/report-components'
import {REPORT_ITEMS} from '@/data/report-items'
import {buildAuditChecklist} from '@/lib/dstack/audit-model'
import {appWithTaskAtom} from '@/stores/app'

interface TrustSection {
  id: string
  title: string
  items: ReportItem[]
}

const TRUST_SECTIONS: TrustSection[] = [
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

// Animated vertical cryptographic energy rail connecting trust cards
const Connector: FC<{index: number}> = ({index}) => (
  <div
    className="relative flex h-12 items-center justify-center overflow-hidden"
    aria-hidden="true"
  >
    <div className="relative h-full w-px bg-border">
      <span
        className="absolute top-0 left-1/2 h-3.5 w-[2px] -translate-x-1/2 bg-gradient-to-b from-transparent via-primary-600 to-transparent dark:via-primary"
        style={{
          animation: `rail-pulse-vertical 2.4s ease-in-out ${index * 0.25}s infinite`,
        }}
      />
    </div>
    <span className="absolute size-1.5 rotate-45 border border-primary-700/60 bg-background dark:border-primary/70" />
  </div>
)

const ReportView: FC = () => {
  const {setSelectedObjectId, attestationData, reportV2, setWorkspaceMode} =
    useAttestationData()
  const [app] = useAtom(appWithTaskAtom)

  const auditSummary = useMemo(() => {
    if (!reportV2) return null
    return buildAuditChecklist(reportV2).summary
  }, [reportV2])

  if (!app) {
    return null
  }

  const cards: Array<{item: ReportItem; sectionTitle?: string}> = []
  for (const section of TRUST_SECTIONS) {
    const visible = section.items.filter((it) =>
      attestationData.some((obj) => obj.id === it.id),
    )
    visible.forEach((item, i) => {
      cards.push({item, sectionTitle: i === 0 ? section.title : undefined})
    })
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: de-select all objects when clicking on the report view
    // biome-ignore lint/a11y/useKeyWithClickEvents: de-select all objects when clicking on the report view
    <div
      className="min-h-full bg-muted/40 pt-4 pb-8"
      onClick={() => {
        setSelectedObjectId(null)
      }}
    >
      <div className="mx-auto max-w-[460px] px-3">
        <ReportHeader app={app} />

        {/* v2 Audit Checklist Quick-Entry Strip */}
        {reportV2 && auditSummary && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setWorkspaceMode('audit')
            }}
            className="group mt-3 flex w-full items-center justify-between gap-3 rounded-[4px] border border-border bg-card px-4 py-3 text-left transition-colors hover:border-primary-700 dark:hover:border-primary"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="relative flex size-7 shrink-0 items-center justify-center rounded-[4px] bg-primary/20 text-primary-800 dark:text-primary">
                <ShieldCheck className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  Audit Checklist (A–L)
                </p>
                <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {auditSummary.verified} passed · {auditSummary.warning} review
                  · {auditSummary.todo} to do
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] uppercase text-primary-800 transition-transform group-hover:translate-x-0.5 dark:text-primary">
              Inspect
              <ArrowRight className="size-3.5" />
            </span>
          </button>
        )}

        {cards.map((c, index) => (
          <Fragment key={c.item.id}>
            <Connector index={index} />
            <ReportItemCard
              item={c.item}
              selectable={true}
              sectionTitle={c.sectionTitle}
            />
          </Fragment>
        ))}
      </div>
    </div>
  )
}

export default ReportView

'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Layers,
  Network,
  Play,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react'
import {useEffect, useMemo, useState} from 'react'

import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {
  type AuditItemState,
  buildAuditChecklist,
} from '@/lib/dstack/audit-model'
import {
  buildVerifyCliCommands,
  exportAuditMarkdown,
  exportVerifyPrompt,
} from '@/lib/dstack/cli-commands'
import {
  checkCtLogLive,
  checkDnsCaaLive,
  hasWebCryptoSubtle,
  inspectTdxQuoteFlags,
  type LiveBrowserCheckResults,
  replayRtmr3,
  verifyComposeHashLive,
} from '@/lib/dstack/live-checks'
import {
  kmsReferenceUrl,
  osImageReferenceUrl,
} from '@/lib/dstack/reference-links'
import {cn, copyToClipboard} from '@/lib/utils'

interface VerifyAuditViewProps {
  snapshot: TrustReportSnapshotV2
  enabledSshAccess?: boolean
  onOpenLegacyInspector?: () => void
  hasLegacyData?: boolean
}

function StateBadge({state}: {state: AuditItemState}) {
  switch (state) {
    case 'verified':
      return (
        <Badge
          variant="outline"
          className="gap-1 rounded-[4px] border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-700 dark:text-emerald-400"
        >
          <CheckCircle2 className="h-3 w-3" />
          Passed
        </Badge>
      )
    case 'failed':
      return (
        <Badge
          variant="outline"
          className="gap-1 rounded-[4px] border-red-500/40 bg-red-500/10 font-mono text-[11px] text-red-700 dark:text-red-400"
        >
          <XCircle className="h-3 w-3" />
          Failed
        </Badge>
      )
    case 'warning':
      return (
        <Badge
          variant="outline"
          className="gap-1 rounded-[4px] border-amber-500/40 bg-amber-500/10 font-mono text-[11px] text-amber-700 dark:text-amber-400"
        >
          <AlertTriangle className="h-3 w-3" />
          Review
        </Badge>
      )
    case 'na':
      return (
        <Badge
          variant="secondary"
          className="rounded-[4px] font-mono text-[11px] text-muted-foreground"
        >
          N/A
        </Badge>
      )
    default:
      return (
        <Badge
          variant="outline"
          className="rounded-[4px] font-mono text-[11px] text-muted-foreground"
        >
          To Do
        </Badge>
      )
  }
}

export function VerifyAuditView({
  snapshot,
  enabledSshAccess = false,
  onOpenLegacyInspector,
  hasLegacyData = false,
}: VerifyAuditViewProps) {
  const [activeTab, setActiveTab] = useState<'checklist' | 'verify' | 'cli'>(
    'checklist',
  )
  const [stateFilter, setStateFilter] = useState<'all' | AuditItemState>('all')
  const [liveResults, setLiveResults] = useState<LiveBrowserCheckResults>({})
  const [runningNetworkChecks, setRunningNetworkChecks] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const primary = snapshot.instances[0]

  useEffect(() => {
    let cancelled = false
    const runDeterministic = async () => {
      if (!primary) return
      const b3QuoteFlags =
        primary.tee === 'tdx' ? inspectTdxQuoteFlags(primary.quote) : undefined
      const canUseWebCrypto = hasWebCryptoSubtle()

      let d1Rtmr3: LiveBrowserCheckResults['d1Rtmr3']
      if (primary.tee === 'tdx' && canUseWebCrypto) {
        try {
          d1Rtmr3 = await replayRtmr3(
            primary.eventLog,
            primary.tcbInfo?.rtmr3 ?? b3QuoteFlags?.rtmr3FromQuote,
          )
        } catch {
          d1Rtmr3 = undefined
        }
      }

      const composeJson = primary.tcbInfo?.appCompose
      const composeHash =
        primary.tcbInfo?.composeHash ??
        primary.eventLog.find((e) => e.event === 'compose-hash')?.event_payload
      let d4aComposeHash: LiveBrowserCheckResults['d4aComposeHash']
      if (composeJson && canUseWebCrypto) {
        try {
          d4aComposeHash = await verifyComposeHashLive(composeJson, composeHash)
        } catch {
          d4aComposeHash = undefined
        }
      }

      if (!cancelled) {
        setLiveResults((prev) => ({
          ...prev,
          b3QuoteFlags,
          d1Rtmr3,
          d4aComposeHash,
        }))
      }
    }

    runDeterministic()
    return () => {
      cancelled = true
    }
  }, [primary])

  const handleRunNetworkChecks = async () => {
    const domain = snapshot.gateway.baseDomain || snapshot.app.domain
    if (!domain) return
    setRunningNetworkChecks(true)
    try {
      const [a3DnsCaa, a5CtLog] = await Promise.all([
        checkDnsCaaLive(domain, snapshot.gateway.acmeAccountUri),
        checkCtLogLive(domain),
      ])
      setLiveResults((prev) => ({
        ...prev,
        a3DnsCaa,
        a5CtLog,
      }))
    } finally {
      setRunningNetworkChecks(false)
    }
  }

  const {layers, summary} = useMemo(
    () => buildAuditChecklist(snapshot, liveResults, {enabledSshAccess}),
    [snapshot, liveResults, enabledSshAccess],
  )

  const filteredLayers = useMemo(() => {
    if (stateFilter === 'all') return layers
    return layers
      .map((layer) => ({
        ...layer,
        items: layer.items.filter((item) => item.state === stateFilter),
      }))
      .filter((layer) => layer.items.length > 0)
  }, [layers, stateFilter])

  const cliCommands = useMemo(
    () => buildVerifyCliCommands(snapshot),
    [snapshot],
  )

  const copyText = async (id: string, text: string) => {
    const ok = await copyToClipboard(text)
    if (ok) {
      setCopiedId(id)
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000)
    }
  }

  const handleDownloadMarkdown = () => {
    const md = exportAuditMarkdown(snapshot, layers)
    const blob = new Blob([md], {type: 'text/markdown;charset=utf-8'})
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `trust-audit-${snapshot.app.appId.slice(0, 12)}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  const totalChecks = Math.max(1, summary.total)
  const verifiedPct = (summary.verified / totalChecks) * 100
  const warningPct = (summary.warning / totalChecks) * 100
  const failedPct = (summary.failed / totalChecks) * 100

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden bg-background">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top Schematic Summary Card */}
        <div className="relative overflow-hidden rounded-[4px] border border-border bg-card p-4 sm:p-5">
          {/* Animated top verification progress rail */}
          <div className="absolute inset-x-0 top-0 flex h-[3px] w-full overflow-hidden bg-muted">
            <div
              className="h-full bg-primary transition-all duration-500"
              style={{width: `${verifiedPct}%`}}
            />
            <div
              className="h-full bg-amber-500 transition-all duration-500"
              style={{width: `${warningPct}%`}}
            />
            <div
              className="h-full bg-red-500 transition-all duration-500"
              style={{width: `${failedPct}%`}}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-1/4 animate-[boot-sweep_2.6s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/70 to-transparent"
            />
          </div>

          <div className="flex flex-col justify-between gap-4 pt-1 lg:flex-row lg:items-start">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="relative flex size-7 shrink-0 items-center justify-center rounded-[4px] border border-emerald-500/30 bg-emerald-500/10">
                  <span className="absolute inset-0 animate-[approval-ring-ripple_2.8s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-[4px] border border-primary/60" />
                  <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                </span>
                <h1 className="font-display text-2xl leading-tight text-foreground">
                  Verify &amp; Audit Checklist (A–L)
                </h1>
                <Badge
                  variant={snapshot.summary.success ? 'default' : 'destructive'}
                  className="rounded-[4px]"
                >
                  {snapshot.summary.success ? 'Verified' : 'Attention Required'}
                </Badge>
              </div>

              {/* Metadata row — teehouse rule: never silently truncate App ID */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => copyText('app-id', snapshot.app.appId)}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-[4px] border border-border bg-muted/60 px-2 py-0.5 text-left text-foreground transition-colors hover:border-primary-700 dark:hover:border-primary"
                  title="Click to copy full App ID"
                >
                  <span className="break-all">App {snapshot.app.appId}</span>
                  {copiedId === 'app-id' ? (
                    <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ClipboardCopy className="size-3 shrink-0 text-muted-foreground" />
                  )}
                </button>
                <span className="tabular-nums">
                  {snapshot.summary.verifiedInstances}/
                  {snapshot.summary.totalInstances} instance(s) verified
                </span>
                <span aria-hidden="true" className="text-border">
                  |
                </span>
                <span>{snapshot.kms.slug ?? snapshot.kms.version}</span>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {hasLegacyData && onOpenLegacyInspector && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onOpenLegacyInspector}
                  className="gap-1.5 rounded-[4px]"
                >
                  <Network className="h-3.5 w-3.5" />
                  Proof Visualizer
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={handleRunNetworkChecks}
                disabled={runningNetworkChecks}
                className="gap-1.5 rounded-[4px]"
              >
                <Play className="h-3.5 w-3.5" />
                {runningNetworkChecks ? 'Checking…' : 'Run CAA & CT Checks'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadMarkdown}
                className="gap-1.5 rounded-[4px]"
              >
                <Download className="h-3.5 w-3.5" />
                Export MD
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  copyText('prompt', exportVerifyPrompt(snapshot, layers))
                }
                className="gap-1.5 rounded-[4px]"
              >
                {copiedId === 'prompt' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <ClipboardCopy className="h-3.5 w-3.5" />
                )}
                {copiedId === 'prompt' ? 'Copied Prompt' : 'Copy AI Prompt'}
              </Button>
            </div>
          </div>

          {/* Metrics Row */}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-5">
            <div>
              <div className="eyebrow text-muted-foreground">Passed</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                {summary.verified}
              </div>
            </div>
            <div>
              <div className="eyebrow text-muted-foreground">Failed</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-red-700 dark:text-red-400">
                {summary.failed}
              </div>
            </div>
            <div>
              <div className="eyebrow text-muted-foreground">Review</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                {summary.warning}
              </div>
            </div>
            <div>
              <div className="eyebrow text-muted-foreground">To Do</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
                {summary.todo}
              </div>
            </div>
            <div>
              <div className="eyebrow text-muted-foreground">
                Reference Values
              </div>
              <div className="mt-1.5 flex items-center gap-3 text-xs">
                <a
                  href={kmsReferenceUrl(snapshot.kms.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary-800 hover:text-primary-950 hover:underline dark:text-primary"
                >
                  KMS <ExternalLink className="h-3 w-3" />
                </a>
                {primary?.imageVersion && (
                  <a
                    href={osImageReferenceUrl(primary.imageVersion)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-primary-800 hover:text-primary-950 hover:underline dark:text-primary"
                  >
                    OS <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Teehouse v3 Schematic Single-Line Scrollable Segmented Tabs */}
        <div className="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full sm:w-auto">
            <div
              role="tablist"
              aria-label="Audit views"
              className="grid w-full grid-cols-3 items-center rounded-[4px] border border-border bg-muted/60 p-[3px] sm:inline-flex sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'checklist'}
                onClick={() => setActiveTab('checklist')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors sm:px-3',
                  activeTab === 'checklist'
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Layers className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Checklist</span>
                <span className="hidden sm:inline">Audit Checklist (A–L)</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'verify'}
                onClick={() => setActiveTab('verify')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors sm:px-3',
                  activeTab === 'verify'
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <span>Instances ({snapshot.instances.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'cli'}
                onClick={() => setActiveTab('cli')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors sm:px-3',
                  activeTab === 'cli'
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Terminal className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">CLI</span>
                <span className="hidden sm:inline">CLI &amp; Reproduction</span>
              </button>
            </div>
          </div>

          {/* Checklist status filter chips */}
          {activeTab === 'checklist' && (
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ['all', `All (${summary.total})`],
                  ['verified', `Passed (${summary.verified})`],
                  ['warning', `Review (${summary.warning})`],
                  ['todo', `To Do (${summary.todo})`],
                  ...(summary.failed > 0
                    ? ([['failed', `Failed (${summary.failed})`]] as const)
                    : []),
                ] as Array<readonly ['all' | AuditItemState, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStateFilter(key)}
                  className={cn(
                    'rounded-[4px] border px-2 py-1 font-mono text-[11px] transition-colors',
                    stateFilter === key
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab Content */}
        {activeTab === 'checklist' && (
          <div className="space-y-4">
            {filteredLayers.map((layer) => (
              <section
                key={layer.id}
                className="overflow-hidden rounded-[4px] border border-border bg-card"
              >
                <div className="border-b border-border bg-muted/30 px-4 py-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {layer.title}
                  </h2>
                  <p className="mt-0.5 text-body-sm text-muted-foreground">
                    {layer.description}
                  </p>
                </div>
                <div className="divide-y divide-border">
                  {layer.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-start"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-[4px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
                            {item.id}
                          </span>
                          <span className="text-sm font-medium text-foreground">
                            {item.title}
                          </span>
                          <StateBadge state={item.state} />
                        </div>
                        <p className="break-words text-body-sm text-muted-foreground">
                          {item.summary}
                        </p>
                        {item.evidence && (
                          <pre className="phala-code-block mt-1.5 w-full max-w-full overflow-x-auto rounded-[4px] border border-base-800 bg-base-950 px-3 py-2 font-mono text-[11px] text-base-100">
                            {item.evidence}
                          </pre>
                        )}
                      </div>
                      {item.referenceUrl && (
                        <a
                          href={item.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary-800 hover:text-primary-950 hover:underline dark:text-primary"
                        >
                          Reference Values
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {activeTab === 'verify' && (
          <div className="space-y-3">
            {snapshot.instances.map((inst, idx) => (
              <div
                key={inst.instanceId || `inst-${idx}`}
                className="overflow-hidden rounded-[4px] border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="break-all font-mono text-sm font-semibold text-foreground">
                        {inst.instanceId || `Instance #${idx + 1}`}
                      </span>
                      <Badge variant="outline" className="rounded-[4px]">
                        {inst.tee.toUpperCase()}
                      </Badge>
                      <Badge variant="secondary" className="rounded-[4px]">
                        {inst.imageVersion}
                      </Badge>
                    </div>
                    <div className="font-mono text-xs tabular-nums text-muted-foreground">
                      Event log entries: {inst.eventLog.length}
                      {inst.verification.tcbStatus
                        ? ` · TCB: ${inst.verification.tcbStatus}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className="rounded-[4px]"
                      variant={
                        inst.verification.hardwareValid
                          ? 'default'
                          : 'destructive'
                      }
                    >
                      HW: {inst.verification.hardwareValid ? 'OK' : 'FAIL'}
                    </Badge>
                    <Badge
                      className="rounded-[4px]"
                      variant={
                        inst.verification.osValid ? 'default' : 'destructive'
                      }
                    >
                      OS: {inst.verification.osValid ? 'OK' : 'FAIL'}
                    </Badge>
                    <Badge
                      className="rounded-[4px]"
                      variant={
                        inst.verification.sourceCodeValid
                          ? 'default'
                          : 'destructive'
                      }
                    >
                      Code: {inst.verification.sourceCodeValid ? 'OK' : 'FAIL'}
                    </Badge>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'cli' && (
          <div className="space-y-3">
            {cliCommands.map((block) => (
              <div
                key={block.id}
                className="overflow-hidden rounded-[4px] border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-foreground">
                      {block.title}
                    </h3>
                    <p className="mt-0.5 text-body-sm text-muted-foreground">
                      {block.description}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(block.id, block.command)}
                    className="shrink-0 gap-1.5 rounded-[4px]"
                  >
                    {copiedId === block.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <ClipboardCopy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === block.id ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <pre className="phala-code-block mt-3 w-full max-w-full overflow-x-auto rounded-[4px] border border-base-800 bg-base-950 px-3.5 py-3 font-mono text-xs text-base-100">
                  <code>{block.command}</code>
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

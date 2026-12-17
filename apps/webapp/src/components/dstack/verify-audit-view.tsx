'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  Layers,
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
  inspectTdxQuoteFlags,
  type LiveBrowserCheckResults,
  replayRtmr3,
  verifyComposeHashLive,
} from '@/lib/dstack/live-checks'
import {kmsReferenceUrl, osImageReferenceUrl} from '@/lib/dstack/reference-links'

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
          className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
        >
          <CheckCircle2 className="h-3 w-3" />
          Passed
        </Badge>
      )
    case 'failed':
      return (
        <Badge
          variant="outline"
          className="gap-1 border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400"
        >
          <XCircle className="h-3 w-3" />
          Failed
        </Badge>
      )
    case 'warning':
      return (
        <Badge
          variant="outline"
          className="gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
        >
          <AlertTriangle className="h-3 w-3" />
          Review
        </Badge>
      )
    case 'na':
      return (
        <Badge variant="secondary" className="text-muted-foreground">
          N/A
        </Badge>
      )
    default:
      return (
        <Badge variant="outline" className="text-muted-foreground">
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
  const [liveResults, setLiveResults] = useState<LiveBrowserCheckResults>({})
  const [runningNetworkChecks, setRunningNetworkChecks] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const primary = snapshot.instances[0]

  // Run deterministic browser-side WebCrypto checks automatically on mount
  useEffect(() => {
    let cancelled = false
    const runDeterministic = async () => {
      if (!primary) return
      const b3QuoteFlags =
        primary.tee === 'tdx' ? inspectTdxQuoteFlags(primary.quote) : undefined
      const d1Rtmr3 =
        primary.tee === 'tdx'
          ? await replayRtmr3(
              primary.eventLog,
              primary.tcbInfo?.rtmr3 ?? b3QuoteFlags?.rtmr3FromQuote,
            )
          : undefined

      const composeJson = primary.tcbInfo?.appCompose
      const composeHash =
        primary.tcbInfo?.composeHash ??
        primary.eventLog.find((e) => e.event === 'compose-hash')?.event_payload
      const d4aComposeHash = composeJson
        ? await verifyComposeHashLive(composeJson, composeHash)
        : undefined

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

  const cliCommands = useMemo(
    () => buildVerifyCliCommands(snapshot),
    [snapshot],
  )

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000)
    } catch {
      // Clipboard unavailable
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

  return (
    <div className="h-full overflow-y-auto bg-background">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        {/* Top Summary Banner */}
        <div className="rounded-lg border border-border bg-card p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-500" />
                <h1 className="text-lg font-semibold">
                  Verify &amp; Audit Checklist (A–L)
                </h1>
                <Badge variant={snapshot.summary.success ? 'default' : 'destructive'}>
                  {snapshot.summary.success ? 'Verified' : 'Attention Required'}
                </Badge>
              </div>
              <p className="font-mono text-xs text-muted-foreground">
                App {snapshot.app.appId} · {snapshot.summary.verifiedInstances}/
                {snapshot.summary.totalInstances} instance(s) verified ·{' '}
                {snapshot.kms.slug ?? snapshot.kms.version}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleRunNetworkChecks}
                disabled={runningNetworkChecks}
                className="gap-1.5"
              >
                <Play className="h-3.5 w-3.5" />
                {runningNetworkChecks ? 'Checking...' : 'Run CAA & CT Checks'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownloadMarkdown}
                className="gap-1.5"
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
                className="gap-1.5"
              >
                <ClipboardCopy className="h-3.5 w-3.5" />
                {copiedId === 'prompt' ? 'Copied Prompt' : 'Copy AI Prompt'}
              </Button>
              {hasLegacyData && onOpenLegacyInspector && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onOpenLegacyInspector}
                >
                  Raw Evidence
                </Button>
              )}
            </div>
          </div>

          {/* Metrics Row */}
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-5">
            <div>
              <div className="text-xs text-muted-foreground">Passed</div>
              <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {summary.verified}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Failed</div>
              <div className="text-lg font-semibold text-red-600 dark:text-red-400">
                {summary.failed}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Review</div>
              <div className="text-lg font-semibold text-amber-600 dark:text-amber-400">
                {summary.warning}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">To Do</div>
              <div className="text-lg font-semibold">{summary.todo}</div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                Reference Values
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-xs">
                <a
                  href={kmsReferenceUrl(snapshot.kms.slug)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  KMS <ExternalLink className="h-3 w-3" />
                </a>
                {primary?.imageVersion && (
                  <a
                    href={osImageReferenceUrl(primary.imageVersion)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    OS <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <Button
            variant={activeTab === 'checklist' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('checklist')}
            className="gap-1.5"
          >
            <Layers className="h-4 w-4" />
            Audit Checklist (A–L)
          </Button>
          <Button
            variant={activeTab === 'verify' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('verify')}
            className="gap-1.5"
          >
            <ShieldCheck className="h-4 w-4" />
            Instances ({snapshot.instances.length})
          </Button>
          <Button
            variant={activeTab === 'cli' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setActiveTab('cli')}
            className="gap-1.5"
          >
            <Terminal className="h-4 w-4" />
            CLI &amp; Reproduction
          </Button>
        </div>

        {/* Tab Content */}
        {activeTab === 'checklist' && (
          <div className="space-y-4">
            {layers.map((layer) => (
              <section
                key={layer.id}
                className="rounded-lg border border-border bg-card"
              >
                <div className="border-b border-border px-4 py-3">
                  <h2 className="text-sm font-semibold">{layer.title}</h2>
                  <p className="text-xs text-muted-foreground">
                    {layer.description}
                  </p>
                </div>
                <div className="divide-y divide-border">
                  {layer.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-start"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-muted-foreground">
                            {item.id}
                          </span>
                          <span className="text-sm font-medium">
                            {item.title}
                          </span>
                          <StateBadge state={item.state} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {item.summary}
                        </p>
                        {item.evidence && (
                          <pre className="mt-1 max-w-full overflow-x-auto rounded bg-muted px-2 py-1 font-mono text-[11px]">
                            {item.evidence}
                          </pre>
                        )}
                      </div>
                      {item.referenceUrl && (
                        <a
                          href={item.referenceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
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
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">
                        {inst.instanceId || `Instance #${idx + 1}`}
                      </span>
                      <Badge variant="outline">{inst.tee.toUpperCase()}</Badge>
                      <Badge variant="secondary">{inst.imageVersion}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Event log entries: {inst.eventLog.length}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        inst.verification.hardwareValid
                          ? 'default'
                          : 'destructive'
                      }
                    >
                      HW: {inst.verification.hardwareValid ? 'OK' : 'FAIL'}
                    </Badge>
                    <Badge
                      variant={
                        inst.verification.osValid ? 'default' : 'destructive'
                      }
                    >
                      OS: {inst.verification.osValid ? 'OK' : 'FAIL'}
                    </Badge>
                    <Badge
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
                className="rounded-lg border border-border bg-card p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{block.title}</h3>
                    <p className="text-xs text-muted-foreground">
                      {block.description}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyText(block.id, block.command)}
                    className="gap-1.5"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    {copiedId === block.id ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <pre className="mt-2 overflow-x-auto rounded bg-muted p-3 font-mono text-xs">
                  {block.command}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

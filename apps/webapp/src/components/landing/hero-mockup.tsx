'use client'

import {Check, RotateCcw} from 'lucide-react'
import {useEffect, useState} from 'react'

import {cn} from '@/lib/utils'

const DIMENSIONS: Array<readonly [string, number]> = [
  ['Hardware lock', 100],
  ['OS measurement', 100],
  ['Code proof', 100],
  ['Domain trust', 92],
  ['Registry match', 96],
]

const META: Array<readonly [string, string]> = [
  ['app id', '0x530f…7bd8'],
  ['gateway', 'gateway.phala.network'],
  ['report', 'attestation.json'],
]

const STAT_TILES: Array<readonly [string, string]> = [
  ['5/5', 'phases'],
  ['98', 'score'],
  ['0', 'issues'],
]

interface ProofNodeSpec {
  id: string
  title: string
  detail: string
  position: string
  borderClass: string
  status: string
  report: string
  receipt: string
  digest: string
}

const PROOF_NODES: ProofNodeSpec[] = [
  {
    id: 'code',
    title: 'Code',
    detail: 'compose_hash',
    position: 'left-[5%] top-[6%]',
    borderClass: 'border-phala-blue-300',
    status: 'verified',
    report: 'app_compose.json',
    receipt: 'rtmr3:compose-hash',
    digest: 'sha256:a1b2c3d4…e9f0',
  },
  {
    id: 'kms',
    title: 'KMS',
    detail: 'app_key',
    position: 'right-[5%] top-[6%]',
    borderClass: 'border-primary',
    status: 'verified',
    report: 'dstack_kms_policy',
    receipt: 'kms-base-prod7',
    digest: 'epoch:3 · on-chain',
  },
  {
    id: 'gateway',
    title: 'Gateway',
    detail: 'tls_endpoint',
    position: 'left-[5%] top-[36%]',
    borderClass: 'border-phala-blue-300',
    status: 'verified',
    report: 'intel_quote',
    receipt: 'gateway_app_id',
    digest: 'caa+ct:valid',
  },
  {
    id: 'logs',
    title: 'Logs',
    detail: 'event_log',
    position: 'right-[5%] top-[36%]',
    borderClass: 'border-primary',
    status: 'verified',
    report: 'rtmr3_replay',
    receipt: 'sha384_chain',
    digest: 'match:quote.rtmr3',
  },
  {
    id: 'os',
    title: 'OS Image',
    detail: 'rtmr0..3',
    position: 'left-[5%] top-[66%]',
    borderClass: 'border-phala-blue-300',
    status: 'verified',
    report: 'dstack-0.6.8',
    receipt: 'mrtd+rtmr0..2',
    digest: 'reproducible:ok',
  },
]

type View = 'certificate' | 'graph'

export function HeroMockup() {
  const [view, setView] = useState<View>('certificate')

  return (
    <div className="relative min-h-[460px] w-full overflow-hidden rounded-[4px] border border-base-1000/15 bg-card xl:h-[488px]">
      {view === 'certificate' ? <CertificateView /> : <GraphView />}

      {/* View toggle — sharp schematic segmented pill */}
      <div
        role="tablist"
        aria-label="Hero preview view"
        className="pointer-events-auto absolute right-3 bottom-3 z-20 inline-flex items-center gap-0.5 rounded-[4px] border border-base-1000/15 bg-card p-[3px]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={view === 'certificate'}
          onClick={() => setView('certificate')}
          className={cn(
            'rounded-[2px] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors',
            view === 'certificate'
              ? 'bg-base-1000 text-base-50'
              : 'text-base-700 hover:text-base-1000',
          )}
        >
          Certificate
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'graph'}
          onClick={() => setView('graph')}
          className={cn(
            'rounded-[2px] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors',
            view === 'graph'
              ? 'bg-base-1000 text-base-50'
              : 'text-base-700 hover:text-base-1000',
          )}
        >
          Proof graph
        </button>
      </div>
    </div>
  )
}

function CertificateView() {
  const [activePhase, setActivePhase] = useState<number>(DIMENSIONS.length)
  const [sweepKey, setSweepKey] = useState(0)

  // Animated verification sweep on replay
  useEffect(() => {
    if (activePhase >= DIMENSIONS.length) return
    const timer = window.setTimeout(() => {
      setActivePhase((prev) => prev + 1)
    }, 220)
    return () => window.clearTimeout(timer)
  }, [activePhase])

  const isComplete = activePhase >= DIMENSIONS.length
  const liveScore = isComplete
    ? 98
    : Math.min(98, Math.round(((activePhase + 1) / DIMENSIONS.length) * 98))

  const handleReplay = () => {
    setActivePhase(0)
    setSweepKey((k) => k + 1)
  }

  return (
    <div className="grid h-full grid-cols-1 gap-px bg-border xl:grid-cols-[260px_1fr]">
      {/* Left — App panel (cream / primary tint) */}
      <div className="relative flex min-h-0 flex-col bg-[var(--cream)] p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-base-500">App</p>
          <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-primary-700/30 bg-primary/25 px-2 py-0.5 font-mono text-[11px] uppercase text-primary-950">
            <Check className="size-3" strokeWidth={2.5} />
            Sealed
          </span>
        </div>

        <p className="mt-2 font-display text-[22px] leading-tight text-base-1000">
          DeepSeek V3.1 · TEE Inference
        </p>

        <div className="mt-5 grid gap-2 border-base-1000/10 border-t pt-4">
          {META.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[54px_1fr] items-baseline gap-2 text-xs"
            >
              <span className="font-mono text-[11px] uppercase text-base-500">
                {label}
              </span>
              <span className="font-mono text-[11px] text-base-1000 [overflow-wrap:anywhere]">
                {value}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-auto pt-5">
          <div className="mb-3 flex items-end justify-between gap-4">
            <span className="eyebrow text-base-500">Trust score</span>
            <div className="relative flex items-center">
              {isComplete && (
                <span
                  key={sweepKey}
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-2 animate-[approval-done-ring_850ms_cubic-bezier(0.22,1,0.36,1)_forwards] rounded-full border border-primary-600/60"
                />
              )}
              <span className="font-display text-[42px] leading-[1.05] text-base-1000 tabular-nums">
                {liveScore}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {DIMENSIONS.map(([label], index) => {
              const filled = index < activePhase
              return (
                <span
                  key={label}
                  className={cn(
                    'h-2.5 transition-colors duration-300',
                    filled ? 'bg-primary' : 'bg-base-1000/12',
                  )}
                />
              )
            })}
          </div>
        </div>
      </div>

      {/* Right — Verification dimensions (phala-blue tint) */}
      <div className="relative flex min-h-0 flex-col overflow-hidden bg-phala-blue-50 p-4 pb-14 sm:p-5 sm:pb-14">
        {/* Subtle scanning beam during replay */}
        {!isComplete && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 animate-[boot-sweep_1.2s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-primary/25 to-transparent"
          />
        )}

        <div className="flex items-center justify-between gap-2">
          <p className="eyebrow text-base-700">Verification dimensions</p>
          <button
            type="button"
            onClick={handleReplay}
            className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-base-1000/15 bg-white px-2 py-0.5 font-mono text-[11px] text-base-700 transition-colors hover:border-base-1000/40 hover:text-base-1000"
          >
            <RotateCcw className="size-3" />
            Replay
          </button>
        </div>

        {/* Stat tiles */}
        <div className="mt-3 grid grid-cols-3 gap-px border border-base-1000/10 bg-base-1000/10">
          {STAT_TILES.map(([value, label]) => (
            <div
              key={label}
              className="flex h-[70px] flex-col items-center justify-center gap-1 bg-white px-3"
            >
              <p className="font-display text-[26px] leading-[1.1] text-base-1000 tabular-nums">
                {label === 'score' ? liveScore : value}
              </p>
              <p className="font-mono text-[11px] uppercase text-base-500">
                {label}
              </p>
            </div>
          ))}
        </div>

        {/* Dimension bars */}
        <div className="mt-4 grid min-h-0 flex-1 content-start gap-1.5">
          {DIMENSIONS.map(([label, value], index) => {
            const isFull = value >= 100
            const reached = index < activePhase
            return (
              <div
                key={label}
                className="grid h-[30px] grid-cols-[118px_1fr_28px_10px] items-center gap-2.5 border border-base-1000/8 bg-white px-3"
              >
                <span className="font-mono text-[11px] uppercase text-base-700">
                  {label}
                </span>
                <span className="relative block h-1.5 overflow-hidden bg-base-1000/10">
                  <span
                    className={cn(
                      'block h-full transition-all duration-500 ease-out',
                      isFull ? 'bg-primary' : 'bg-phala-blue-400',
                    )}
                    style={{width: reached ? `${value}%` : '0%'}}
                  />
                  {reached && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/65 to-transparent"
                      style={{
                        animation: `approval-rail-pulse 2.8s ease-in-out ${index * 0.35}s infinite`,
                      }}
                    />
                  )}
                </span>
                <span
                  className={cn(
                    'text-right font-mono text-[11px] tabular-nums',
                    isFull ? 'text-primary-800' : 'text-base-700',
                  )}
                >
                  {reached ? value : '—'}
                </span>
                <span
                  className={cn(
                    'size-2 rounded-full transition-transform duration-300',
                    reached
                      ? isFull
                        ? 'scale-100 bg-primary'
                        : 'scale-100 bg-phala-blue-400'
                      : 'scale-75 bg-base-200',
                  )}
                />
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function GraphView() {
  const [selectedId, setSelectedId] = useState<string>('gateway')
  const [userInteracted, setUserInteracted] = useState(false)

  // Gentle auto-walkthrough until user clicks a node
  useEffect(() => {
    if (userInteracted) return
    const timer = window.setInterval(() => {
      setSelectedId((cur) => {
        const idx = PROOF_NODES.findIndex((n) => n.id === cur)
        return PROOF_NODES[(idx + 1) % PROOF_NODES.length].id
      })
    }, 3400)
    return () => window.clearInterval(timer)
  }, [userInteracted])

  const activeNode =
    PROOF_NODES.find((n) => n.id === selectedId) ?? PROOF_NODES[2]

  const selectNode = (id: string) => {
    setUserInteracted(true)
    setSelectedId(id)
  }

  return (
    <div className="grid h-full grid-cols-1 gap-px bg-border xl:grid-cols-[216px_1fr]">
      {/* Left — live proof inspector */}
      <div className="flex min-h-0 flex-col bg-card p-5">
        <p className="eyebrow text-muted-foreground">Trust Center</p>
        <h3 className="mt-2 font-display text-[24px] leading-[1.08] text-foreground">
          Inspectable proof graph.
        </h3>
        <p className="mt-2.5 text-body-sm text-muted-foreground">
          Click any node to inspect how hardware quotes, RTMR3 logs, KMS, and
          gateway connect.
        </p>

        <div
          key={activeNode.id}
          className="mt-auto animate-[approval-stage-in_280ms_cubic-bezier(0.22,1,0.36,1)_both] rounded-[4px] border border-border bg-[var(--surface-marketing)] p-3.5 font-mono text-[11px]"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="uppercase text-muted-foreground">Selected proof</p>
            <span className="size-1.5 rounded-full bg-primary-600 dark:bg-primary" />
          </div>
          <p className="mt-1.5 font-display text-[17px] leading-tight text-foreground">
            {activeNode.title} attestation
          </p>
          <div className="mt-2.5 grid gap-1 text-muted-foreground">
            <p>
              <span className="text-foreground/45">status</span>{' '}
              <span className="text-primary-800 dark:text-primary">
                {activeNode.status}
              </span>
            </p>
            <p className="[overflow-wrap:anywhere]">
              <span className="text-foreground/45">report</span>{' '}
              {activeNode.report}
            </p>
            <p className="[overflow-wrap:anywhere]">
              <span className="text-foreground/45">receipt</span>{' '}
              {activeNode.receipt}
            </p>
            <p className="[overflow-wrap:anywhere]">
              <span className="text-foreground/45">proof</span>{' '}
              {activeNode.digest}
            </p>
          </div>
        </div>
      </div>

      {/* Right — interactive dark schematic graph canvas */}
      <div className="relative min-h-[340px] overflow-hidden bg-[var(--surface-trust-path)] xl:min-h-full">
        {/* subtle coordinate dots */}
        <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,.11)_1px,transparent_1px)] bg-[size:18px_18px]" />
        {/* vertical scanline */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px animate-[approval-gate-scan_4.8s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-primary/40 to-transparent"
        />

        {/* Mobile responsive 2-col clickable grid (<sm) */}
        <div className="relative z-10 grid grid-cols-2 gap-2.5 p-4 pb-16 sm:hidden">
          {PROOF_NODES.map((node) => {
            const isSelected = node.id === selectedId
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => selectNode(node.id)}
                className={cn(
                  'relative rounded-[4px] border bg-[var(--surface-trust-card)] p-3 text-left transition-all',
                  isSelected
                    ? 'border-primary shadow-[0_0_16px_rgba(201,246,84,0.22)]'
                    : 'border-white/15 hover:border-white/35',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[13px] font-medium leading-tight text-base-50">
                    {node.title}
                  </p>
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      isSelected ? 'bg-primary' : 'bg-phala-blue-300/60',
                    )}
                  />
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-base-400">
                  {node.detail}
                </p>
                <p className="mt-2 border-white/10 border-t pt-1.5 font-mono text-[11px] text-primary">
                  linked
                </p>
              </button>
            )
          })}
        </div>

        {/* Desktop/tablet interactive node graph (sm+) */}
        <div className="relative hidden h-full min-h-[380px] sm:block">
          <svg
            className="absolute inset-0 h-full w-full"
            viewBox="0 0 560 420"
            aria-hidden="true"
          >
            {/* Top row: Code -> KMS */}
            <path
              d="M145 65 C240 65 320 65 415 65"
              fill="none"
              stroke={
                selectedId === 'code' || selectedId === 'kms'
                  ? 'oklch(0.8962 0.1971 123.29)'
                  : 'rgba(170,187,255,0.35)'
              }
              strokeWidth={
                selectedId === 'code' || selectedId === 'kms' ? '3' : '1.75'
              }
              strokeDasharray="6 6"
              className="animate-[tc-edge-flow_1.1s_linear_infinite]"
            />
            {/* Middle row: Gateway -> Logs */}
            <path
              d="M145 190 C240 190 320 190 415 190"
              fill="none"
              stroke={
                selectedId === 'gateway' || selectedId === 'logs'
                  ? 'oklch(0.8962 0.1971 123.29)'
                  : 'rgba(170,187,255,0.35)'
              }
              strokeWidth={
                selectedId === 'gateway' || selectedId === 'logs' ? '3' : '1.75'
              }
              strokeDasharray="6 6"
              className="animate-[tc-edge-flow_1.1s_linear_infinite]"
            />
            {/* Bottom-left OS -> Logs */}
            <path
              d="M145 315 C265 315 340 248 415 190"
              fill="none"
              stroke={
                selectedId === 'os' || selectedId === 'logs'
                  ? 'oklch(0.8962 0.1971 123.29)'
                  : 'rgba(170,187,255,0.3)'
              }
              strokeWidth={
                selectedId === 'os' || selectedId === 'logs' ? '3' : '1.75'
              }
              strokeDasharray="6 6"
              className="animate-[tc-edge-flow_1.3s_linear_infinite]"
            />
            {/* Left vertical spine: Code -> Gateway -> OS */}
            <path
              d="M100 100 L100 280"
              fill="none"
              stroke={
                selectedId === 'code' ||
                selectedId === 'gateway' ||
                selectedId === 'os'
                  ? 'oklch(0.8962 0.1971 123.29)'
                  : 'rgba(170,187,255,0.28)'
              }
              strokeWidth="2"
              strokeDasharray="5 6"
              className="animate-[tc-edge-flow_1.6s_linear_infinite]"
            />
            {/* Right vertical spine: KMS -> Logs */}
            <path
              d="M460 100 L460 160"
              fill="none"
              stroke={
                selectedId === 'kms' || selectedId === 'logs'
                  ? 'oklch(0.8962 0.1971 123.29)'
                  : 'rgba(170,187,255,0.28)'
              }
              strokeWidth="2"
              strokeDasharray="5 6"
              className="animate-[tc-edge-flow_1.4s_linear_infinite]"
            />
          </svg>

          {PROOF_NODES.map((node) => {
            const isSelected = node.id === selectedId
            return (
              <button
                key={node.id}
                type="button"
                onClick={() => selectNode(node.id)}
                className={cn(
                  'absolute w-[126px] cursor-pointer rounded-[4px] border bg-[var(--surface-trust-card)] p-2.5 text-left transition-all duration-200',
                  node.position,
                  isSelected
                    ? 'z-10 border-primary shadow-[0_0_22px_rgba(201,246,84,0.24)] ring-1 ring-primary/40'
                    : 'border-white/15 hover:border-phala-blue-300/70',
                )}
              >
                {isSelected && (
                  <>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1 -left-1 h-2 w-2 border-primary border-t-2 border-l-2"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-1 -bottom-1 h-2 w-2 border-primary border-r-2 border-b-2"
                    />
                  </>
                )}
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[13px] font-medium leading-tight text-base-50">
                    {node.title}
                  </p>
                  <span className="relative flex size-2 items-center justify-center">
                    {isSelected && (
                      <span className="absolute inline-flex size-full animate-[approval-ring-ripple_2s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-full bg-primary/80" />
                    )}
                    <span
                      className={cn(
                        'relative inline-flex size-1.5 rounded-full',
                        isSelected ? 'bg-primary' : 'bg-phala-blue-300/60',
                      )}
                    />
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-base-400">
                  {node.detail}
                </p>
                <p className="mt-2 border-white/10 border-t pt-1.5 font-mono text-[11px] text-primary">
                  linked
                </p>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

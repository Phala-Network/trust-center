import {ArrowRight, Cpu, Lock, ShieldCheck, Terminal} from 'lucide-react'

import {HeroMockup} from '@/components/landing/hero-mockup'
import {Button} from '@/components/ui/button'

const CAPABILITY_PILLS = [
  {icon: Cpu, label: 'Intel TDX · SEV-SNP'},
  {icon: Terminal, label: 'RTMR0–3 Replay'},
  {icon: Lock, label: 'Zero-Trust HTTPS'},
] as const

export function Hero() {
  return (
    <div className="tc-grid-bg relative overflow-hidden">
      {/* Subtle schematic corner accent hairlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/70 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-[-10%] h-[360px] w-[420px] rounded-full bg-[radial-gradient(circle,oklch(0.8962_0.1971_123.29/0.16),transparent_68%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-[-8%] h-[320px] w-[380px] rounded-full bg-[radial-gradient(circle,rgba(170,187,255,0.22),transparent_70%)]"
      />

      <div className="relative mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-12">
        <div className="grid items-center gap-10 py-14 md:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(440px,1.08fr)] lg:gap-12">
          {/* Left: eyebrow + display heading + body + CTAs */}
          <div className="flex flex-col items-start">
            <div className="mb-5 inline-flex items-center gap-2.5 rounded-[4px] border border-border bg-card px-2.5 py-1">
              <span className="relative flex size-2 items-center justify-center">
                <span className="absolute inline-flex size-full animate-[approval-ring-ripple_2.2s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-full bg-primary/80" />
                <span className="relative inline-flex size-1.5 rounded-full bg-primary-600 dark:bg-primary" />
              </span>
              <span className="eyebrow text-foreground">
                Trust Center · Live
              </span>
            </div>

            <h1 className="font-display text-[42px] leading-[1.02] text-foreground text-balance sm:text-[60px] lg:text-[72px]">
              Verify any TEE app, instantly.
            </h1>

            <p className="mt-5 max-w-xl text-body text-muted-foreground sm:text-body-lg">
              Hardware attestation, OS measurement, source-code hash, and
              zero-trust domain checks — surfaced as an interactive
              cryptographic receipt for every app running on dstack.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 rounded-[4px] px-5">
                <a href="#verified-apps">
                  <ShieldCheck className="mr-2 size-4" />
                  Browse verified apps
                </a>
              </Button>
              <Button
                asChild
                size="lg"
                variant="outline"
                className="h-11 rounded-[4px] bg-card px-5"
              >
                <a
                  href="https://docs.phala.com/phala-cloud/attestation/trust-center-verification"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Read docs
                  <ArrowRight className="ml-2 size-4" />
                </a>
              </Button>
            </div>

            {/* Schematic capability rail */}
            <div className="mt-8 flex flex-wrap items-center gap-2 border-border border-t pt-5">
              {CAPABILITY_PILLS.map(({icon: Icon, label}) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-border bg-card px-2.5 py-1 font-mono text-[11px] text-muted-foreground"
                >
                  <Icon className="size-3.5 text-primary-800 dark:text-primary" />
                  {label}
                </span>
              ))}
            </div>
          </div>

          {/* Right: interactive Proof Theater mockup */}
          <div className="flex min-w-0 items-center justify-center">
            <HeroMockup />
          </div>
        </div>
      </div>
    </div>
  )
}

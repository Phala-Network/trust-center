'use client'

import {useAtom} from 'jotai'
import {
  FileText,
  Network,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import type React from 'react'
import {useMemo, useState} from 'react'

import {useAttestationData} from '@/components/attestation-data-context'
import {Input} from '@/components/ui/input'
import {useLayout} from '@/hooks/use-layout'
import {cn} from '@/lib/utils'
import {appIdAtom, taskIdAtom} from '@/stores/app'
import {Button} from './ui/button'
import WidgetPlaygroundModal from './widget-playground-modal'

export default function Header() {
  const {
    attestationData,
    reportV2,
    workspaceMode,
    setWorkspaceMode,
    searchTerm,
    setSearchTerm,
    showAutocomplete,
    setShowAutocomplete,
    compactMode,
    setCompactMode,
    setSelectedObjectId,
  } = useAttestationData()

  const {isClient, showModeSwitch, showResetButton, resetLayout} = useLayout()
  const [appId] = useAtom(appIdAtom)
  const [taskId] = useAtom(taskIdAtom)
  const [showWidgetModal, setShowWidgetModal] = useState(false)

  const isVisualizerActive = workspaceMode === 'visualizer'
  const hasVisualizerData = attestationData.length > 0

  const filteredObjects = useMemo(() => {
    if (!searchTerm.trim()) return []
    const term = searchTerm.toLowerCase()
    return attestationData
      .filter(
        (o) =>
          o.name.toLowerCase().includes(term) ||
          o.id.toLowerCase().includes(term),
      )
      .slice(0, 10)
  }, [searchTerm, attestationData])

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setSearchTerm(value)
    setShowAutocomplete(value.length > 0)
  }

  const handleObjectSelect = (objectId: string) => {
    setSelectedObjectId(objectId)
    setSearchTerm('')
    setShowAutocomplete(false)
    if (workspaceMode !== 'visualizer') {
      setWorkspaceMode('visualizer')
    }
  }

  const handleModeSwitch = () => {
    const newMode = compactMode === 'report' ? 'nodes' : 'report'
    setCompactMode(newMode)
  }

  const widgetUrl = useMemo(() => {
    if (!appId) return null
    if (taskId) {
      return `/widget/app/${appId}/${taskId}`
    }
    return `/widget/app/${appId}`
  }, [appId, taskId])

  return (
    <header className="v3-chrome border-border border-b bg-card">
      {/* Main Header Row */}
      <div className="flex items-center gap-3 px-3 py-2 sm:gap-4 sm:px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <Image
            src="/logo.svg"
            alt="Phala"
            width={72}
            height={24}
            className="shrink-0 dark:hidden"
          />
          <Image
            src="/logo_dark.svg"
            alt="Phala"
            width={72}
            height={24}
            className="hidden shrink-0 dark:block"
          />
          <span className="h-5 w-px shrink-0 bg-border" />
          <span className="eyebrow whitespace-nowrap text-foreground">
            Trust Center
          </span>
        </Link>

        {/* Teehouse v3 Schematic Segmented Switcher (Desktop/Tablet inline) */}
        {reportV2 && (
          <div
            role="tablist"
            aria-label="Workspace view"
            className="hidden shrink-0 items-center rounded-[4px] border border-border bg-muted/60 p-[3px] md:inline-flex"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'visualizer'}
              onClick={() => setWorkspaceMode('visualizer')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 text-xs font-medium transition-colors',
                workspaceMode === 'visualizer'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Network className="size-3.5" />
              Proof Visualizer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'audit'}
              onClick={() => setWorkspaceMode('audit')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 text-xs font-medium transition-colors',
                workspaceMode === 'audit'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ShieldCheck className="size-3.5" />
              Audit Checklist (A–L)
            </button>
          </div>
        )}

        {/* Object Search (desktop, when Visualizer is active) */}
        {isVisualizerActive && hasVisualizerData && (
          <div className="relative hidden min-w-0 max-w-xs flex-1 lg:block xl:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search proof objects…"
              value={searchTerm}
              onChange={handleSearchChange}
              onFocus={() => setShowAutocomplete(searchTerm.length > 0)}
              onBlur={() => {
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    setShowAutocomplete(false)
                  })
                })
              }}
              className="h-8 pl-8 text-xs"
            />
            {showAutocomplete && filteredObjects.length > 0 && (
              <div className="absolute top-full right-0 left-0 z-50 mt-1 max-h-60 overflow-auto rounded-[4px] border border-border bg-popover shadow-md">
                {filteredObjects.map((object) => (
                  <button
                    key={object.id}
                    type="button"
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-popover-foreground transition-colors hover:bg-muted"
                    onClick={() => handleObjectSelect(object.id)}
                  >
                    <span className="font-medium">{object.name}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {object.id}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Right Controls */}
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {isClient && isVisualizerActive && showModeSwitch && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleModeSwitch}
              title={`Switch to ${compactMode === 'report' ? 'proof graph' : 'trust chain'} view`}
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              {compactMode === 'report' ? (
                <>
                  <Network className="size-3.5" />
                  <span>Graph</span>
                </>
              ) : (
                <>
                  <FileText className="size-3.5" />
                  <span>Chain</span>
                </>
              )}
            </Button>
          )}
          {isClient && widgetUrl && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowWidgetModal(true)}
              title="Customize widget"
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              <Palette className="size-3.5" />
              <span>Widget</span>
            </Button>
          )}
          {isClient && isVisualizerActive && showResetButton && (
            <Button
              onClick={resetLayout}
              title="Reset layout to default"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              <RotateCcw className="size-3.5" />
              <span className="hidden xl:inline">Reset</span>
            </Button>
          )}
        </div>
      </div>

      {/* Mobile Segmented Switcher Bar (<md) — never wraps, zero collision */}
      {reportV2 && (
        <div className="flex items-center border-border border-t bg-muted/30 px-3 py-1.5 md:hidden">
          <div
            role="tablist"
            aria-label="Workspace view"
            className="grid w-full grid-cols-2 rounded-[4px] border border-border bg-muted/60 p-[3px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'visualizer'}
              onClick={() => setWorkspaceMode('visualizer')}
              className={cn(
                'inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors',
                workspaceMode === 'visualizer'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Network className="size-3.5" />
              Proof Visualizer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceMode === 'audit'}
              onClick={() => setWorkspaceMode('audit')}
              className={cn(
                'inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors',
                workspaceMode === 'audit'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <ShieldCheck className="size-3.5" />
              Audit (A–L)
            </button>
          </div>
        </div>
      )}

      {widgetUrl && (
        <WidgetPlaygroundModal
          open={showWidgetModal}
          onOpenChange={setShowWidgetModal}
          widgetUrl={widgetUrl}
          appId={appId}
          taskId={taskId}
        />
      )}
    </header>
  )
}

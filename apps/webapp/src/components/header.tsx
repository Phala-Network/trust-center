'use client'

import {useAtom} from 'jotai'
import {
  FileText,
  Network,
  Palette,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import type React from 'react'
import {useEffect, useMemo, useRef, useState} from 'react'

import {
  useAttestationData,
  type WorkspaceMode,
} from '@/components/attestation-data-context'
import {Input} from '@/components/ui/input'
import type {Data} from '@/data/schema'
import {useLayout} from '@/hooks/use-layout'
import {cn} from '@/lib/utils'
import {appIdAtom, type CompactMode, taskIdAtom} from '@/stores/app'
import {Button} from './ui/button'
import WidgetPlaygroundModal from './widget-playground-modal'

function WorkspaceModeSwitcher({
  workspaceMode,
  onSelect,
  mobile = false,
}: {
  workspaceMode: WorkspaceMode
  onSelect: (mode: WorkspaceMode) => void
  mobile?: boolean
}) {
  const containerClass = mobile
    ? 'grid w-full grid-cols-2 rounded-[4px] border border-border bg-muted/60 p-[3px]'
    : 'hidden shrink-0 items-center rounded-[4px] border border-border bg-muted/60 p-[3px] md:inline-flex'
  const buttonBase = mobile
    ? 'inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-[2px] px-2 text-xs font-medium transition-colors'
    : 'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 text-xs font-medium transition-colors'

  return (
    <div role="tablist" aria-label="Workspace view" className={containerClass}>
      <button
        type="button"
        role="tab"
        aria-selected={workspaceMode === 'visualizer'}
        onClick={() => onSelect('visualizer')}
        className={cn(
          buttonBase,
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
        onClick={() => onSelect('audit')}
        className={cn(
          buttonBase,
          workspaceMode === 'audit'
            ? 'bg-foreground text-background'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <ShieldCheck className="size-3.5" />
        Audit Checklist (A–L)
      </button>
    </div>
  )
}

function HeaderObjectSearch({
  attestationData,
  searchTerm,
  setSearchTerm,
  showAutocomplete,
  setShowAutocomplete,
  onSelectObject,
}: {
  attestationData: Data
  searchTerm: string
  setSearchTerm: (term: string) => void
  showAutocomplete: boolean
  setShowAutocomplete: (show: boolean) => void
  onSelectObject: (objectId: string) => void
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const [isSearchFocused, setIsSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const filteredObjects = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    if (!term) return []
    return attestationData
      .map((o) => {
        const matchedField = Object.keys(o.fields).find((k) =>
          k.toLowerCase().includes(term),
        )
        const matches =
          o.name.toLowerCase().includes(term) ||
          o.id.toLowerCase().includes(term) ||
          (o.description?.toLowerCase().includes(term) ?? false) ||
          Boolean(matchedField)
        return matches ? {object: o, matchedField} : null
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      .slice(0, 10)
  }, [searchTerm, attestationData])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      if (isEditable) return
      e.preventDefault()
      requestAnimationFrame(() => {
        searchInputRef.current?.focus()
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setSearchTerm('')
      setShowAutocomplete(false)
      searchInputRef.current?.blur()
      return
    }
    if (!showAutocomplete || filteredObjects.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (prev + 1) % filteredObjects.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex(
        (prev) => (prev - 1 + filteredObjects.length) % filteredObjects.length,
      )
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const picked = filteredObjects[activeIndex] ?? filteredObjects[0]
      if (picked) onSelectObject(picked.object.id)
    }
  }

  return (
    <div className="relative hidden min-w-0 max-w-xs flex-1 lg:block xl:max-w-sm">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={searchInputRef}
        placeholder="Search objects or fields (e.g. rtmr3, kms)…"
        value={searchTerm}
        onChange={(e) => {
          const value = e.target.value
          setSearchTerm(value)
          setActiveIndex(0)
          setShowAutocomplete(value.trim().length > 0)
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          setIsSearchFocused(true)
          setShowAutocomplete(searchTerm.trim().length > 0)
        }}
        onBlur={() => {
          setIsSearchFocused(false)
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              setShowAutocomplete(false)
            })
          })
        }}
        className="h-8 pr-8 pl-8 text-xs"
      />
      {searchTerm ? (
        <button
          type="button"
          aria-label="Clear object search"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setSearchTerm('')
            setShowAutocomplete(false)
          }}
          className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        !isSearchFocused && (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 rounded-[4px] border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground"
          >
            /
          </kbd>
        )
      )}
      {showAutocomplete && (
        <div className="absolute top-full right-0 left-0 z-50 mt-1 max-h-64 overflow-auto rounded-[4px] border border-border bg-popover shadow-md">
          {filteredObjects.length > 0 ? (
            filteredObjects.map(({object, matchedField}, index) => (
              <button
                key={object.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(index)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-popover-foreground transition-colors',
                  index === activeIndex ? 'bg-muted' : 'hover:bg-muted/70',
                )}
                onClick={() => onSelectObject(object.id)}
              >
                <div className="min-w-0">
                  <div className="font-medium">{object.name}</div>
                  {matchedField && (
                    <div className="font-mono text-[11px] text-muted-foreground">
                      field: {matchedField}
                    </div>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {object.id}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2.5 text-xs text-muted-foreground">
              No matching proof objects
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function HeaderRightControls({
  isClient,
  isVisualizerActive,
  showModeSwitch,
  showResetButton,
  compactMode,
  widgetUrl,
  onModeSwitch,
  onOpenWidget,
  onResetLayout,
}: {
  isClient: boolean
  isVisualizerActive: boolean
  showModeSwitch: boolean
  showResetButton: boolean
  compactMode: CompactMode
  widgetUrl: string | null
  onModeSwitch: () => void
  onOpenWidget: () => void
  onResetLayout: () => void
}) {
  if (!isClient) return null
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
      {isVisualizerActive && showModeSwitch && (
        <Button
          variant="outline"
          size="sm"
          onClick={onModeSwitch}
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
      {widgetUrl && (
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenWidget}
          title="Customize widget"
          className="h-8 gap-1.5 px-2.5 text-xs"
        >
          <Palette className="size-3.5" />
          <span>Widget</span>
        </Button>
      )}
      {isVisualizerActive && showResetButton && (
        <Button
          onClick={onResetLayout}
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
  )
}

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

  const handleObjectSelect = (objectId: string) => {
    setSelectedObjectId(objectId)
    setSearchTerm('')
    setShowAutocomplete(false)
    if (workspaceMode !== 'visualizer') {
      setWorkspaceMode('visualizer')
    }
  }

  const widgetUrl = useMemo(() => {
    if (!appId) return null
    return taskId ? `/widget/app/${appId}/${taskId}` : `/widget/app/${appId}`
  }, [appId, taskId])

  return (
    <header className="v3-chrome border-border border-b bg-card">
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

        {reportV2 && (
          <WorkspaceModeSwitcher
            workspaceMode={workspaceMode}
            onSelect={setWorkspaceMode}
          />
        )}

        {isVisualizerActive && hasVisualizerData && (
          <HeaderObjectSearch
            attestationData={attestationData}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            showAutocomplete={showAutocomplete}
            setShowAutocomplete={setShowAutocomplete}
            onSelectObject={handleObjectSelect}
          />
        )}

        <HeaderRightControls
          isClient={isClient}
          isVisualizerActive={isVisualizerActive}
          showModeSwitch={showModeSwitch}
          showResetButton={showResetButton}
          compactMode={compactMode}
          widgetUrl={widgetUrl}
          onModeSwitch={() =>
            setCompactMode(compactMode === 'report' ? 'nodes' : 'report')
          }
          onOpenWidget={() => setShowWidgetModal(true)}
          onResetLayout={resetLayout}
        />
      </div>

      {reportV2 && (
        <div className="flex items-center border-border border-t bg-muted/30 px-3 py-1.5 md:hidden">
          <WorkspaceModeSwitcher
            workspaceMode={workspaceMode}
            onSelect={setWorkspaceMode}
            mobile
          />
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

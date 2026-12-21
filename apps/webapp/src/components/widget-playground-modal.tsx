'use client'

import {Check, Copy, ExternalLink} from 'lucide-react'
import {useState, useSyncExternalStore} from 'react'

import {useAttestationData} from '@/components/attestation-data-context'
import {Button} from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {Separator} from '@/components/ui/separator'
import {Switch} from '@/components/ui/switch'
import CompactReportWidget, {
  type CompactReportWidgetConfig,
} from '@/components/visualization/compact-report-widget'
import {copyToClipboard} from '@/lib/utils'

interface WidgetPlaygroundModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  widgetUrl: string
  appId?: string | null
  taskId?: string | null
}

type WidgetConfig = Omit<
  Required<CompactReportWidgetConfig>,
  'appId' | 'taskId' | 'showTrustCenterButton'
> & {
  appId?: string
  taskId?: string
  showTrustCenterButton?: boolean
}

const defaultConfig: WidgetConfig = {
  showAttributes: true,
  defaultExpanded: false,
  showSectionContent: true,
  darkMode: false,
  embedded: false,
  appId: undefined,
  taskId: undefined,
  showTrustCenterButton: true,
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

const SECTION_TOGGLES: Array<{
  id: string
  key: keyof WidgetConfig['sections']
  shortKey: string
  label: string
}> = [
  {id: 'section-hardware', key: 'hardware', shortKey: 'hw', label: 'TEE Hardware'},
  {id: 'section-source', key: 'sourceCode', shortKey: 'sc', label: 'Source Code'},
  {id: 'section-network', key: 'zeroTrust', shortKey: 'zt', label: 'Network Encryption'},
  {id: 'section-os', key: 'os', shortKey: 'os', label: 'Operating System'},
  {id: 'section-authority', key: 'authority', shortKey: 'au', label: 'Root-of-Trust'},
]

const emptySubscribe = () => () => {}
const getOriginSnapshot = () => window.location.origin
const getOriginServerSnapshot = () => ''

function buildOptimizedConfigParam(config: WidgetConfig): string {
  const optimized: Record<string, number | string> = {}
  if (!config.showAttributes) optimized.a = 0
  if (config.defaultExpanded) optimized.e = 1
  if (!config.showSectionContent) optimized.c = 0
  if (config.darkMode) optimized.t = 1
  if (!config.showBranding) optimized.b = 0
  if (!config.showAppInfo) optimized.i = 0

  const disabledSections = SECTION_TOGGLES.filter(
    (s) => !config.sections[s.key],
  ).map((s) => s.shortKey)
  if (disabledSections.length > 0) {
    optimized.d = disabledSections.join(',')
  }

  return Object.keys(optimized).length > 0
    ? `?config=${encodeURIComponent(JSON.stringify(optimized))}`
    : ''
}

function ConfigToggleRow({
  id,
  label,
  checked,
  disabled = false,
  onCheckedChange,
}: {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between">
      <Label
        htmlFor={id}
        className={`text-sm ${disabled ? 'opacity-50' : ''}`}
      >
        {label}
      </Label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
      />
    </div>
  )
}

function WidgetConfigPanel({
  config,
  onUpdateConfig,
  onUpdateSection,
  onReset,
}: {
  config: WidgetConfig
  onUpdateConfig: (
    key: keyof Omit<WidgetConfig, 'sections'>,
    value: boolean,
  ) => void
  onUpdateSection: (
    section: keyof WidgetConfig['sections'],
    value: boolean,
  ) => void
  onReset: () => void
}) {
  return (
    <div className="space-y-4 overflow-y-auto pr-2">
      <p className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
        Widget configuration
      </p>

      <div className="space-y-3">
        <h4 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
          Theme
        </h4>
        <ConfigToggleRow
          id="dark-mode"
          label="Dark Mode"
          checked={config.darkMode}
          onCheckedChange={(checked) => onUpdateConfig('darkMode', checked)}
        />
      </div>

      <Separator />

      <div className="space-y-3">
        <h4 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
          Header Components
        </h4>
        <ConfigToggleRow
          id="show-app-info"
          label="Show App Info"
          checked={config.showAppInfo}
          onCheckedChange={(checked) => {
            onUpdateConfig('showAppInfo', checked)
            if (!checked && config.showAttributes) {
              onUpdateConfig('showAttributes', false)
            }
          }}
        />
        <ConfigToggleRow
          id="show-attributes"
          label="Show Attributes"
          checked={config.showAttributes}
          disabled={!config.showAppInfo}
          onCheckedChange={(checked) =>
            onUpdateConfig('showAttributes', checked)
          }
        />
        <ConfigToggleRow
          id="show-branding"
          label="Show Phala Branding"
          checked={config.showBranding}
          onCheckedChange={(checked) => onUpdateConfig('showBranding', checked)}
        />
        <ConfigToggleRow
          id="show-trust-center-button"
          label="View in Trust Center Button"
          checked={Boolean(config.showTrustCenterButton)}
          onCheckedChange={(checked) =>
            onUpdateConfig('showTrustCenterButton', checked)
          }
        />
      </div>

      <Separator />

      <div className="space-y-3">
        <h4 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
          Trust Sections
        </h4>
        {SECTION_TOGGLES.map((section) => (
          <ConfigToggleRow
            key={section.id}
            id={section.id}
            label={section.label}
            checked={Boolean(config.sections[section.key])}
            onCheckedChange={(checked) => onUpdateSection(section.key, checked)}
          />
        ))}
      </div>

      <Separator />

      <div className="space-y-3">
        <h4 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
          Card Display
        </h4>
        <ConfigToggleRow
          id="show-section-content"
          label="Show Card Details"
          checked={config.showSectionContent}
          onCheckedChange={(checked) => {
            onUpdateConfig('showSectionContent', checked)
            if (!checked && config.defaultExpanded) {
              onUpdateConfig('defaultExpanded', false)
            }
          }}
        />
        <ConfigToggleRow
          id="default-expanded"
          label="Default Expand Cards"
          checked={config.defaultExpanded}
          disabled={!config.showSectionContent}
          onCheckedChange={(checked) =>
            onUpdateConfig('defaultExpanded', checked)
          }
        />
      </div>

      <Separator />

      <div className="space-y-3">
        <Button
          variant="outline"
          className="w-full rounded-[4px]"
          onClick={onReset}
        >
          Reset to default
        </Button>
      </div>
    </div>
  )
}

function WidgetEmbedFooter({embedCode}: {embedCode: string}) {
  const [copiedEmbed, setCopiedEmbed] = useState(false)

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-2">
        <Label className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
          Embed code
        </Label>
        <Button
          size="sm"
          variant="outline"
          aria-label={copiedEmbed ? 'Copied embed code' : 'Copy embed code'}
          className="h-7 gap-1.5 rounded-[4px] px-2.5 text-xs"
          onClick={async () => {
            const ok = await copyToClipboard(embedCode)
            if (ok) {
              setCopiedEmbed(true)
              setTimeout(() => setCopiedEmbed(false), 1800)
            }
          }}
        >
          {copiedEmbed ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </Button>
      </div>
      <pre className="mt-2 max-h-24 overflow-x-auto rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] p-3 font-mono text-xs text-white/85">
        <code>{embedCode}</code>
      </pre>
    </div>
  )
}

export default function WidgetPlaygroundModal({
  open,
  onOpenChange,
  widgetUrl,
  appId,
  taskId,
}: WidgetPlaygroundModalProps) {
  const [config, setConfig] = useState<WidgetConfig>({
    ...defaultConfig,
    appId: appId || undefined,
    taskId: taskId || undefined,
  })
  const {attestationData, reportV2, loading} = useAttestationData()
  const origin = useSyncExternalStore(
    emptySubscribe,
    getOriginSnapshot,
    getOriginServerSnapshot,
  )

  const hasReportData =
    Boolean(reportV2) || (attestationData && attestationData.length > 0)

  const updateConfig = (
    key: keyof Omit<WidgetConfig, 'sections'>,
    value: boolean,
  ) => {
    setConfig((prev) => ({...prev, [key]: value}))
  }

  const updateSection = (
    section: keyof WidgetConfig['sections'],
    value: boolean,
  ) => {
    setConfig((prev) => ({
      ...prev,
      sections: {...prev.sections, [section]: value},
    }))
  }

  const configParam = buildOptimizedConfigParam(config)
  const embedCode = `<iframe src="${origin}${widgetUrl}${configParam}" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" width="100%" height="800" frameborder="0"></iframe>`
  const demoUrl = `${widgetUrl}/demo${configParam}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[4px] sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl leading-tight">
            Widget Playground
          </DialogTitle>
          <DialogDescription>
            Customize the report widget and preview it in real-time
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-6 lg:grid-cols-3">
          <WidgetConfigPanel
            config={config}
            onUpdateConfig={updateConfig}
            onUpdateSection={updateSection}
            onReset={() =>
              setConfig({
                ...defaultConfig,
                appId: appId || undefined,
                taskId: taskId || undefined,
              })
            }
          />

          <div className="flex min-h-0 flex-col lg:col-span-2">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
                  Widget preview
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Live preview of your customized report widget
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5 rounded-[4px]"
                asChild
              >
                <a href={demoUrl} target="_blank" rel="noopener noreferrer">
                  Preview in App
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>

            <Separator className="mb-4" />

            <div
              className={`${config.darkMode ? 'dark' : ''} min-h-0 flex-1 overflow-y-auto`}
            >
              <div className="flex-1 overflow-auto rounded-[4px]">
                {!loading && hasReportData ? (
                  <CompactReportWidget config={config} />
                ) : (
                  <div className="p-8 text-center text-muted-foreground">
                    <p>Loading attestation data...</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <WidgetEmbedFooter embedCode={embedCode} />
      </DialogContent>
    </Dialog>
  )
}

'use client'

import {Check, ChevronDown, Copy, ShieldCheck} from 'lucide-react'
import type React from 'react'
import {useState} from 'react'

import {useAttestationData} from '@/components/attestation-data-context'
import type {DataObjectId} from '@/data/schema'
import {cn, copyToClipboard} from '@/lib/utils'

import {
  collectReportItemFields,
  getCardTheme,
  getVendorIconSrc,
  shouldShowItaCertifiedBadge,
} from './report-item-theme'

const ItaCertifiedBadge: React.FC = () => (
  <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary/40 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[.14em] text-primary-700 dark:text-primary">
    <ShieldCheck className="h-3.5 w-3.5" />
    ITA Certified
  </span>
)

export interface ReportItemField {
  objectId: DataObjectId
  field: string
  label?: string
  copyable?: boolean
  isJson?: boolean
  isCode?: boolean
  truncate?: boolean
}

export interface ReportItemLink {
  text: string
  url: string
  isAction?: boolean
  urlWithQuote?: boolean
}

export interface CurlRequest {
  method: string
  url: string
  headers: Record<string, string>
  bodyFields: string[]
}

export interface ReportItem {
  id: string
  title: string
  vendorTitle?: string
  intro: string
  links?: ReportItemLink[]
  vendorIcon?: string
  fields?: ReportItemField[]
  curlRequest?: CurlRequest
}

// Copy button component
const CopyButton: React.FC<{
  value: string
  className?: string
}> = ({value, className}) => {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      console.error('Failed to copy')
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={cn(
        'inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-border bg-muted/50 hover:bg-muted transition-colors',
        className,
      )}
    >
      <Copy className="h-3 w-3" />
      <span>{copied ? 'Copied!' : 'Copy'}</span>
    </button>
  )
}

// Helper to format JSON value for display
const formatJsonValue = (value: string): string => {
  try {
    // Try to parse and re-stringify with formatting
    const parsed = JSON.parse(value)
    return JSON.stringify(parsed, null, 2)
  } catch {
    // If it's not valid JSON, return as-is
    return value
  }
}

// Copyable field component with copy button inside value area (bottom-right)
const CopyableField: React.FC<{
  label: string
  value: string
  isJson?: boolean
  isCode?: boolean
  truncate?: boolean
}> = ({label, value, isJson, isCode, truncate}) => {
  // Format JSON values with proper indentation
  // For isCode, also try to format if it looks like JSON
  const displayValue = isJson || isCode ? formatJsonValue(value) : value

  const truncatedValue =
    truncate && displayValue.length > 100
      ? `${displayValue.slice(0, 100)}...`
      : displayValue

  // For code blocks or JSON, show formatted with scroll and max height limit
  if (isCode || isJson) {
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
            {label}
          </p>
          <CopyButton value={displayValue} />
        </div>
        <div className="rounded-[4px] border border-base-800 bg-base-950 text-base-100">
          <div className="max-h-24 overflow-auto px-2.5 py-2">
            <pre className="whitespace-pre-wrap break-all font-mono text-xs">
              {displayValue}
            </pre>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
          {label}
        </p>
        <CopyButton value={displayValue} />
      </div>
      <div className="rounded-[4px] border border-base-800 bg-base-950 px-2.5 py-2 text-base-100">
        <p
          className={cn(
            'break-all font-mono text-xs',
            truncate && 'line-clamp-4',
          )}
        >
          {truncatedValue}
        </p>
      </div>
    </div>
  )
}

// CURL request display component with copy button inside (bottom-right)
const CurlRequestDisplay: React.FC<{
  curlRequest: CurlRequest
  fieldValues: Record<string, unknown>
}> = ({curlRequest, fieldValues}) => {
  const buildCurlCommand = () => {
    const headerLines = Object.entries(curlRequest.headers)
      .map(([key, value]) => `     --header '${key}: ${value}'`)
      .join(' \\\n')

    const bodyObject: Record<string, unknown> = {}
    for (const fieldName of curlRequest.bodyFields) {
      if (fieldValues[fieldName] !== undefined) {
        bodyObject[fieldName] = fieldValues[fieldName]
      }
    }

    const bodyJson = JSON.stringify(bodyObject)

    return `curl --request ${curlRequest.method} \\
     --url ${curlRequest.url} \\
${headerLines} \\
     --data '${bodyJson}'`
  }

  const curlCommand = buildCurlCommand()

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
          CURL Request
        </p>
        <CopyButton value={curlCommand} />
      </div>
      <div className="rounded-[4px] border border-base-800 bg-base-950 text-base-100">
        <div className="max-h-24 overflow-auto px-2.5 py-2">
          <pre className="whitespace-pre-wrap break-all font-mono text-xs">
            {curlCommand}
          </pre>
        </div>
      </div>
    </div>
  )
}

// Link component with unified styling (no icon)
const ReportLink: React.FC<{
  link: ReportItemLink
  quoteValue?: string
}> = ({link, quoteValue}) => {
  let finalUrl = link.url
  if (link.urlWithQuote && quoteValue) {
    finalUrl = `${link.url}?quote=${encodeURIComponent(quoteValue)}`
  }

  return (
    <a
      href={finalUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-phala-blue-300 hover:text-foreground hover:underline transition-colors"
      onClick={(e) => e.stopPropagation()}
    >
      {link.text}
    </a>
  )
}

// Card header with vendor icon and title
const CardHeader: React.FC<{
  item: ReportItem
  showChevron?: boolean
  isExpanded?: boolean
}> = ({item, showChevron, isExpanded}) => {
  const {attestationData} = useAttestationData()
  const icons = item.vendorIcon ? getVendorIconSrc(item.vendorIcon) : null
  const showItaBadge = shouldShowItaCertifiedBadge(item.id, attestationData)

  return (
    <div className="flex min-w-0 items-center gap-2">
      <h4 className="min-w-0 flex-1 truncate font-medium text-sm">
        {item.title}
      </h4>
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {icons && (
          <>
            <img
              src={icons.light}
              alt="Vendor"
              className="block h-5 max-w-[72px] object-contain dark:hidden"
            />
            <img
              src={icons.dark}
              alt="Vendor"
              className="hidden h-5 max-w-[72px] object-contain dark:block"
            />
          </>
        )}
        {showItaBadge && <ItaCertifiedBadge />}
        {showChevron && (
          <ChevronDown
            className={cn(
              'h-4 w-4 text-muted-foreground transition-transform duration-200',
              isExpanded && 'rotate-180',
            )}
          />
        )}
      </div>
    </div>
  )
}

const ReportItemFieldRow: React.FC<{
  field: ReportItemField
  value: unknown
}> = ({field, value}) => {
  if (value === undefined || value === null || value === 'N/A') {
    return null
  }
  const valueString =
    typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)

  if (field.copyable) {
    return (
      <CopyableField
        label={field.label ?? field.field}
        value={valueString}
        isJson={field.isJson}
        isCode={field.isCode}
        truncate={field.truncate}
      />
    )
  }

  return (
    <div className="space-y-1">
      <p className="block font-mono text-[10px] uppercase tracking-[.14em] text-muted-foreground">
        {field.label ?? field.field}
      </p>
      <div className="rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-white/85">
        {valueString.startsWith('https://') ? (
          <a
            href={valueString}
            target="_blank"
            rel="noopener noreferrer"
            className="block break-all text-xs text-phala-blue-300 underline transition-colors hover:text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {valueString}
          </a>
        ) : (
          <p className="line-clamp-3 break-all text-xs">{valueString}</p>
        )}
      </div>
    </div>
  )
}

const ReportItemBodySections: React.FC<{
  item: ReportItem
  compactSpacing?: boolean
}> = ({item, compactSpacing = false}) => {
  const {attestationData} = useAttestationData()
  const {fieldValues, quoteValue} = collectReportItemFields(
    item.fields,
    attestationData,
  )

  return (
    <div className={compactSpacing ? 'space-y-2 px-3 py-2' : 'pt-2 space-y-3'}>
      <p className="text-xs italic leading-relaxed text-foreground/60">
        {item.intro}
      </p>

      {item.links && item.links.length > 0 && (
        <div className="flex flex-col items-start gap-1">
          {item.links.map((link) => (
            <ReportLink
              key={`${item.id}-${link.text}-${link.url}`}
              link={link}
              quoteValue={quoteValue}
            />
          ))}
        </div>
      )}

      {item.fields && item.fields.length > 0 && (
        <div className={compactSpacing ? 'space-y-2' : 'pt-1 space-y-3'}>
          {item.fields.map((field) => (
            <ReportItemFieldRow
              key={`${field.objectId}-${field.field}`}
              field={field}
              value={fieldValues[field.field]}
            />
          ))}
        </div>
      )}

      {item.curlRequest && (
        <CurlRequestDisplay
          curlRequest={item.curlRequest}
          fieldValues={fieldValues}
        />
      )}
    </div>
  )
}

export const ReportItemContent: React.FC<{item: ReportItem}> = ({item}) => {
  const {attestationData} = useAttestationData()
  const icons = item.vendorIcon ? getVendorIconSrc(item.vendorIcon) : null
  const showItaBadge = shouldShowItaCertifiedBadge(item.id, attestationData)
  const theme = getCardTheme(item)

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          'dark flex min-w-0 items-center gap-2 border-b border-black/10 px-3 py-2',
          theme.title,
        )}
      >
        <h4 className="min-w-0 flex-1 truncate font-medium text-sm">
          {item.title}
        </h4>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          {icons && (
            <>
              <img
                src={icons.light}
                alt="Vendor"
                className="block h-5 max-w-[72px] object-contain dark:hidden"
              />
              <img
                src={icons.dark}
                alt="Vendor"
                className="hidden h-5 max-w-[72px] object-contain dark:block"
              />
            </>
          )}
          {showItaBadge && <ItaCertifiedBadge />}
        </div>
      </div>

      <ReportItemBodySections item={item} compactSpacing />
    </div>
  )
}

const VerificationEyebrow: React.FC<{title: string}> = ({title}) => (
  <div className="relative z-10 -mb-px flex justify-end">
    <div className="inline-flex w-fit items-center gap-1.5 rounded-t-[6px] border border-b-0 border-black/15 bg-card px-2.5 py-1.5">
      <span className="inline-flex size-3.5 items-center justify-center rounded-[2px] bg-emerald-100">
        <Check className="size-2.5 text-emerald-700" strokeWidth={3} />
      </span>
      <span className="font-mono text-[10px] uppercase tracking-[.14em] text-emerald-800">
        {title}
      </span>
    </div>
  </div>
)

const CollapsibleReportCard: React.FC<{
  item: ReportItem
  defaultExpanded: boolean
  showContent: boolean
  sectionTitle?: string
}> = ({item, defaultExpanded, showContent, sectionTitle}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded)
  const [syncedDefault, setSyncedDefault] = useState(defaultExpanded)

  if (defaultExpanded !== syncedDefault) {
    setSyncedDefault(defaultExpanded)
    setIsExpanded(defaultExpanded)
  }

  const theme = getCardTheme(item)
  return (
    <div>
      {sectionTitle && <VerificationEyebrow title={sectionTitle} />}
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-[4px] border text-left transition-colors duration-200 hover:border-muted-foreground/30',
          theme.card,
        )}
      >
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => {
            if (showContent) setIsExpanded((prev) => !prev)
          }}
          className={cn(
            'dark block w-full cursor-pointer border-b border-black/10 px-3 py-2 text-left',
            theme.title,
          )}
        >
          <CardHeader
            item={item}
            showChevron={showContent}
            isExpanded={isExpanded}
          />
        </button>
        {showContent && isExpanded && (
          <div className="p-3">
            <ReportItemBodySections item={item} />
          </div>
        )}
      </div>
    </div>
  )
}

export const ReportItemCard: React.FC<{
  item: ReportItem
  collapsible?: boolean
  defaultExpanded?: boolean
  showContent?: boolean
  selectable?: boolean
  sectionTitle?: string
}> = ({
  item,
  collapsible = false,
  defaultExpanded = false,
  showContent = true,
  selectable = false,
  sectionTitle,
}) => {
  const {selectedObjectId, setSelectedObjectId} = useAttestationData()

  if (collapsible) {
    return (
      <CollapsibleReportCard
        item={item}
        defaultExpanded={defaultExpanded}
        showContent={showContent}
        sectionTitle={sectionTitle}
      />
    )
  }

  const isSelected = selectable && selectedObjectId === item.id
  const theme = getCardTheme(item)
  const borderClass = isSelected
    ? 'border-primary shadow-[0_0_0_1px_var(--primary)]'
    : selectable
      ? 'border-border hover:border-foreground/40'
      : 'border-border'

  return (
    <div>
      {sectionTitle && <VerificationEyebrow title={sectionTitle} />}
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-[4px] border text-left transition-colors duration-200',
          theme.card,
          borderClass,
        )}
      >
        {selectable && (
          <button
            type="button"
            aria-pressed={isSelected}
            aria-label={`Inspect ${item.title}`}
            onClick={(e) => {
              e.stopPropagation()
              setSelectedObjectId(isSelected ? null : item.id)
            }}
            className="absolute inset-0 z-0 cursor-pointer rounded-[4px] focus-visible:outline-2 focus-visible:outline-primary"
          />
        )}
        <div
          className={
            selectable
              ? 'relative z-10 pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto'
              : undefined
          }
        >
          <ReportItemContent item={item} />
        </div>
      </div>
    </div>
  )
}

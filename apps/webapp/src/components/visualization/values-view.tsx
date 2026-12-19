import hljs from 'highlight.js'
import {HelpCircle} from 'lucide-react'
import React from 'react'
import {parse as parseYaml} from 'yaml'
import 'highlight.js/styles/github-dark.css'

import {useAttestationData} from '@/components/attestation-data-context'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {getCalcFuncDescription} from '@/data/calcfunc-documentation'
import {getFieldDescription} from '@/data/field-documentation'
import type {Data} from '@/data/schema'

type AttestationObject = Data[number]

interface MeasuredByRow {
  sourceObjectId: string
  sourceObjectName: string
  sourceField: string
  targetField: string
  isCalculation: boolean
}

interface MeasurementRow {
  sourceField: string
  targetObjectId: string
  targetObjectName: string
  targetField: string
  isCalculation: boolean
}

function getValueType(value: unknown) {
  if (typeof value === 'string') {
    if (/^[a-fA-F0-9]+$/i.test(value.replace(/^0x/, ''))) {
      return {type: 'hash', color: 'text-muted-foreground'}
    }
    if (value.startsWith('http://') || value.startsWith('https://')) {
      return {
        type: 'url',
        color: 'text-phala-blue-500 dark:text-phala-blue-300',
      }
    }
    const trimmed = value.trim()
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        JSON.parse(value)
        return {
          type: 'json',
          color: 'text-phala-blue-500 dark:text-phala-blue-300',
        }
      } catch {
        // Not valid JSON
      }
    }
    if (
      value.includes(':') &&
      (value.includes('-') ||
        value.includes('version:') ||
        value.includes('name:'))
    ) {
      try {
        parseYaml(value)
        return {
          type: 'yaml',
          color: 'text-phala-blue-500 dark:text-phala-blue-300',
        }
      } catch {
        // Not valid YAML
      }
    }
    return {type: 'string', color: 'text-foreground'}
  }
  if (Array.isArray(value)) {
    return {
      type: 'json',
      color: 'text-phala-blue-500 dark:text-phala-blue-300',
    }
  }
  return {type: 'string', color: 'text-foreground'}
}

function formatValueForDialog(value: unknown, type: string) {
  if (type === 'json') {
    let jsonString: string
    if (Array.isArray(value)) {
      jsonString = JSON.stringify(value, null, 2)
    } else if (typeof value === 'string') {
      try {
        jsonString = JSON.stringify(JSON.parse(value), null, 2)
      } catch {
        return value
      }
    } else {
      jsonString = JSON.stringify(value, null, 2)
    }
    return hljs.highlight(jsonString, {language: 'json'}).value
  }
  if (type === 'yaml') {
    return hljs.highlight(String(value), {language: 'yaml'}).value
  }
  return String(value)
}

function calcMeasuredByRowSpans(rows: MeasuredByRow[]) {
  const selectedObjectRowSpans = Array<number>(rows.length).fill(0)
  const fieldRowSpans = Array<number>(rows.length).fill(0)
  const targetRowSpans = Array<number>(rows.length).fill(0)
  let i = 0
  while (i < rows.length) {
    let j = i + 1
    while (j < rows.length && rows[j].sourceObjectId === rows[i].sourceObjectId)
      j++
    selectedObjectRowSpans[i] = j - i
    let k = i
    while (k < j) {
      let l = k + 1
      while (l < j && rows[l].sourceField === rows[k].sourceField) l++
      fieldRowSpans[k] = l - k
      k = l
    }
    let m = i
    while (m < j) {
      let n = m + 1
      while (n < j && rows[n].targetField === rows[m].targetField) n++
      targetRowSpans[m] = n - m
      m = n
    }
    i = j
  }
  return {selectedObjectRowSpans, fieldRowSpans, targetRowSpans}
}

function calcMeasurementsRowSpans(rows: MeasurementRow[]) {
  const sourceFieldRowSpans = Array<number>(rows.length).fill(0)
  const selectedObjectRowSpans = Array<number>(rows.length).fill(0)
  let i = 0
  while (i < rows.length) {
    let j = i + 1
    while (j < rows.length && rows[j].sourceField === rows[i].sourceField) j++
    sourceFieldRowSpans[i] = j - i
    let k = i
    while (k < j) {
      let l = k + 1
      while (l < j && rows[l].targetObjectId === rows[k].targetObjectId) l++
      selectedObjectRowSpans[k] = l - k
      k = l
    }
    i = j
  }
  return {sourceFieldRowSpans, selectedObjectRowSpans}
}

function ValuesFieldsSection({
  displayObject,
  onExpandField,
}: {
  displayObject: AttestationObject
  onExpandField: (field: {key: string; value: unknown}) => void
}) {
  return (
    <div className="mt-4 px-3">
      <h3 className="mb-2 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
        Fields
      </h3>
      <div className="space-y-3">
        {Object.entries(displayObject.fields).map(([key, value]) => {
          const strValue =
            typeof value === 'object' && value !== null
              ? JSON.stringify(value, null, 2)
              : String(value)
          const valueType = getValueType(value)
          const fieldDescription = getFieldDescription(displayObject.id, key)

          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center gap-1">
                <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                  {key}
                </div>
                {fieldDescription && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <HelpCircle className="h-3 w-3 text-muted-foreground" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs">
                      <p className="text-xs">{fieldDescription}</p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
              {value === null || value === undefined || value === '' ? (
                <button
                  type="button"
                  className="block w-full cursor-pointer rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-left font-mono text-xs text-white/85 transition-colors hover:border-white/20"
                  onClick={() => onExpandField({key, value})}
                >
                  <span className="italic text-white/40">&lt;empty&gt;</span>
                </button>
              ) : valueType.type === 'url' ? (
                <a
                  href={strValue}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full break-all rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-left font-mono text-xs text-phala-blue-300 underline transition-colors hover:border-white/20 hover:text-white"
                >
                  {strValue}
                </a>
              ) : (
                <button
                  type="button"
                  className="block w-full cursor-pointer rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-left font-mono text-xs text-white/85 transition-colors hover:border-white/20"
                  onClick={() => onExpandField({key, value})}
                >
                  <div className="line-clamp-3 break-all">{strValue}</div>
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ValuesCalculationsSection({
  calculations,
}: {
  calculations: NonNullable<AttestationObject['calculations']>
}) {
  if (calculations.length === 0) return null
  return (
    <div className="mt-4 px-3">
      <h3 className="mb-2 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
        Calculations
      </h3>
      <div className="space-y-3">
        {calculations.map((calc) => {
          const calcFuncDescription = getCalcFuncDescription(calc.calcFunc)
          const calcKey = `calc-${calc.calcFunc}-${calc.inputs.join(',')}-${calc.outputs.join(',')}`
          return (
            <div key={calcKey} className="space-y-1">
              <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                {calc.outputs.join(', ')}
              </div>
              <div className="space-y-1 rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 font-mono text-xs text-white/85">
                <div>
                  <span className="text-white/45">Inputs: </span>
                  <span>{calc.inputs.join(', ')}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="text-white/45">Function: </span>
                  <span>{calc.calcFunc}</span>
                  {calcFuncDescription && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <HelpCircle className="h-3 w-3 text-white/50" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p className="text-xs">{calcFuncDescription}</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ValuesMeasuredByTable({
  rows,
  onSelectObject,
}: {
  rows: MeasuredByRow[]
  onSelectObject: (id: string) => void
}) {
  if (rows.length === 0) return null
  const {selectedObjectRowSpans, fieldRowSpans, targetRowSpans} =
    calcMeasuredByRowSpans(rows)

  return (
    <div className="mt-4">
      <h3 className="mb-2 px-3 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
        Measured By
      </h3>
      <div className="overflow-x-auto border-t border-b">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/60">
              <th className="px-2 py-1.5 text-left font-medium">Source</th>
              <th className="px-2 py-1.5 text-left font-medium" />
              <th className="px-2 py-1.5 text-left font-medium">Target</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`measured-by-${row.sourceObjectId}-${row.sourceField}-${row.targetField}`}
                className="border-t"
              >
                {selectedObjectRowSpans[index] > 0 && (
                  <td
                    className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                    rowSpan={selectedObjectRowSpans[index]}
                  >
                    <button
                      type="button"
                      className="text-left text-phala-blue-500 underline hover:text-foreground dark:text-phala-blue-300"
                      onClick={() => onSelectObject(row.sourceObjectId)}
                    >
                      {row.sourceObjectName}
                    </button>
                  </td>
                )}
                {fieldRowSpans[index] > 0 && (
                  <td
                    className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                    rowSpan={fieldRowSpans[index]}
                  >
                    <span>{row.sourceField}</span>
                  </td>
                )}
                {targetRowSpans[index] > 0 && (
                  <td
                    className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                    rowSpan={targetRowSpans[index]}
                  >
                    <span>{row.targetField}</span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function ValuesMeasurementsTable({
  rows,
  onSelectObject,
}: {
  rows: MeasurementRow[]
  onSelectObject: (id: string) => void
}) {
  if (rows.length === 0) return null
  const {sourceFieldRowSpans, selectedObjectRowSpans} =
    calcMeasurementsRowSpans(rows)

  return (
    <div className="mt-4">
      <h3 className="mb-2 px-3 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
        Measurements
      </h3>
      <div className="overflow-x-auto border-t border-b">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/60">
              <th className="px-2 py-1.5 text-left font-medium">Self Field</th>
              <th className="px-2 py-1.5 text-left font-medium">Target</th>
              <th className="px-2 py-1.5 text-left font-medium">Field</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={`measurement-${row.targetObjectId}-${row.sourceField}-${row.targetField}`}
                className="border-t"
              >
                <td className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]">
                  <span>{row.targetField}</span>
                </td>
                {selectedObjectRowSpans[index] > 0 && (
                  <td
                    className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                    rowSpan={selectedObjectRowSpans[index]}
                  >
                    <button
                      type="button"
                      className="text-left text-phala-blue-500 underline hover:text-foreground dark:text-phala-blue-300"
                      onClick={() => onSelectObject(row.targetObjectId)}
                    >
                      {row.targetObjectName}
                    </button>
                  </td>
                )}
                {sourceFieldRowSpans[index] > 0 && (
                  <td
                    className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                    rowSpan={sourceFieldRowSpans[index]}
                  >
                    <span>{row.sourceField}</span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const ValuesView: React.FC = () => {
  const {selectedObject, setSelectedObjectId, attestationData, appProfile} =
    useAttestationData()
  const [expandedField, setExpandedField] = React.useState<{
    key: string
    value: unknown
  } | null>(null)
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)

  const displayObject = React.useMemo(() => {
    if (selectedObject) return selectedObject
    return attestationData.find((o) => o.id === 'app-cpu') ?? null
  }, [selectedObject, attestationData])

  const objectById = React.useMemo(
    () => new Map(attestationData.map((o) => [o.id, o])),
    [attestationData],
  )

  const measuredByRows = React.useMemo<MeasuredByRow[]>(() => {
    if (!displayObject?.measuredBy) return []
    return displayObject.measuredBy
      .flatMap((ref) => {
        const sourceObj = objectById.get(ref.objectId)
        if (!sourceObj) return []
        return [
          {
            sourceObjectId: ref.objectId,
            sourceObjectName: sourceObj.name || '-',
            sourceField: ref.fieldName || ref.calcOutputName || '-',
            targetField: ref.selfFieldName || ref.selfCalcOutputName || '-',
            isCalculation: Boolean(ref.calcOutputName || ref.selfCalcOutputName),
          },
        ]
      })
      .sort((a, b) =>
        a.sourceObjectName !== b.sourceObjectName
          ? a.sourceObjectName.localeCompare(b.sourceObjectName)
          : a.sourceField.localeCompare(b.sourceField),
      )
  }, [displayObject, objectById])

  const measurementsRows = React.useMemo<MeasurementRow[]>(() => {
    if (!displayObject) return []
    const rows: MeasurementRow[] = []
    for (const obj of attestationData) {
      if (!obj.measuredBy) continue
      for (const ref of obj.measuredBy) {
        if (ref.objectId !== displayObject.id) continue
        rows.push({
          sourceField: ref.selfFieldName || ref.selfCalcOutputName || '-',
          targetObjectId: obj.id,
          targetObjectName: obj.name || '-',
          targetField: ref.fieldName || ref.calcOutputName || '-',
          isCalculation: Boolean(ref.calcOutputName || ref.selfCalcOutputName),
        })
      }
    }
    return rows.sort((a, b) => {
      if (a.sourceField !== b.sourceField) {
        return a.sourceField.localeCompare(b.sourceField)
      }
      if (a.targetObjectName !== b.targetObjectName) {
        return a.targetObjectName.localeCompare(b.targetObjectName)
      }
      return a.targetField.localeCompare(b.targetField)
    })
  }, [displayObject, attestationData])

  if (!displayObject) {
    return (
      <div className="p-3 text-center text-xs text-muted-foreground">
        No attestation data available.
      </div>
    )
  }

  const description =
    displayObject.id === 'app-main'
      ? appProfile?.description
      : displayObject.description

  return (
    <div className="pb-6 text-xs">
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="!max-w-3xl max-h-[90vh] w-full">
          <DialogHeader>
            <DialogTitle className="text-sm">{expandedField?.key}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[75vh] overflow-auto whitespace-pre-wrap break-all rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] p-3 font-mono text-xs text-white/85">
            {expandedField && (
              <pre
                className="hljs !bg-transparent"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: highlighted code HTML from highlight.js
                dangerouslySetInnerHTML={{
                  __html: formatValueForDialog(
                    expandedField.value,
                    getValueType(expandedField.value).type,
                  ),
                }}
              />
            )}
          </div>
        </DialogContent>
      </Dialog>

      <div className="border-b border-border px-3 pt-3 pb-4">
        {displayObject.kind && (
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[.14em] text-muted-foreground">
            {displayObject.kind}
          </p>
        )}
        <h2 className="font-display text-xl leading-tight text-foreground">
          {displayObject.name}
        </h2>
        {description && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>

      <ValuesFieldsSection
        displayObject={displayObject}
        onExpandField={(field) => {
          setExpandedField(field)
          setIsDialogOpen(true)
        }}
      />

      {displayObject.calculations && (
        <ValuesCalculationsSection calculations={displayObject.calculations} />
      )}

      <ValuesMeasuredByTable
        rows={measuredByRows}
        onSelectObject={setSelectedObjectId}
      />

      <ValuesMeasurementsTable
        rows={measurementsRows}
        onSelectObject={setSelectedObjectId}
      />
    </div>
  )
}

export default ValuesView

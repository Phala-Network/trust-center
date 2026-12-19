import {HelpCircle} from 'lucide-react'
import React from 'react'
import {parse as parseYaml} from 'yaml'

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
import 'highlight.js/styles/github-dark.css'
import hljs from 'highlight.js'

const ValuesView: React.FC = () => {
  const {selectedObject, setSelectedObjectId, attestationData, appProfile} =
    useAttestationData()
  const [expandedField, setExpandedField] = React.useState<{
    key: string
    value: unknown
  } | null>(null)
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)

  // Default to app-cpu when no object is selected
  const displayObject = React.useMemo(() => {
    if (selectedObject) return selectedObject
    return attestationData.find((o) => o.id === 'app-cpu') ?? null
  }, [selectedObject, attestationData])

  // Format value for display in dialog
  const formatValueForDialog = (value: unknown, type: string) => {
    if (type === 'json') {
      let jsonString: string
      if (Array.isArray(value)) {
        jsonString = JSON.stringify(value, null, 2)
      } else if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value)
          jsonString = JSON.stringify(parsed, null, 2)
        } catch {
          return value
        }
      } else {
        jsonString = JSON.stringify(value, null, 2)
      }
      return hljs.highlight(jsonString, {language: 'json'}).value
    }
    if (type === 'yaml') {
      const yamlString = String(value)
      return hljs.highlight(yamlString, {language: 'yaml'}).value
    }
    return String(value)
  }

  // Measured By table
  const measuredByRows = React.useMemo(() => {
    if (!displayObject || !displayObject.measuredBy) return []
    // Assemble data
    const rows = displayObject.measuredBy
      .map((ref) => {
        const sourceObj = attestationData.find((o) => o.id === ref.objectId)
        return {
          sourceObject: sourceObj,
          sourceObjectId: ref.objectId,
          sourceObjectName: sourceObj?.name || '-',
          sourceField: ref.fieldName || ref.calcOutputName || '-',
          targetField: ref.selfFieldName || ref.selfCalcOutputName || '-',
          isCalculation: !!(ref.calcOutputName || ref.selfCalcOutputName),
        }
      })
      .filter((row) => row.sourceObject)
    // Sort by source selectedObject name, then by source field
    rows.sort((a, b) => {
      if (a.sourceObjectName !== b.sourceObjectName) {
        return a.sourceObjectName.localeCompare(b.sourceObjectName)
      }
      return a.sourceField.localeCompare(b.sourceField)
    })
    return rows
  }, [displayObject, attestationData])

  // Calculate row spans for merging cells
  function calcMeasuredByRowSpans(
    rows: Array<{
      sourceObjectId: string
      sourceField: string
      targetField: string
    }>,
  ) {
    const selectedObjectRowSpans = Array(rows.length).fill(0)
    const fieldRowSpans = Array(rows.length).fill(0)
    const targetRowSpans = Array(rows.length).fill(0)
    let i = 0
    while (i < rows.length) {
      // Merge source selectedObjects
      let j = i + 1
      while (
        j < rows.length &&
        rows[j].sourceObjectId === rows[i].sourceObjectId
      )
        j++
      selectedObjectRowSpans[i] = j - i
      // Merge source fields (when source selectedObject is the same)
      let k = i
      while (k < j) {
        let l = k + 1
        while (l < j && rows[l].sourceField === rows[k].sourceField) l++
        fieldRowSpans[k] = l - k
        k = l
      }
      // Merge target fields (when source selectedObject is the same)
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
  const {
    selectedObjectRowSpans: measuredByObjectRowSpans,
    fieldRowSpans: measuredByFieldRowSpans,
    targetRowSpans: measuredByTargetRowSpans,
  } = calcMeasuredByRowSpans(measuredByRows)

  // Measurements table
  const measurementsRows = React.useMemo(() => {
    if (!displayObject) return []
    // Iterate through all selectedObjects to find which selectedObjects' measuredBy points to current displayObject
    const rows: Array<{
      sourceField: string
      targetObject: (typeof attestationData)[0]
      targetObjectId: string
      targetObjectName: string
      targetField: string
      isCalculation: boolean
    }> = []
    attestationData.forEach((obj) => {
      if (!obj.measuredBy) return
      obj.measuredBy.forEach((ref) => {
        if (ref.objectId === displayObject.id) {
          rows.push({
            sourceField: ref.selfFieldName || ref.selfCalcOutputName || '-',
            targetObject: obj,
            targetObjectId: obj.id,
            targetObjectName: obj.name || '-',
            targetField: ref.fieldName || ref.calcOutputName || '-',
            isCalculation: !!(ref.calcOutputName || ref.selfCalcOutputName),
          })
        }
      })
    })
    // Sort by source field, then by target selectedObject name
    rows.sort((a, b) => {
      if (a.sourceField !== b.sourceField) {
        return a.sourceField.localeCompare(b.sourceField)
      }
      if (a.targetObjectName !== b.targetObjectName) {
        return a.targetObjectName.localeCompare(b.targetObjectName)
      }
      return a.targetField.localeCompare(b.targetField)
    })
    return rows
  }, [displayObject, attestationData])

  function calcMeasurementsRowSpans(
    rows: Array<{
      sourceField: string
      targetObjectId: string
      targetField: string
    }>,
  ) {
    const sourceFieldRowSpans = Array(rows.length).fill(0)
    const selectedObjectRowSpans = Array(rows.length).fill(0)
    let i = 0
    while (i < rows.length) {
      // Merge source fields
      let j = i + 1
      while (j < rows.length && rows[j].sourceField === rows[i].sourceField) j++
      sourceFieldRowSpans[i] = j - i
      // Merge target selectedObjects (when source field is the same)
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
  const {
    sourceFieldRowSpans: measurementsSourceFieldRowSpans,
    selectedObjectRowSpans: measurementsObjectRowSpans,
  } = calcMeasurementsRowSpans(measurementsRows)

  // Get value type and color
  const getValueType = (value: unknown) => {
    if (typeof value === 'string') {
      // Check for hash (hex string)
      if (/^[a-fA-F0-9]+$/i.test(value.replace(/^0x/, ''))) {
        return {type: 'hash', color: 'text-muted-foreground'}
      }
      // Check for URL
      if (value.startsWith('http://') || value.startsWith('https://')) {
        return {
          type: 'url',
          color: 'text-phala-blue-500 dark:text-phala-blue-300',
        }
      }
      // Check for JSON (try to parse)
      const trimmedValue = value.trim()
      if (
        (trimmedValue.startsWith('{') && trimmedValue.endsWith('}')) ||
        (trimmedValue.startsWith('[') && trimmedValue.endsWith(']'))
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
      // Check for YAML (try to parse)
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
    if (typeof value === 'number') {
      return {type: 'string', color: 'text-foreground'}
    }
    if (typeof value === 'boolean') {
      return {type: 'string', color: 'text-foreground'}
    }
    if (Array.isArray(value)) {
      return {
        type: 'json',
        color: 'text-phala-blue-500 dark:text-phala-blue-300',
      }
    }
    if (value === null) {
      return {type: 'string', color: 'text-foreground'}
    }
    return {type: 'string', color: 'text-foreground'}
  }

  if (!displayObject) {
    return (
      <div className="p-3 text-center text-muted-foreground text-xs">
        No attestation data available.
      </div>
    )
  }

  return (
    <div className="text-xs">
      {/* Field Value Dialog */}
      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          setIsDialogOpen(open)
        }}
      >
        <DialogContent className="!max-w-3xl max-h-[90vh] w-full">
          <DialogHeader>
            <DialogTitle className="text-sm">{expandedField?.key}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[75vh] overflow-auto whitespace-pre-wrap break-all rounded-[4px] bg-[var(--surface-trust-path)] text-white/85 border border-white/10 p-3 font-mono text-xs">
            {expandedField && (
              <pre
                className="hljs !bg-transparent"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: we need to set the inner HTML to the formatted value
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
      {/* Object Header */}
      <div className="border-b border-border px-3 pt-3 pb-4">
        {displayObject.kind && (
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[.14em] text-muted-foreground">
            {displayObject.kind}
          </p>
        )}
        <h2 className="font-display text-xl leading-tight text-foreground">
          {displayObject.name}
        </h2>
        {(displayObject.id === 'app-main'
          ? appProfile?.description
          : displayObject.description) && (
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {displayObject.id === 'app-main'
              ? appProfile?.description
              : displayObject.description}
          </p>
        )}
      </div>

      {/* Object Fields */}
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
                    onClick={() => {
                      setExpandedField({key, value: value})
                      setIsDialogOpen(true)
                    }}
                  >
                    <span className="text-white/40 italic">&lt;empty&gt;</span>
                  </button>
                ) : valueType.type === 'url' ? (
                  <a
                    href={strValue}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-left font-mono text-xs break-all text-phala-blue-300 underline transition-colors hover:border-white/20 hover:text-white"
                  >
                    {strValue}
                  </a>
                ) : (
                  <button
                    type="button"
                    className="block w-full cursor-pointer rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 text-left font-mono text-xs text-white/85 transition-colors hover:border-white/20"
                    onClick={() => {
                      setExpandedField({key, value: value})
                      setIsDialogOpen(true)
                    }}
                  >
                    <div className="line-clamp-3 break-all">{strValue}</div>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Calculations */}
      {displayObject.calculations && displayObject.calculations.length > 0 && (
        <div className="mt-4 px-3">
          <h3 className="mb-2 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
            Calculations
          </h3>
          <div className="space-y-3">
            {displayObject.calculations.map((calc, index) => {
              const calcFuncDescription = getCalcFuncDescription(calc.calcFunc)

              return (
                <div
                  key={`calc-${index}-${calc.inputs.join('-')}-${calc.outputs.join('-')}`}
                  className="space-y-1"
                >
                  <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {calc.outputs.join(', ')}
                  </div>
                  <div className="rounded-[4px] border border-white/10 bg-[var(--surface-trust-path)] px-2 py-1.5 font-mono text-xs text-white/85 space-y-1">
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
      )}

      {/* What this selectedObject is measured by */}
      {measuredByRows.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 px-3 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
            Measured By
          </h3>
          <div className="overflow-x-auto border-t border-b">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-muted/60">
                  <th className="px-2 py-1.5 text-left font-medium">Source</th>
                  <th className="px-2 py-1.5 text-left font-medium"></th>
                  <th className="px-2 py-1.5 text-left font-medium">Target</th>
                </tr>
              </thead>
              <tbody>
                {measuredByRows.map((row, index) => (
                  <tr
                    key={`measured-by-${row.sourceObjectId}-${row.sourceField}-${index}`}
                    className="border-t"
                  >
                    {measuredByObjectRowSpans[index] > 0 && (
                      <td
                        className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                        rowSpan={measuredByObjectRowSpans[index]}
                      >
                        <button
                          type="button"
                          className="text-left text-phala-blue-500 underline hover:text-foreground dark:text-phala-blue-300"
                          onClick={() =>
                            setSelectedObjectId(row.sourceObjectId)
                          }
                        >
                          {row.sourceObjectName}
                        </button>
                      </td>
                    )}
                    {measuredByFieldRowSpans[index] > 0 && (
                      <td
                        className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                        rowSpan={measuredByFieldRowSpans[index]}
                      >
                        <span>{row.sourceField}</span>
                      </td>
                    )}
                    {measuredByTargetRowSpans[index] > 0 && (
                      <td
                        className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                        rowSpan={measuredByTargetRowSpans[index]}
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
      )}

      {/* What this selectedObject measures */}
      {measurementsRows.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 px-3 font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">
            Measurements
          </h3>
          <div className="overflow-x-auto border-t border-b">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-muted/60">
                  <th className="px-2 py-1.5 text-left font-medium">
                    Self Field
                  </th>
                  <th className="px-2 py-1.5 text-left font-medium">Target</th>
                  <th className="px-2 py-1.5 text-left font-medium">Field</th>
                </tr>
              </thead>
              <tbody>
                {measurementsRows.map((row, index) => (
                  <tr
                    key={`measurement-${row.targetObjectId}-${row.sourceField}-${index}`}
                    className="border-t"
                  >
                    <td className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]">
                      <span>{row.targetField}</span>
                    </td>

                    {measurementsObjectRowSpans[index] > 0 && (
                      <td
                        className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                        rowSpan={measurementsObjectRowSpans[index]}
                      >
                        <button
                          type="button"
                          className="text-left text-phala-blue-500 underline hover:text-foreground dark:text-phala-blue-300"
                          onClick={() =>
                            setSelectedObjectId(row.targetObjectId)
                          }
                        >
                          {row.targetObjectName}
                        </button>
                      </td>
                    )}
                    {measurementsSourceFieldRowSpans[index] > 0 && (
                      <td
                        className="px-2 py-1.5 align-middle font-mono [overflow-wrap:anywhere]"
                        rowSpan={measurementsSourceFieldRowSpans[index]}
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
      )}
    </div>
  )
}

export default ValuesView

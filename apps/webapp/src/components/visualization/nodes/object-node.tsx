import type {NodeProps} from '@xyflow/react'
import type React from 'react'

import {Separator} from '@/components/ui/separator'
import {getReportItem} from '@/data/report-items'
import {cn} from '@/lib/utils'
import {getKindTheme, ReportItemContent} from '../collapsible-report-item-card'
import {HandleGroup} from './handle-group'
import {ItemWithHandles} from './item-with-handles'
import type {ObjectNodeData} from './types'

interface ObjectNodeProps extends NodeProps {
  data: ObjectNodeData
}

const getBorderColor = (kind?: 'gateway' | 'kms' | 'app') => {
  switch (kind) {
    case 'gateway':
      return 'border-phala-orange-300/80 hover:border-phala-orange-300'
    case 'kms':
      return 'border-phala-blue-300/80 hover:border-phala-blue-300'
    case 'app':
      return 'border-base-600 hover:border-base-400'
    default:
      return 'border-base-600 hover:border-base-400'
  }
}

export const ObjectNode: React.FC<ObjectNodeProps> = (props) => {
  const {id, data} = props
  const {
    name,
    fields,
    calculations,
    isHighlighted,
    isDimmed,
    kind,
    edges,
    selectedObjectId,
  } = data

  const reportItem = getReportItem(id)

  const isConnected =
    !!selectedObjectId && selectedObjectId !== id && !isHighlighted && !isDimmed

  return (
    <div
      className={cn(
        'group/node relative min-w-[148px] max-w-[236px] select-none rounded-[4px] bg-card text-left text-xs transition-all duration-200',
        isHighlighted
          ? 'border-2 border-primary shadow-[0_0_24px_rgba(201,246,84,0.22)] ring-1 ring-primary/50'
          : `border ${getBorderColor(kind)}`,
        isConnected &&
          'border-primary/70 shadow-[0_0_16px_rgba(201,246,84,0.12)] ring-1 ring-primary/30',
        isDimmed && 'opacity-25',
      )}
      draggable={false}
    >
      {/* Active corner reticle brackets on highlighted node */}
      {isHighlighted && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -left-1.5 h-2.5 w-2.5 border-primary border-t-2 border-l-2"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-1.5 -right-1.5 h-2.5 w-2.5 border-primary border-t-2 border-r-2"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -left-1.5 h-2.5 w-2.5 border-primary border-b-2 border-l-2"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-1.5 -bottom-1.5 h-2.5 w-2.5 border-primary border-r-2 border-b-2"
          />
        </>
      )}

      {/* Live status pulse indicator on active/connected node */}
      {(isHighlighted || isConnected) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-1 -right-1 z-20 flex size-2.5 items-center justify-center"
        >
          <span className="absolute inline-flex size-full animate-[approval-ring-ripple_2s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-full bg-primary/75" />
          <span className="relative inline-flex size-2 rounded-full bg-primary" />
        </span>
      )}

      <HandleGroup id={id} itemType="object" edges={edges} />

      {reportItem ? (
        <ReportItemContent
          item={{
            id: reportItem.id,
            title: reportItem.title,
            intro: reportItem.intro,
            vendorIcon: reportItem.vendorIcon,
          }}
        />
      ) : (
        <div
          className={cn(
            'dark flex w-full items-center justify-between gap-2 border-b border-black/15 px-2.5 py-2 font-medium text-xs',
            kind ? getKindTheme(kind).title : 'bg-muted',
          )}
        >
          <span className="break-words font-semibold">{name}</span>
          {kind && (
            <span className="shrink-0 font-mono text-[10px] uppercase opacity-75">
              {kind}
            </span>
          )}
        </div>
      )}

      {fields.length > 0 && (
        <>
          <Separator className="my-1 opacity-60" />
          <ul className="space-y-0 px-2 pb-1.5">
            {fields.map((field: string) => (
              <ItemWithHandles
                key={field}
                id={id}
                item={field}
                itemType="field"
                edges={edges}
                selectedObjectId={selectedObjectId}
              />
            ))}
          </ul>
        </>
      )}

      {calculations && calculations.length > 0 && (
        <>
          <Separator className="my-1 opacity-60" />
          <ul className="space-y-0 px-2 pb-1.5">
            {calculations.map((calculation: string) => (
              <ItemWithHandles
                key={calculation}
                id={id}
                item={calculation}
                itemType="calculation"
                edges={edges}
                selectedObjectId={selectedObjectId}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

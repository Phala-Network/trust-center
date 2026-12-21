import {
  Background,
  Controls,
  type Edge,
  type Node,
  type NodeMouseHandler,
  ReactFlow,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import {Maximize2, Pause, Play} from 'lucide-react'
import type React from 'react'
import {useCallback, useEffect, useMemo, useState} from 'react'
import '@xyflow/react/dist/style.css'

import {useAttestationData} from '@/components/attestation-data-context'
import type {Data} from '@/data/schema'
import {cn} from '@/lib/utils'
import {ObjectNode} from './object-node'
import {
  calculatePosition,
  generateEdgeId,
  generateHandleIdForEdge,
  getEdgeStyle,
  getLayoutPositions,
} from './utils'

const isDevelopment = process.env.NODE_ENV === 'development'

const TRUST_CHAIN_ORDER = [
  {id: 'app-cpu', label: '01 · Silicon Hardware Attestation'},
  {id: 'app-quote', label: '02 · Hardware-Signed TEE Quote'},
  {id: 'app-event-logs-imr3', label: '03 · RTMR3 SHA-384 Event Replay'},
  {id: 'app-os', label: '04 · dstack Guest OS Measurement'},
  {id: 'app-code', label: '05 · App Compose SHA-256 Binding'},
  {id: 'kms-main', label: '06 · KMS Root-of-Trust Governance'},
  {id: 'gateway-main', label: '07 · Zero Trust HTTPS Gateway'},
  {id: 'app-main', label: '08 · Verified Confidential Application'},
] as const

type EntityFilter = 'all' | 'app' | 'kms' | 'gateway'

const nodeTypes = {objectNode: ObjectNode}

function buildFlowElements(
  visibleData: Data,
  customPositions: Map<string, {x: number; y: number}>,
  selectedObjectId: string | null,
): {nodes: Node[]; edges: Edge[]} {
  const edges: Edge[] = []
  const nodes: Node[] = []
  const edgeIdCounter = new Map<string, number>()
  const initialPositions = getLayoutPositions(visibleData)

  const objectById = new Map(visibleData.map((o) => [o.id, o]))
  const nodeById = new Map<string, Node>()

  for (const o of visibleData) {
    const customPos = customPositions.get(o.id)
    const position = calculatePosition(customPos, initialPositions[o.id])
    const calculations = o.calculations?.flatMap((calc) => calc.outputs) || []
    const uniqueCalculations = [...new Set(calculations)]

    const node: Node = {
      id: o.id,
      type: 'objectNode',
      data: {
        name: o.name,
        fields: Object.keys(o.fields),
        calculations:
          uniqueCalculations.length > 0 ? uniqueCalculations : undefined,
        isHighlighted: false,
        isDimmed: false,
        kind: o.kind,
        edges: [],
      },
      position,
      selected: selectedObjectId === o.id,
    }
    nodes.push(node)
    nodeById.set(o.id, node)
  }

  for (const targetObj of visibleData) {
    if (!targetObj.measuredBy) continue
    const targetNode = nodeById.get(targetObj.id)
    if (!targetNode) continue

    for (const ref of targetObj.measuredBy) {
      const sourceObj = objectById.get(ref.objectId)
      if (!sourceObj) continue

      const sourceNode = nodeById.get(sourceObj.id)
      if (!sourceNode) continue

      const sourceIsLeft = sourceNode.position.x < targetNode.position.x
      const sourceHandle = generateHandleIdForEdge(
        sourceObj,
        ref,
        sourceIsLeft,
        true,
      )
      const targetHandle = generateHandleIdForEdge(
        targetObj,
        ref,
        sourceIsLeft,
        false,
      )
      const uniqueEdgeId = generateEdgeId(
        sourceObj,
        targetObj,
        ref,
        edgeIdCounter,
      )

      const isHighlightedEdge =
        selectedObjectId === sourceObj.id || selectedObjectId === targetObj.id
      const isDimmedEdge = selectedObjectId !== null && !isHighlightedEdge

      edges.push({
        id: uniqueEdgeId,
        source: sourceObj.id,
        sourceHandle,
        target: targetObj.id,
        targetHandle,
        animated: true,
        className: isHighlightedEdge ? 'tc-edge-active' : 'tc-edge-idle',
        style: getEdgeStyle(isHighlightedEdge, isDimmedEdge),
      })
    }
  }

  for (const node of nodes) {
    const isHighlighted = selectedObjectId === node.id
    const isDimmed =
      selectedObjectId !== null &&
      !isHighlighted &&
      !edges.some(
        (edge) =>
          (edge.source === selectedObjectId && edge.target === node.id) ||
          (edge.target === selectedObjectId && edge.source === node.id),
      )

    const nodeEdges = edges
      .filter((edge) => edge.source === node.id || edge.target === node.id)
      .map((edge) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle: edge.sourceHandle,
        targetHandle: edge.targetHandle,
      }))

    node.data = {
      ...node.data,
      isHighlighted,
      isDimmed,
      edges: nodeEdges,
      selectedObjectId,
    }
  }

  return {nodes, edges}
}

function LayoutFlowHud({
  nodeCount,
  edgeCount,
  entityFilter,
  playableStepCount,
  isPlayingChain,
  activeStepCaption,
  onSelectFilter,
  onTogglePlayback,
  onResetView,
}: {
  nodeCount: number
  edgeCount: number
  entityFilter: EntityFilter
  playableStepCount: number
  isPlayingChain: boolean
  activeStepCaption: string | null
  onSelectFilter: (filter: EntityFilter) => void
  onTogglePlayback: () => void
  onResetView: () => void
}) {
  return (
    <>
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-[4px] border border-white/15 bg-[var(--surface-trust-card)] px-2.5 py-1.5">
          <span className="relative flex size-2 items-center justify-center">
            <span className="absolute inline-flex size-full animate-[approval-ring-ripple_2.4s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-full bg-primary/70" />
            <span className="relative inline-flex size-1.5 rounded-full bg-primary" />
          </span>
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-base-100">
            Proof Graph
          </span>
          <span className="font-mono text-[11px] tabular-nums text-base-400">
            {nodeCount} nodes · {edgeCount} links
          </span>

          <span className="hidden h-3.5 w-px bg-white/15 sm:inline-block" />

          <div
            role="group"
            aria-label="Filter proof entities"
            className="hidden items-center gap-0.5 sm:inline-flex"
          >
            {(['all', 'app', 'kms', 'gateway'] as const).map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => onSelectFilter(filter)}
                className={cn(
                  'rounded-[2px] px-2 py-0.5 font-mono text-[11px] uppercase transition-colors',
                  entityFilter === filter
                    ? 'bg-primary text-base-1000'
                    : 'text-base-300 hover:bg-white/10 hover:text-base-50',
                )}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {playableStepCount > 0 && (
            <button
              type="button"
              onClick={onTogglePlayback}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[4px] border px-2.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors',
                isPlayingChain
                  ? 'border-primary bg-primary text-base-1000'
                  : 'border-white/15 bg-[var(--surface-trust-card)] text-base-100 hover:border-primary/70 hover:text-primary',
              )}
            >
              {isPlayingChain ? (
                <>
                  <Pause className="size-3" />
                  Pause Chain
                </>
              ) : (
                <>
                  <Play className="size-3" />
                  Play Trust Chain
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onResetView}
            aria-label="Fit proof graph to view"
            title="Fit graph to view"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-white/15 bg-[var(--surface-trust-card)] text-base-200 transition-colors hover:border-white/30 hover:text-white"
          >
            <Maximize2 className="size-3.5" />
          </button>
        </div>
      </div>

      {activeStepCaption && (
        <div className="pointer-events-none absolute right-3 bottom-3 left-14 z-20 flex justify-center sm:left-3">
          <div className="inline-flex items-center gap-2 rounded-[4px] border border-primary/50 bg-[var(--surface-trust-card)] px-3 py-1.5 font-mono text-xs text-base-50">
            <span className="size-2 rounded-full bg-primary" />
            <span>{activeStepCaption}</span>
          </div>
        </div>
      )}
    </>
  )
}

const LayoutFlow: React.FC = () => {
  const {selectedObjectId, setSelectedObjectId, attestationData} =
    useAttestationData()
  const {fitView} = useReactFlow()
  const [customPositions, setCustomPositions] = useState<
    Map<string, {x: number; y: number}>
  >(new Map())
  const [isInitialized, setIsInitialized] = useState(false)
  const [entityFilter, setEntityFilter] = useState<EntityFilter>('all')
  const [isPlayingChain, setIsPlayingChain] = useState(false)
  const [chainStepIndex, setChainStepIndex] = useState(0)

  const playableSteps = useMemo(() => {
    const ids = new Set(attestationData.map((o) => o.id))
    return TRUST_CHAIN_ORDER.filter((step) => ids.has(step.id))
  }, [attestationData])

  const visibleData = useMemo(() => {
    if (entityFilter === 'all') return attestationData
    return attestationData.filter((o) => o.kind === entityFilter)
  }, [attestationData, entityFilter])

  useEffect(() => {
    const initialPositionsMap = new Map<string, {x: number; y: number}>()
    const initialPositions = getLayoutPositions(attestationData)
    for (const o of attestationData) {
      initialPositionsMap.set(o.id, initialPositions[o.id] || {x: 0, y: 0})
    }
    setCustomPositions(initialPositionsMap)
    setIsInitialized(true)
  }, [attestationData])

  useEffect(() => {
    if (!isPlayingChain || playableSteps.length === 0) return

    const step = playableSteps[chainStepIndex % playableSteps.length]
    if (step) {
      setSelectedObjectId(step.id)
      requestAnimationFrame(() => {
        fitView({
          nodes: [{id: step.id}],
          duration: 550,
          padding: 0.75,
          maxZoom: 1.05,
        })
      })
    }

    const timer = window.setTimeout(() => {
      if (chainStepIndex + 1 >= playableSteps.length) {
        setIsPlayingChain(false)
        setChainStepIndex(0)
        requestAnimationFrame(() => {
          fitView({duration: 600, padding: 0.16})
        })
      } else {
        setChainStepIndex((prev) => prev + 1)
      }
    }, 2200)

    return () => window.clearTimeout(timer)
  }, [
    isPlayingChain,
    chainStepIndex,
    playableSteps,
    setSelectedObjectId,
    fitView,
  ])

  const [nodes, setNodes, onNodesChange] = useNodesState([] as Node[])
  const [edges, setEdges, onEdgesChange] = useEdgesState([] as Edge[])

  useEffect(() => {
    if (!isInitialized) return
    const {nodes: newNodes, edges: newEdges} = buildFlowElements(
      visibleData,
      customPositions,
      selectedObjectId,
    )
    setNodes(newNodes)
    setEdges(newEdges)
  }, [
    isInitialized,
    visibleData,
    customPositions,
    selectedObjectId,
    setNodes,
    setEdges,
  ])

  useEffect(() => {
    if (!isInitialized) return
    const id = requestAnimationFrame(() => {
      fitView({duration: 350, padding: 0.16})
    })
    return () => cancelAnimationFrame(id)
  }, [entityFilter, isInitialized, fitView])

  const handleNodeClick: NodeMouseHandler = (_event, node) => {
    setIsPlayingChain(false)
    if (node?.id) setSelectedObjectId(node.id)
  }

  const handlePaneClick = () => {
    setIsPlayingChain(false)
    setSelectedObjectId(null)
  }

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent | MouseEvent | TouchEvent, node: Node) => {
      setCustomPositions((prev) => {
        const next = new Map(prev)
        next.set(node.id, {
          x: Math.round(node.position.x),
          y: Math.round(node.position.y),
        })
        return next
      })
    },
    [],
  )

  const togglePlayback = () => {
    if (isPlayingChain) {
      setIsPlayingChain(false)
      return
    }
    setEntityFilter('all')
    setChainStepIndex(0)
    setIsPlayingChain(true)
  }

  const activeStepCaption = isPlayingChain
    ? (playableSteps[chainStepIndex % Math.max(1, playableSteps.length)]
        ?.label ?? null)
    : null

  return (
    <div className="dark relative h-full min-h-[400px] w-full overflow-hidden bg-[var(--surface-trust-path)] text-foreground [&_.react-flow__pane]:!bg-[var(--surface-trust-path)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px animate-[approval-gate-scan_5.5s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-primary/35 to-transparent"
      />

      <LayoutFlowHud
        nodeCount={nodes.length}
        edgeCount={edges.length}
        entityFilter={entityFilter}
        playableStepCount={playableSteps.length}
        isPlayingChain={isPlayingChain}
        activeStepCaption={activeStepCaption}
        onSelectFilter={(filter) => {
          setIsPlayingChain(false)
          setEntityFilter(filter)
        }}
        onTogglePlayback={togglePlayback}
        onResetView={() => {
          setIsPlayingChain(false)
          setSelectedObjectId(null)
          fitView({duration: 450, padding: 0.16})
        }}
      />

      {isInitialized && (
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          nodeTypes={nodeTypes}
          onNodeClick={handleNodeClick}
          onPaneClick={handlePaneClick}
          onNodeDragStop={onNodeDragStop}
          fitView
          fitViewOptions={{padding: 0.16}}
          nodesDraggable={isDevelopment}
          nodesConnectable={false}
          elementsSelectable={true}
          panOnDrag={true}
          zoomOnScroll={true}
          zoomOnPinch={true}
          panOnScroll={false}
          preventScrolling={true}
          minZoom={0.15}
        >
          <Controls className="!rounded-[4px] !border !border-white/15 !bg-[var(--surface-trust-card)] !shadow-none [&_button]:!rounded-none [&_button]:!border-white/10 [&_button]:!bg-[var(--surface-trust-card)] [&_button]:!text-white/75 [&_button:hover]:!bg-white/10" />
          <Background gap={22} size={1} color="#1f241c" />
        </ReactFlow>
      )}
    </div>
  )
}

export default LayoutFlow

'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {
  createContext,
  type ReactNode,
  useContext,
  useMemo,
  useState,
} from 'react'

import type {Data} from '@/data/schema'
import type {ProfileDisplay} from '@/lib/db-types'
import type {CompactMode, ViewType} from '@/stores/app'

export type WorkspaceMode = 'visualizer' | 'audit'

interface AttestationDataContextType {
  // Data
  attestationData: Data
  reportV2: TrustReportSnapshotV2 | null
  loading: boolean
  error: string | null
  appProfile: ProfileDisplay | null

  // Workspace view mode (Visualizer vs Audit Checklist A–L)
  workspaceMode: WorkspaceMode
  setWorkspaceMode: (mode: WorkspaceMode) => void

  // UI State (isolated per report)
  selectedObjectId: string | null
  setSelectedObjectId: (id: string | null) => void
  selectedObject: Data[0] | null

  // Search state
  searchTerm: string
  setSearchTerm: (term: string) => void
  showAutocomplete: boolean
  setShowAutocomplete: (show: boolean) => void

  // Layout state
  compactMode: CompactMode
  setCompactMode: (mode: CompactMode) => void
  panels: ViewType[]
  setPanels: (panels: ViewType[]) => void
}

const AttestationDataContext = createContext<AttestationDataContextType | null>(
  null,
)

interface AttestationDataProviderProps {
  children: ReactNode
  attestationData: Data
  reportV2?: TrustReportSnapshotV2 | null
  loading: boolean
  error: string | null
  appProfile?: ProfileDisplay | null
  initialSelectedObjectId?: string | null
}

export function AttestationDataProvider({
  children,
  attestationData,
  reportV2 = null,
  loading,
  error,
  appProfile = null,
  initialSelectedObjectId = null,
}: AttestationDataProviderProps) {
  const [workspaceMode, setWorkspaceMode] =
    useState<WorkspaceMode>('visualizer')
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(
    initialSelectedObjectId,
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [showAutocomplete, setShowAutocomplete] = useState(false)
  const [compactMode, setCompactMode] = useState<CompactMode>('report')
  const [panels, setPanels] = useState<ViewType[]>([
    'report',
    'values',
    'nodes',
  ])

  const selectedObject = useMemo(() => {
    if (!selectedObjectId || !attestationData.length) return null
    return attestationData.find((o) => o.id === selectedObjectId) ?? null
  }, [selectedObjectId, attestationData])

  const contextValue = useMemo(
    () => ({
      attestationData,
      reportV2,
      loading,
      error,
      appProfile,
      workspaceMode,
      setWorkspaceMode,
      selectedObjectId,
      setSelectedObjectId,
      selectedObject,
      searchTerm,
      setSearchTerm,
      showAutocomplete,
      setShowAutocomplete,
      compactMode,
      setCompactMode,
      panels,
      setPanels,
    }),
    [
      attestationData,
      reportV2,
      loading,
      error,
      appProfile,
      workspaceMode,
      selectedObjectId,
      selectedObject,
      searchTerm,
      showAutocomplete,
      compactMode,
      panels,
    ],
  )

  return (
    <AttestationDataContext.Provider value={contextValue}>
      {children}
    </AttestationDataContext.Provider>
  )
}

export function useAttestationData() {
  const context = useContext(AttestationDataContext)
  if (!context) {
    throw new Error(
      'useAttestationData must be used within AttestationDataProvider',
    )
  }
  return context
}

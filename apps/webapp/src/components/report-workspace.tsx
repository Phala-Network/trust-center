'use client'

import {useAttestationData} from '@/components/attestation-data-context'
import {VerifyAuditView} from '@/components/dstack/verify-audit-view'
import Panels from '@/components/panels'

interface ReportWorkspaceProps {
  defaultLayout?: number[]
  enabledSshAccess?: boolean
}

export function ReportWorkspace({
  defaultLayout,
  enabledSshAccess = false,
}: ReportWorkspaceProps) {
  const {reportV2, attestationData, workspaceMode, setWorkspaceMode} =
    useAttestationData()

  if (reportV2 && workspaceMode === 'audit') {
    return (
      <VerifyAuditView
        snapshot={reportV2}
        enabledSshAccess={enabledSshAccess}
        hasLegacyData={attestationData.length > 0}
        onOpenLegacyInspector={() => setWorkspaceMode('visualizer')}
      />
    )
  }

  return <Panels defaultLayout={defaultLayout} />
}

'use client'

import {useState} from 'react'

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
  const {reportV2, attestationData} = useAttestationData()
  const [showLegacyInspector, setShowLegacyInspector] = useState(false)

  if (reportV2 && !showLegacyInspector) {
    return (
      <VerifyAuditView
        snapshot={reportV2}
        enabledSshAccess={enabledSshAccess}
        hasLegacyData={attestationData.length > 0}
        onOpenLegacyInspector={() => setShowLegacyInspector(true)}
      />
    )
  }

  return <Panels defaultLayout={defaultLayout} />
}

'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {useAtom} from 'jotai'
import {useEffect, useState} from 'react'

import {AttestationDataProvider as ContextProvider} from '@/components/attestation-data-context'
import type {Data} from '@/data/schema'
import {fetchAppReportClient} from '@/lib/s3-data-client'
import {appWithTaskAtom} from '@/stores/app'

interface AttestationDataProviderProps {
  children: React.ReactNode
  initialSelectedObjectId?: string | null
}

export function AttestationDataProvider({
  children,
  initialSelectedObjectId,
}: AttestationDataProviderProps) {
  const [app] = useAtom(appWithTaskAtom)
  const [attestationData, setAttestationData] = useState<Data>([])
  const [reportV2, setReportV2] = useState<TrustReportSnapshotV2 | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const fetchAttestationData = async () => {
      if (!app?.id) {
        setAttestationData([])
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const result = await fetchAppReportClient(app.id, app.task.id)
        if (result) {
          setAttestationData(result.dataObjects)
          setReportV2(result.v2)
        } else {
          setError('Failed to load attestation data')
          setAttestationData([])
          setReportV2(null)
        }
      } catch (error) {
        console.warn('Error fetching attestation data:', error)
        setError('Error loading attestation data')
        setAttestationData([])
        setReportV2(null)
      } finally {
        setLoading(false)
      }
    }

    fetchAttestationData()
  }, [app?.id, app?.task.id])

  // Show error if data loading failed
  if (error) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center">
        <div className="text-center">
          <h2 className="text-lg font-semibold text-red-600">
            Error Loading Data
          </h2>
          <p className="text-muted-foreground mt-2">{error}</p>
        </div>
      </div>
    )
  }

  // Show loading state
  if (
    loading ||
    (!reportV2 && (!attestationData || attestationData.length === 0))
  ) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center">
        <div className="text-center">
          <div className="text-muted-foreground">
            Loading attestation data...
          </div>
        </div>
      </div>
    )
  }

  return (
    <ContextProvider
      attestationData={attestationData}
      reportV2={reportV2}
      loading={loading}
      error={error}
      appProfile={app?.profile ?? null}
      initialSelectedObjectId={initialSelectedObjectId}
    >
      {children}
    </ContextProvider>
  )
}

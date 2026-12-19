'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {useAtom} from 'jotai'
import {useEffect, useState} from 'react'

import {AttestationDataProvider as ContextProvider} from '@/components/attestation-data-context'
import type {Data} from '@/data/schema'
import {buildVisualizerDataFromV2} from '@/lib/dstack/v2-to-visualizer'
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
          const resolvedDataObjects =
            result.dataObjects.length > 0
              ? result.dataObjects
              : result.v2
                ? buildVisualizerDataFromV2(result.v2, app)
                : []
          setAttestationData(resolvedDataObjects)
          setReportV2(result.v2)
        } else {
          setError('Failed to load attestation data')
          setAttestationData([])
          setReportV2(null)
        }
      } catch (err) {
        console.warn('Error fetching attestation data:', err)
        setError('Error loading attestation data')
        setAttestationData([])
        setReportV2(null)
      } finally {
        setLoading(false)
      }
    }

    fetchAttestationData()
  }, [app])

  if (error) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-[4px] border border-border bg-card p-6 text-center">
          <p className="eyebrow text-destructive">Attestation Error</p>
          <h2 className="mt-2 text-base font-semibold text-foreground">
            Error Loading Data
          </h2>
          <p className="mt-2 text-body-sm text-muted-foreground">{error}</p>
        </div>
      </div>
    )
  }

  if (
    loading ||
    (!reportV2 && (!attestationData || attestationData.length === 0))
  ) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="relative flex size-10 items-center justify-center border border-border bg-card">
            <span className="absolute inset-0 animate-[approval-ring-ripple_2.2s_cubic-bezier(0.22,1,0.36,1)_infinite] border border-primary/60" />
            <span className="size-2.5 rounded-full bg-primary" />
          </div>
          <p className="eyebrow text-muted-foreground">
            Loading cryptographic proof graph…
          </p>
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

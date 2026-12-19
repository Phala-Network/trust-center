'use client'

import {useQuery} from '@tanstack/react-query'
import {useAtom} from 'jotai'
import {useMemo} from 'react'

import {AttestationDataProvider as ContextProvider} from '@/components/attestation-data-context'
import {Button} from '@/components/ui/button'
import {buildVisualizerDataFromV2} from '@/lib/dstack/v2-to-visualizer'
import {queryKeys} from '@/lib/query-keys'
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
  const appId = app?.id ?? ''
  const taskId = app?.task.id

  const {data, isPending, error, refetch} = useQuery({
    queryKey: queryKeys.appReport(appId, taskId),
    queryFn: ({signal}) => fetchAppReportClient(appId, taskId, signal),
    enabled: Boolean(appId),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    retry: 1,
  })

  const attestationData = useMemo(() => {
    if (!data) return []
    if (data.dataObjects.length > 0) return data.dataObjects
    if (data.v2) return buildVisualizerDataFromV2(data.v2, app)
    return []
  }, [data, app])

  const reportV2 = data?.v2 ?? null
  const errorMessage = error
    ? error instanceof Error
      ? error.message
      : 'Error loading attestation data'
    : null

  if (errorMessage) {
    return (
      <div className="flex h-screen flex-1 items-center justify-center bg-background p-6">
        <div className="max-w-md space-y-3 rounded-[4px] border border-border bg-card p-6 text-center">
          <p className="eyebrow text-destructive">Attestation Error</p>
          <h2 className="text-base font-semibold text-foreground">
            Error Loading Data
          </h2>
          <p className="text-body-sm text-muted-foreground">{errorMessage}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="rounded-[4px]"
          >
            Retry
          </Button>
        </div>
      </div>
    )
  }

  if (isPending || (!reportV2 && attestationData.length === 0)) {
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
      loading={isPending}
      error={errorMessage}
      appProfile={app?.profile ?? null}
      initialSelectedObjectId={initialSelectedObjectId}
    >
      {children}
    </ContextProvider>
  )
}

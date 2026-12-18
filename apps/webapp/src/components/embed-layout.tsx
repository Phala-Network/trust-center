import {ExternalLink} from 'lucide-react'
import {cookies} from 'next/headers'

import {AttestationDataProvider} from '@/components/attestation-data-provider'
import {HydrateProvider} from '@/components/hydrate-provider'
import {ReportWorkspace} from '@/components/report-workspace'
import {Button} from '@/components/ui/button'
import type {AppWithTask} from '@/lib/db-types'
import {PANEL_LAYOUT_STORAGE_KEY} from '@/stores/app'

interface EmbedLayoutProps {
  searchParams: Promise<{selected?: string}>
  app: AppWithTask
}

export default async function EmbedLayout({
  searchParams,
  app,
}: EmbedLayoutProps) {
  const cookieStore = await cookies()
  const layout = cookieStore.get(PANEL_LAYOUT_STORAGE_KEY)

  let defaultLayout: number[] | undefined
  if (layout) {
    try {
      defaultLayout = JSON.parse(layout.value)
    } catch {
      // If parsing fails, use default layout
      defaultLayout = undefined
    }
  }

  // Read selected object from URL search params during SSR
  const selectedObjectId = (await searchParams).selected ?? null

  // Construct the Trust Center URL using app info
  const trustCenterUrl = `/app/${app.id}/${app.task.id}`

  return (
    <HydrateProvider
      appId={app.id ?? undefined}
      taskId={app.task.id}
      task={app}
    >
      <AttestationDataProvider initialSelectedObjectId={selectedObjectId}>
        <div className="relative flex h-screen flex-col overflow-hidden">
          {/* Floating "View in Trust Center" button */}
          <div className="fixed right-4 top-4 z-50">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 rounded-[4px] border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/60"
              asChild
            >
              <a
                href={trustCenterUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View in Trust Center
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>

          <main className="flex-1 overflow-hidden">
            <ReportWorkspace
              defaultLayout={defaultLayout}
              enabledSshAccess={/-dev/i.test(app.dstackVersion ?? '')}
            />
          </main>
        </div>
      </AttestationDataProvider>
    </HydrateProvider>
  )
}

'use client'

import {type Data, safeParseData} from '@/data/schema'

interface ReportResponse {
  completedAt?: string
  dataObjects?: unknown[]
  errors?: unknown[]
  success?: boolean
}

/**
 * Fetch verification report JSON via the server-side proxy route
 * (/api/app/[app-id]/report) so R2 objects stay private.
 */
export async function fetchAppReportClient(
  appId: string,
  taskId?: string,
): Promise<Data | null> {
  try {
    const query = taskId ? `?taskId=${encodeURIComponent(taskId)}` : ''
    const response = await fetch(
      `/api/app/${encodeURIComponent(appId)}/report${query}`,
      {
        method: 'GET',
        cache: 'no-store',
      },
    )

    if (!response.ok) {
      console.warn(
        `Failed to fetch report: ${response.status} ${response.statusText}`,
      )
      return null
    }

    const rawData: ReportResponse = await response.json()

    if (!rawData.success || !rawData.dataObjects) {
      console.warn('Report response indicates failure or missing dataObjects')
      return null
    }

    return safeParseData(rawData.dataObjects)
  } catch (error) {
    console.warn('Error fetching report:', error)
    return null
  }
}

'use client'

import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'

import {type Data, safeParseData} from '@/data/schema'
import {ClientTrustReportSnapshotV2Schema} from '@/lib/dstack/report-v2-schema'

interface ReportResponse {
  completedAt?: string
  dataObjects?: unknown[]
  v2?: unknown
  errors?: unknown[]
  success?: boolean
}

export interface ParsedAppReport {
  dataObjects: Data
  v2: TrustReportSnapshotV2 | null
}

/**
 * Fetch verification report JSON via the server-side proxy route
 * (/api/app/[app-id]/report) so R2 objects stay private.
 */
export async function fetchAppReportClient(
  appId: string,
  taskId?: string,
): Promise<ParsedAppReport | null> {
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

    const dataObjects = safeParseData(rawData.dataObjects) ?? []
    const parsedV2 = rawData.v2
      ? ClientTrustReportSnapshotV2Schema.safeParse(rawData.v2)
      : null

    return {
      dataObjects,
      v2: parsedV2?.success ? parsedV2.data : null,
    }
  } catch (error) {
    console.warn('Error fetching report:', error)
    return null
  }
}

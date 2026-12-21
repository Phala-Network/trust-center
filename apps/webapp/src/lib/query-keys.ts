export interface AppsQueryParams {
  keyword?: string
  appConfigType?: string
  dstackVersions?: string[]
  username?: string
  sortBy?: 'appName' | 'taskCount' | 'lastCreated'
  sortOrder?: 'asc' | 'desc'
  perPage?: number
}

export interface DstackVersionsQueryParams {
  keyword?: string
  username?: string
}

/**
 * Canonicalizes query params by trimming strings, sorting arrays, and omitting
 * empty/undefined keys so SSR prefetch keys and client React Query keys always match.
 */
export function normalizeAppsQueryParams(
  params?: AppsQueryParams,
): AppsQueryParams {
  const out: AppsQueryParams = {}
  const keyword = params?.keyword?.trim()
  if (keyword) out.keyword = keyword
  if (params?.appConfigType) out.appConfigType = params.appConfigType
  if (params?.dstackVersions && params.dstackVersions.length > 0) {
    out.dstackVersions = [...params.dstackVersions].sort()
  }
  const username = params?.username?.trim()
  if (username) out.username = username
  if (params?.sortBy) out.sortBy = params.sortBy
  if (params?.sortOrder) out.sortOrder = params.sortOrder
  out.perPage = params?.perPage ?? 24
  return out
}

export function normalizeDstackVersionsParams(
  params?: DstackVersionsQueryParams,
): DstackVersionsQueryParams {
  const out: DstackVersionsQueryParams = {}
  const keyword = params?.keyword?.trim()
  if (keyword) out.keyword = keyword
  const username = params?.username?.trim()
  if (username) out.username = username
  return out
}

export const queryKeys = {
  apps: (params?: AppsQueryParams) =>
    ['apps', normalizeAppsQueryParams(params)] as const,
  dstackVersions: (params?: DstackVersionsQueryParams) =>
    ['dstack-versions', normalizeDstackVersionsParams(params)] as const,
  users: () => ['users'] as const,
  appReport: (appId: string, taskId?: string) =>
    ['app-report', appId, taskId ?? 'latest'] as const,
}

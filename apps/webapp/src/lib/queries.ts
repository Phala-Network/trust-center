'use client'

import {
  type InfiniteData,
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'

import type {
  DstackVersionCount,
  FeaturedUserCount,
  PaginatedApps,
} from './db-types'
import {
  type AppsQueryParams,
  type DstackVersionsQueryParams,
  normalizeAppsQueryParams,
  normalizeDstackVersionsParams,
  queryKeys,
} from './query-keys'

async function fetchApps(
  params: AppsQueryParams & {page?: number},
  signal?: AbortSignal,
): Promise<PaginatedApps> {
  const search = new URLSearchParams()
  if (params.keyword) search.set('keyword', params.keyword)
  if (params.appConfigType) search.set('appConfigType', params.appConfigType)
  if (params.username) search.set('username', params.username)
  if (params.sortBy) search.set('sortBy', params.sortBy)
  if (params.sortOrder) search.set('sortOrder', params.sortOrder)
  if (params.page) search.set('page', String(params.page))
  if (params.perPage) search.set('perPage', String(params.perPage))
  for (const version of params.dstackVersions ?? []) {
    search.append('dstackVersions', version)
  }

  const res = await fetch(`/api/apps?${search.toString()}`, {
    cache: 'no-store',
    signal,
  })
  if (!res.ok) {
    throw new Error(`Failed to fetch apps: ${res.status}`)
  }
  return res.json()
}

async function fetchDstackVersions(
  params: DstackVersionsQueryParams,
  signal?: AbortSignal,
): Promise<DstackVersionCount[]> {
  const search = new URLSearchParams()
  if (params.keyword) search.set('keyword', params.keyword)
  if (params.username) search.set('username', params.username)

  const query = search.toString()
  const res = await fetch(`/api/dstack-versions${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    signal,
  })
  if (!res.ok) {
    throw new Error(`Failed to fetch dstack versions: ${res.status}`)
  }
  return res.json()
}

async function fetchUsers(signal?: AbortSignal): Promise<FeaturedUserCount[]> {
  const res = await fetch('/api/users', {cache: 'no-store', signal})
  if (!res.ok) {
    throw new Error(`Failed to fetch users: ${res.status}`)
  }
  return res.json()
}

export function useApps(
  params?: AppsQueryParams,
  options?: {
    placeholderData?: (
      previousData: InfiniteData<PaginatedApps, number> | undefined,
    ) => InfiniteData<PaginatedApps, number> | undefined
  },
) {
  const normalized = normalizeAppsQueryParams(params)
  return useInfiniteQuery({
    queryKey: queryKeys.apps(normalized),
    queryFn: ({pageParam, signal}: {pageParam: number; signal: AbortSignal}) =>
      fetchApps({...normalized, page: pageParam}, signal),
    getNextPageParam: (lastPage: PaginatedApps) => {
      return lastPage.hasMore ? lastPage.page + 1 : undefined
    },
    initialPageParam: 1,
    staleTime: 60 * 1000,
    select: (data: InfiniteData<PaginatedApps, number>) => ({
      pages: data.pages,
      pageParams: data.pageParams,
      apps: data.pages.flatMap((page) => page.apps),
      total: Number(data.pages[0]?.total ?? 0),
    }),
    ...options,
  })
}

export function useDstackVersions(params?: DstackVersionsQueryParams) {
  const normalized = normalizeDstackVersionsParams(params)
  return useQuery({
    queryKey: queryKeys.dstackVersions(normalized),
    queryFn: ({signal}) => fetchDstackVersions(normalized, signal),
    placeholderData: keepPreviousData,
    staleTime: 60 * 1000,
  })
}

export function useUsers() {
  return useQuery({
    queryKey: queryKeys.users(),
    queryFn: ({signal}) => fetchUsers(signal),
    staleTime: 5 * 60 * 1000,
  })
}

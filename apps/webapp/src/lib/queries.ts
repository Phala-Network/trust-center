'use client'

import type {InfiniteData} from '@tanstack/react-query'
import {useInfiniteQuery, useQuery} from '@tanstack/react-query'

import type {
  DstackVersionCount,
  FeaturedUserCount,
  PaginatedApps,
} from './db-types'

async function fetchApps(params: {
  keyword?: string
  appConfigType?: string
  dstackVersions?: string[]
  username?: string
  sortBy?: 'appName' | 'taskCount' | 'lastCreated'
  sortOrder?: 'asc' | 'desc'
  page?: number
  perPage?: number
}): Promise<PaginatedApps> {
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
  })
  if (!res.ok) {
    throw new Error(`Failed to fetch apps: ${res.status}`)
  }
  return res.json()
}

async function fetchDstackVersions(params?: {
  keyword?: string
  username?: string
}): Promise<DstackVersionCount[]> {
  const search = new URLSearchParams()
  if (params?.keyword) search.set('keyword', params.keyword)
  if (params?.username) search.set('username', params.username)

  const query = search.toString()
  const res = await fetch(`/api/dstack-versions${query ? `?${query}` : ''}`, {
    cache: 'no-store',
  })
  if (!res.ok) {
    throw new Error(`Failed to fetch dstack versions: ${res.status}`)
  }
  return res.json()
}

async function fetchUsers(): Promise<FeaturedUserCount[]> {
  const res = await fetch('/api/users', {cache: 'no-store'})
  if (!res.ok) {
    throw new Error(`Failed to fetch users: ${res.status}`)
  }
  return res.json()
}

export function useApps(
  params?: {
    keyword?: string
    appConfigType?: string
    dstackVersions?: string[]
    username?: string
    sortBy?: 'appName' | 'taskCount' | 'lastCreated'
    sortOrder?: 'asc' | 'desc'
    perPage?: number
  },
  options?: {
    placeholderData?: (
      previousData: InfiniteData<PaginatedApps, number> | undefined,
    ) => InfiniteData<PaginatedApps, number> | undefined
  },
) {
  return useInfiniteQuery({
    queryKey: ['apps', params],
    queryFn: ({pageParam}: {pageParam: number}) =>
      fetchApps({...params, page: pageParam, perPage: params?.perPage ?? 24}),
    getNextPageParam: (lastPage: PaginatedApps) => {
      return lastPage.hasMore ? lastPage.page + 1 : undefined
    },
    initialPageParam: 1,
    select: (data: InfiniteData<PaginatedApps, number>) => ({
      pages: data.pages,
      pageParams: data.pageParams,
      apps: data.pages.flatMap((page) => page.apps),
      total: data.pages[0]?.total ?? 0,
    }),
    ...options,
  })
}

export function useDstackVersions(params?: {keyword?: string; username?: string}) {
  return useQuery({
    queryKey: ['dstack-versions', params],
    queryFn: () => fetchDstackVersions(params),
  })
}

export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: () => fetchUsers(),
  })
}

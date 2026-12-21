'use client'

import type {InfiniteData} from '@tanstack/react-query'
import {AlertTriangle, Loader2} from 'lucide-react'
import {parseAsArrayOf, parseAsString, useQueryStates} from 'nuqs'
import {useEffect} from 'react'
import {useInView} from 'react-intersection-observer'

import {AppFilters} from '@/components/app-filters'
import {Button} from '@/components/ui/button'
import type {PaginatedApps} from '@/lib/db-types'
import {useApps} from '@/lib/queries'
import {AppList} from './app-list'

export function HomeClient({username}: {username?: string} = {}) {
  const [{keyword, dstackVersions}] = useQueryStates({
    keyword: parseAsString.withDefault(''),
    dstackVersions: parseAsArrayOf(parseAsString).withDefault([]),
  })

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useApps(
    {
      sortBy: 'appName',
      keyword: keyword || undefined,
      dstackVersions: dstackVersions.length > 0 ? dstackVersions : undefined,
      username: username || undefined,
      perPage: 24,
    },
    {
      placeholderData: (
        previousData: InfiniteData<PaginatedApps, number> | undefined,
      ) => previousData,
    },
  )

  const apps = data?.apps ?? []
  const total = data?.total ?? 0
  const hasFilters = Boolean(keyword.trim()) || dstackVersions.length > 0

  const {ref: loadMoreRef, inView} = useInView({
    threshold: 0,
    rootMargin: '120px',
  })

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage()
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage])

  return (
    <div className="w-full space-y-8">
      <AppFilters
        username={username}
        isFetching={isFetching && !isFetchingNextPage}
      />

      {isLoading ? (
        <div className="flex flex-col items-center justify-center gap-4 py-24">
          <Loader2 className="h-10 w-10 animate-spin text-muted-foreground" />
          <p className="eyebrow text-muted-foreground">Loading applications…</p>
        </div>
      ) : isError && apps.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[4px] border border-border bg-card px-4 py-16 text-center">
          <AlertTriangle className="size-8 text-amber-600 dark:text-amber-400" />
          <h3 className="text-base font-semibold text-foreground">
            Failed to load applications
          </h3>
          <p className="max-w-md text-body-sm text-muted-foreground">
            Could not fetch the verified application registry. Please try again.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            className="mt-1 rounded-[4px]"
          >
            Retry
          </Button>
        </div>
      ) : (
        <div className="relative">
          <AppList apps={apps} hasFilters={hasFilters} total={total} />

          {hasNextPage && (
            <div ref={loadMoreRef} className="flex justify-center py-8">
              {isFetchingNextPage && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="text-sm">Loading more…</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

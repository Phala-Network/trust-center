import {type NextRequest, NextResponse} from 'next/server'

import {getApps} from '@/lib/db'

export async function GET(request: NextRequest) {
  const {searchParams} = request.nextUrl

  const keyword = searchParams.get('keyword') || undefined
  const appConfigType = searchParams.get('appConfigType') || undefined
  const username = searchParams.get('username') || undefined
  const dstackVersionsParam = searchParams.getAll('dstackVersions')
  const dstackVersions =
    dstackVersionsParam.length > 0 ? dstackVersionsParam : undefined

  const sortByParam = searchParams.get('sortBy')
  const sortBy =
    sortByParam === 'appName' ||
    sortByParam === 'taskCount' ||
    sortByParam === 'lastCreated'
      ? sortByParam
      : undefined

  const sortOrderParam = searchParams.get('sortOrder')
  const sortOrder =
    sortOrderParam === 'asc' || sortOrderParam === 'desc'
      ? sortOrderParam
      : undefined

  const pageParam = Number(searchParams.get('page'))
  const perPageParam = Number(searchParams.get('perPage'))

  const page = Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1
  const perPage =
    Number.isFinite(perPageParam) && perPageParam > 0 && perPageParam <= 100
      ? perPageParam
      : 24

  const data = await getApps({
    keyword,
    appConfigType,
    dstackVersions,
    username,
    sortBy,
    sortOrder,
    page,
    perPage,
  })

  return NextResponse.json(data, {
    headers: {'Cache-Control': 'no-store'},
  })
}

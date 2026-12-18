import {type NextRequest, NextResponse} from 'next/server'

import {getDstackVersions} from '@/lib/db'

export async function GET(request: NextRequest) {
  const {searchParams} = request.nextUrl
  const keyword = searchParams.get('keyword') || undefined
  const username = searchParams.get('username') || undefined

  const data = await getDstackVersions({keyword, username})

  return NextResponse.json(data, {
    headers: {'Cache-Control': 'no-store'},
  })
}

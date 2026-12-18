import {NextResponse} from 'next/server'

import {getUsers} from '@/lib/db'

export async function GET() {
  const data = await getUsers()

  return NextResponse.json(data, {
    headers: {'Cache-Control': 'no-store'},
  })
}

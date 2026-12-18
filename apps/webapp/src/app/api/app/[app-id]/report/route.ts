import {type NextRequest, NextResponse} from 'next/server'

import {addCorsHeaders, corsPreflight} from '@/lib/cors'
import {getPrivateReportLocation} from '@/lib/db'
import {fetchPrivateReportJson} from '@/lib/s3-server'

interface RouteParams {
  params: Promise<{
    'app-id': string
  }>
}

export async function OPTIONS(request: NextRequest) {
  return corsPreflight(request.headers.get('origin'))
}

export async function GET(request: NextRequest, {params}: RouteParams) {
  const {'app-id': appId} = await params
  const origin = request.headers.get('origin')
  const taskId = request.nextUrl.searchParams.get('taskId') || undefined

  const location = await getPrivateReportLocation(appId, taskId)
  if (!location) {
    const response = NextResponse.json({error: 'Report not found'}, {status: 404})
    response.headers.set('Cache-Control', 'no-store')
    return addCorsHeaders(response, origin)
  }

  const report = await fetchPrivateReportJson(location.s3Key)
  if (!report) {
    const response = NextResponse.json(
      {error: 'Report unavailable'},
      {status: 404},
    )
    response.headers.set('Cache-Control', 'no-store')
    return addCorsHeaders(response, origin)
  }

  const response = NextResponse.json(report)
  response.headers.set('Cache-Control', 'no-store')
  return addCorsHeaders(response, origin)
}

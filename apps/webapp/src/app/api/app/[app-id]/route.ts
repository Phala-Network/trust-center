import {type NextRequest, NextResponse} from 'next/server'

import {addCorsHeaders, corsPreflight} from '@/lib/cors'
import {getLatestReportedTaskForApp} from '@/lib/db'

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

  const task = await getLatestReportedTaskForApp(appId)

  if (!task) {
    const response = NextResponse.json({error: 'App not found'}, {status: 404})
    response.headers.set('Cache-Control', 'no-store')
    return addCorsHeaders(response, origin)
  }

  const response = NextResponse.json({
    id: appId,
    status: task.status,
    taskId: task.taskId,
    verificationFlags: task.verificationFlags,
    startedAt: task.startedAt,
    finishedAt: task.finishedAt,
  })
  response.headers.set('Cache-Control', 'no-store')
  return addCorsHeaders(response, origin)
}

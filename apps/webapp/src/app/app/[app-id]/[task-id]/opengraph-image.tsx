import {renderAppOgImage} from '@/lib/og/og-renderers'

export const runtime = 'nodejs'
export const alt = 'Trust Center App Verification'
export const size = {width: 1200, height: 630}
export const contentType = 'image/png'

interface PageProps {
  params: Promise<{'app-id': string; 'task-id': string}>
}

export default async function Image({params}: PageProps) {
  const {'app-id': appId} = await params
  return renderAppOgImage(appId)
}

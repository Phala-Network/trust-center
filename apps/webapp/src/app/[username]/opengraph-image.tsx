import {renderUserOgImage} from '@/lib/og/og-renderers'

export const runtime = 'nodejs'
export const alt = 'Trust Center Project'
export const size = {width: 1200, height: 630}
export const contentType = 'image/png'

interface PageProps {
  params: Promise<{username: string}>
}

export default async function Image({params}: PageProps) {
  const {username} = await params
  return renderUserOgImage(username)
}

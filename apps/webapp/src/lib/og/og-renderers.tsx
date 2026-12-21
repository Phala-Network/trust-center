import {ImageResponse} from 'next/og'

import {getApp, getApps, getUsers} from '@/lib/db'
import {
  OgAppCard,
  OgFallbackCard,
  OgUserCard,
  type OgVerificationItem,
} from './og-components'

const OG_SIZE = {width: 1200, height: 630}

const VERIFICATION_FLAGS: Array<{
  objectId: string
  item: OgVerificationItem
}> = [
  {objectId: 'app-cpu', item: {label: 'Intel TDX', icon: 'intel'}},
  {objectId: 'app-gpu', item: {label: 'NVIDIA CC', icon: 'nvidia'}},
  {objectId: 'app-os', item: {label: 'dstack OS', icon: 'dstack'}},
  {objectId: 'app-code', item: {label: 'Source Code', icon: 'source'}},
  {
    objectId: 'gateway-main',
    item: {label: 'Zero Trust HTTPS', icon: 'phala'},
  },
]

function resolveAbsoluteAvatarUrl(url?: string | null): string | null {
  if (!url) return null
  return url.startsWith('/') ? `https://trust.phala.com${url}` : url
}

export async function renderAppOgImage(appId: string) {
  const app = await getApp(appId)
  if (!app || app.task.status !== 'completed') {
    return new ImageResponse(<OgFallbackCard title="Report Not Available" />, {
      ...OG_SIZE,
    })
  }

  const displayName = app.profile?.displayName || app.appName
  const displayUser =
    app.workspaceProfile?.displayName || app.customUser || undefined
  const avatarUrl = resolveAbsoluteAvatarUrl(
    app.profile?.fullAvatarUrl || app.workspaceProfile?.fullAvatarUrl,
  )
  const objectSet = new Set(app.task.dataObjects || [])
  const verificationItems = VERIFICATION_FLAGS.filter(({objectId}) =>
    objectSet.has(objectId),
  ).map(({item}) => item)

  return new ImageResponse(
    <OgAppCard
      displayName={displayName}
      displayUser={displayUser}
      avatarUrl={avatarUrl}
      verificationItems={verificationItems}
    />,
    {...OG_SIZE},
  )
}

export async function renderUserOgImage(username: string) {
  const decodedUsername = decodeURIComponent(username)
  const [allUsers, appsData] = await Promise.all([
    getUsers(),
    getApps({
      username: decodedUsername,
      page: 1,
      perPage: 6,
      sortBy: 'appName',
    }),
  ])

  const profile = allUsers.find((u) => u.user === decodedUsername)
  if (!profile) {
    return new ImageResponse(<OgFallbackCard title="Project Not Found" />, {
      ...OG_SIZE,
    })
  }

  const apps = appsData.apps.slice(0, 6).map((app) => ({
    id: app.id,
    name: app.profile?.displayName || app.appName,
    avatarUrl: resolveAbsoluteAvatarUrl(
      app.profile?.fullAvatarUrl || app.workspaceProfile?.fullAvatarUrl,
    ),
  }))

  return new ImageResponse(
    <OgUserCard
      displayName={profile.displayName}
      count={profile.count}
      avatarUrl={resolveAbsoluteAvatarUrl(profile.avatarUrl)}
      apps={apps}
    />,
    {...OG_SIZE},
  )
}

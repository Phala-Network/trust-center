'use client'

import {ArrowUpRight, SearchX} from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import {memo} from 'react'

import {AppLogo} from '@/components/app-logo'
import {Avatar, AvatarFallback, AvatarImage} from '@/components/ui/avatar'
import {Badge} from '@/components/ui/badge'
import {getAppBadges} from '@/lib/app-badges'
import {type AppWithTask} from '@/lib/db-types'

const AppCard = memo(function AppCard({app}: {app: AppWithTask}) {
  const badges = getAppBadges(
    app.dstackVersion,
    app.chainId,
    app.kmsContractAddress,
    app.task.dataObjects,
  )

  const displayName = app.profile?.displayName || app.appName
  const displayOwner = app.workspaceProfile?.displayName || undefined
  const displayDomain = app.profile?.customDomain || app.domain
  const avatarUrl =
    app.profile?.fullAvatarUrl || app.workspaceProfile?.fullAvatarUrl

  return (
    <Link
      href={`/app/${app.id}`}
      className="group relative flex flex-col overflow-hidden rounded-[4px] border border-border bg-card transition-colors hover:border-primary-700 dark:hover:border-primary"
    >
      {/* Top schematic lime verification rail on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] origin-left scale-x-0 bg-primary transition-transform duration-300 ease-out group-hover:scale-x-100"
      />

      {/* Identity row */}
      <div className="border-border border-b p-4">
        <div className="flex items-start gap-3">
          {avatarUrl ? (
            <Avatar className="size-12 shrink-0 rounded-[4px] border border-border">
              <AvatarImage
                src={avatarUrl}
                alt={displayName}
                className="object-contain"
              />
              <AvatarFallback className="rounded-[4px] font-mono text-xs">
                {displayName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
          ) : (
            <AppLogo
              appId={app.id}
              appName={displayName}
              size="md"
              className="size-12 shrink-0"
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2">
              {displayOwner ? (
                <p className="eyebrow text-muted-foreground">{displayOwner}</p>
              ) : (
                <span className="eyebrow text-muted-foreground">App</span>
              )}
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-primary-800 dark:text-primary">
                <span className="relative flex size-1.5 items-center justify-center">
                  <span className="absolute inline-flex size-full animate-[approval-ring-ripple_2.6s_cubic-bezier(0.22,1,0.36,1)_infinite] rounded-full bg-primary/70" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-primary-600 dark:bg-primary" />
                </span>
                <ArrowUpRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
              </span>
            </div>
            <h3 className="mt-0.5 break-words font-display text-lg leading-snug text-foreground">
              {displayName}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {badges.versionBadge.show && (
                <Badge
                  variant="secondary"
                  className="flex h-5 items-center gap-1.5 rounded-[4px] px-2 font-mono text-[11px]"
                >
                  <Image
                    src="/dstack.svg"
                    alt="dstack"
                    width={36}
                    height={10}
                    className="opacity-70 dark:hidden"
                  />
                  <Image
                    src="/dstack_dark.svg"
                    alt="dstack"
                    width={36}
                    height={10}
                    className="hidden opacity-70 dark:block"
                  />
                  <span>{badges.versionBadge.fullVersion}</span>
                </Badge>
              )}
              {badges.kmsBadge.show && (
                <Badge
                  variant="outline"
                  className="h-5 rounded-[4px] px-2 font-mono text-[11px] uppercase"
                >
                  {badges.kmsBadge.text}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Metadata grid — teehouse rule: wrap cleanly instead of silently clipping */}
      <dl className="mt-auto divide-y divide-border">
        <div className="flex items-baseline gap-3 px-4 py-2 text-xs">
          <dt className="w-[72px] shrink-0 font-mono text-[11px] uppercase text-muted-foreground">
            Domain
          </dt>
          <dd className="min-w-0 flex-1 text-foreground [overflow-wrap:anywhere]">
            {displayDomain}
          </dd>
        </div>
        <div className="flex items-baseline gap-3 px-4 py-2 text-xs">
          <dt className="w-[72px] shrink-0 font-mono text-[11px] uppercase text-muted-foreground">
            Contract
          </dt>
          <dd
            className="min-w-0 flex-1 break-all font-mono text-xs text-foreground"
            title={app.contractAddress}
          >
            {app.contractAddress}
          </dd>
        </div>
        <div className="flex items-baseline gap-3 px-4 py-2 text-xs">
          <dt className="w-[72px] shrink-0 font-mono text-[11px] uppercase text-muted-foreground">
            Verified
          </dt>
          <dd
            suppressHydrationWarning
            className="min-w-0 flex-1 font-mono text-xs tabular-nums text-muted-foreground"
          >
            {new Date(app.task.createdAt).toLocaleString('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
            })}
          </dd>
        </div>
      </dl>
    </Link>
  )
})

interface AppListProps {
  apps: AppWithTask[]
  hasFilters?: boolean
  total?: number
}

export function AppList({apps, hasFilters = false, total}: AppListProps) {
  if (apps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[4px] border border-border bg-card px-4 py-20 text-center">
        <div className="mb-5 rounded-[4px] border border-border bg-muted/40 p-4">
          <SearchX className="size-8 text-muted-foreground" />
        </div>
        <h3 className="mb-2 text-base font-semibold text-foreground">
          {hasFilters ? 'No matches found' : 'No applications yet'}
        </h3>
        <p className="max-w-md text-body-sm text-muted-foreground">
          {hasFilters
            ? "Try adjusting your search terms or filters to find what you're looking for."
            : 'No verified applications are available at the moment.'}
        </p>
      </div>
    )
  }

  const displayTotal = Number(total ?? apps.length)

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-between">
        <p className="eyebrow text-muted-foreground">
          {apps.length === displayTotal ? (
            <>
              {displayTotal}{' '}
              {displayTotal === 1 ? 'application' : 'applications'}{' '}
              {hasFilters && 'found'}
            </>
          ) : (
            <>
              Showing {apps.length} of {displayTotal}{' '}
              {displayTotal === 1 ? 'application' : 'applications'}{' '}
              {hasFilters && 'found'}
            </>
          )}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {apps.map((app) => (
          <AppCard key={app.id} app={app} />
        ))}
      </div>
    </div>
  )
}

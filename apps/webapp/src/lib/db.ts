import 'server-only'

import {
  alias,
  and,
  appsTable,
  createDbConnection,
  desc,
  eq,
  or,
  profilesTable,
  sql,
  type VerificationFlags,
  type VerificationTaskStatus,
  verificationTasksTable,
} from '@phala/trust-center-db'
import {cache} from 'react'

import {env} from '@/env'
import type {
  App,
  AppProfile,
  AppWithTask,
  DstackVersionCount,
  FeaturedUserCount,
  LandingStats,
  PaginatedApps,
  ProfileDisplay,
  TaskApiInfo,
  TaskWithCounts,
  WorkspaceProfile,
} from './db-types'
import {
  FEATURED_BUILDERS,
  FEATURED_BUILDERS_MAP,
  isStaticBuilder,
  isWorkspaceBuilder,
} from './featured-builders'

export type {
  App,
  AppProfile,
  AppWithTask,
  DstackVersionCount,
  FeaturedUserCount,
  LandingStats,
  PaginatedApps,
  ProfileDisplay,
  TaskApiInfo,
  TaskWithCounts,
  WorkspaceProfile,
}

// Create database connection
const db = createDbConnection(env.DATABASE_POSTGRES_URL)

// Avatar base URL for Phala Cloud R2
const AVATAR_BASE_URL = 'https://cloud-r2.phala.com'

// Hidden apps are never served on any public route (fail-closed)
const isHiddenApp = (app: {deleted: boolean; isPublic: boolean}) =>
  !app.isPublic || app.deleted

function escapeIlikePattern(raw: string): string {
  return raw.trim().replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

const appProfileTable = alias(profilesTable, 'app_profile')
const workspaceProfileTable = alias(profilesTable, 'workspace_profile')

const profileSelection = {
  task: verificationTasksTable,
  app: appsTable,
  appProfile: appProfileTable,
  workspaceProfile: workspaceProfileTable,
}

function buildProfileDisplay(
  profile: typeof profilesTable.$inferSelect | null,
  overrideAvatarUrl?: string | null,
): ProfileDisplay | null {
  if (!profile) return null

  const avatarUrl = overrideAvatarUrl ?? profile.avatarUrl
  const fullAvatarUrl = avatarUrl
    ? avatarUrl.startsWith('/')
      ? avatarUrl
      : `${AVATAR_BASE_URL}/${avatarUrl}`
    : null

  return {
    displayName: profile.displayName,
    avatarUrl,
    fullAvatarUrl,
    description: profile.description || undefined,
    customDomain: profile.customDomain || undefined,
  }
}

function resultToAppWithTask(result: {
  task: typeof verificationTasksTable.$inferSelect
  app: typeof appsTable.$inferSelect
  appProfile: typeof profilesTable.$inferSelect | null
  workspaceProfile: typeof profilesTable.$inferSelect | null
}): AppWithTask {
  const taskData = result.task
  const appData = result.app
  const appProfile = result.appProfile
  const workspaceProfile = result.workspaceProfile

  let finalWorkspaceProfile = workspaceProfile

  if (appData.customUser) {
    const featuredBuilder = FEATURED_BUILDERS_MAP.get(appData.customUser)

    if (featuredBuilder) {
      if (isWorkspaceBuilder(featuredBuilder)) {
        if (
          workspaceProfile &&
          appData.workspaceId === featuredBuilder.workspaceId
        ) {
          finalWorkspaceProfile = workspaceProfile
        }
      } else if (isStaticBuilder(featuredBuilder)) {
        finalWorkspaceProfile = {
          id: '0',
          entityType: 'workspace',
          entityId: 0,
          displayName: featuredBuilder.displayName,
          avatarUrl: featuredBuilder.logoUrl,
          description: null,
          customDomain: null,
          createdAt: new Date(),
          updatedAt: null,
        }
      }
    }
  }

  const avatarUrl =
    appProfile?.avatarUrl || finalWorkspaceProfile?.avatarUrl || null

  const app: App = {
    id: appData.id,
    appName: appData.appName,
    appConfigType: appData.appConfigType as 'redpill' | 'phala_cloud',
    contractAddress: appData.contractAddress,
    domain: appData.domain,
    dstackVersion: appData.dstackVersion,
    chainId: appData.chainId ?? null,
    kmsContractAddress: appData.kmsContractAddress ?? null,
    isPublic: appData.isPublic,
    deleted: appData.deleted,
    customUser: appData.customUser,
    createdAt: appData.createdAt.toISOString(),
    updatedAt: appData.updatedAt?.toISOString() ?? null,
    lastSyncedAt: appData.lastSyncedAt?.toISOString() ?? null,
    profile: buildProfileDisplay(appProfile, avatarUrl),
    workspaceProfile: buildProfileDisplay(finalWorkspaceProfile),
  }

  const task: TaskWithCounts = {
    id: taskData.id,
    appId: taskData.appId,
    appName: appData.appName,
    appConfigType: appData.appConfigType as 'redpill' | 'phala_cloud',
    contractAddress: appData.contractAddress,
    domain: appData.domain,
    verificationFlags: taskData.verificationFlags as VerificationFlags | null,
    status: taskData.status,
    createdAt: taskData.createdAt.toISOString(),
    startedAt: taskData.startedAt?.toISOString() ?? null,
    finishedAt: taskData.finishedAt?.toISOString() ?? null,
    dstackVersion: appData.dstackVersion ?? null,
    dataObjectsCount: Array.isArray(taskData.dataObjects)
      ? taskData.dataObjects.length
      : 0,
    dataObjects: Array.isArray(taskData.dataObjects)
      ? (taskData.dataObjects as string[])
      : null,
    isPublic: appData.isPublic,
  }

  return {...app, task}
}

export async function getApps(params?: {
  keyword?: string
  appConfigType?: string
  dstackVersions?: string[]
  username?: string
  sortBy?: 'appName' | 'taskCount' | 'lastCreated'
  sortOrder?: 'asc' | 'desc'
  page?: number
  perPage?: number
}): Promise<PaginatedApps> {
  const appConditions = [
    eq(appsTable.isPublic, true),
    eq(appsTable.deleted, false),
  ]

  if (params?.dstackVersions && params.dstackVersions.length > 0) {
    appConditions.push(
      sql`${appsTable.dstackVersion} IN (${sql.join(
        params.dstackVersions.map((v) => sql`${v}`),
        sql`, `,
      )})`,
    )
  }

  if (params?.appConfigType) {
    appConditions.push(
      eq(
        appsTable.appConfigType,
        params.appConfigType as 'redpill' | 'phala_cloud',
      ),
    )
  }

  const trimmedKeyword = params?.keyword?.trim()
  if (trimmedKeyword) {
    const likePattern = `%${escapeIlikePattern(trimmedKeyword)}%`
    appConditions.push(
      or(
        sql`${appsTable.appName} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.id} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.domain} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.contractAddress} ILIKE ${likePattern} ESCAPE '\\'`,
      )!,
    )
  }

  if (params?.username) {
    const builder = FEATURED_BUILDERS_MAP.get(params.username)
    if (!builder) {
      return {
        apps: [],
        total: 0,
        page: params?.page ?? 1,
        perPage: params?.perPage ?? 24,
        hasMore: false,
      }
    }

    if (isStaticBuilder(builder)) {
      appConditions.push(eq(appsTable.customUser, builder.slug))
    } else if (isWorkspaceBuilder(builder)) {
      appConditions.push(eq(appsTable.workspaceId, builder.workspaceId))
    }
  }

  const latestTasks = db.$with('latest_tasks').as(
    db
      .select({
        appId: verificationTasksTable.appId,
        maxCreatedAt: sql<string>`max(${verificationTasksTable.createdAt})`.as(
          'maxCreatedAt',
        ),
      })
      .from(verificationTasksTable)
      .where(eq(verificationTasksTable.status, 'completed'))
      .groupBy(verificationTasksTable.appId),
  )

  const page = params?.page ?? 1
  const perPage = params?.perPage ?? 24
  const offset = (page - 1) * perPage

  const [countResult, results] = await Promise.all([
    db
      .with(latestTasks)
      .select({
        count: sql<number>`count(distinct ${appsTable.id})::int`.as('count'),
      })
      .from(appsTable)
      .innerJoin(latestTasks, eq(appsTable.id, latestTasks.appId))
      .where(and(...appConditions)),
    db
      .with(latestTasks)
      .select(profileSelection)
      .from(appsTable)
      .innerJoin(latestTasks, eq(appsTable.id, latestTasks.appId))
      .innerJoin(
        verificationTasksTable,
        and(
          eq(verificationTasksTable.appId, latestTasks.appId),
          eq(verificationTasksTable.createdAt, latestTasks.maxCreatedAt),
        ),
      )
      .leftJoin(
        appProfileTable,
        and(
          eq(appProfileTable.entityType, 'app'),
          eq(appProfileTable.entityId, appsTable.profileId),
        ),
      )
      .leftJoin(
        workspaceProfileTable,
        and(
          eq(workspaceProfileTable.entityType, 'workspace'),
          eq(workspaceProfileTable.entityId, appsTable.workspaceId),
        ),
      )
      .where(and(...appConditions))
      .orderBy(
        ...(() => {
          if (!params?.username) {
            return [
              sql`CASE
                WHEN ${appsTable.customUser} IS NOT NULL THEN 0
                WHEN ${workspaceProfileTable.displayName} IS NOT NULL THEN 1
                WHEN ${appProfileTable.displayName} IS NOT NULL THEN 2
                ELSE 3
              END`,
              desc(verificationTasksTable.createdAt),
              appsTable.id,
            ]
          } else {
            const sortBy = params?.sortBy || 'appName'
            const sortOrder = params?.sortOrder || 'asc'

            const primarySort = (() => {
              switch (sortBy) {
                case 'appName':
                  return sortOrder === 'asc'
                    ? sql`lower(${appsTable.appName})`
                    : desc(sql`lower(${appsTable.appName})`)
                case 'taskCount':
                case 'lastCreated':
                  return sortOrder === 'asc'
                    ? verificationTasksTable.createdAt
                    : desc(verificationTasksTable.createdAt)
                default:
                  return desc(verificationTasksTable.createdAt)
              }
            })()

            return [primarySort, appsTable.id]
          }
        })(),
      )
      .limit(perPage)
      .offset(offset),
  ])

  const total = Number(countResult[0]?.count ?? 0)

  if (total === 0) {
    return {
      apps: [],
      total: 0,
      page,
      perPage,
      hasMore: false,
    }
  }

  const apps = results.map(resultToAppWithTask)
  const hasMore = offset + apps.length < total

  return {
    apps,
    total,
    page,
    perPage,
    hasMore,
  }
}

export async function getDstackVersions(params?: {
  keyword?: string
  username?: string
}): Promise<DstackVersionCount[]> {
  const latestTasks = db.$with('latest_tasks').as(
    db
      .select({
        appId: verificationTasksTable.appId,
        maxCreatedAt: sql<string>`max(${verificationTasksTable.createdAt})`.as(
          'maxCreatedAt',
        ),
      })
      .from(verificationTasksTable)
      .where(eq(verificationTasksTable.status, 'completed'))
      .groupBy(verificationTasksTable.appId),
  )

  const conditions = [
    eq(appsTable.isPublic, true),
    eq(appsTable.deleted, false),
    sql`${appsTable.dstackVersion} IS NOT NULL`,
  ]

  const trimmedVerKeyword = params?.keyword?.trim()
  if (trimmedVerKeyword) {
    const likePattern = `%${escapeIlikePattern(trimmedVerKeyword)}%`
    conditions.push(
      or(
        sql`${appsTable.appName} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.id} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.domain} ILIKE ${likePattern} ESCAPE '\\'`,
        sql`${appsTable.contractAddress} ILIKE ${likePattern} ESCAPE '\\'`,
      )!,
    )
  }

  if (params?.username) {
    const builder = FEATURED_BUILDERS_MAP.get(params.username)
    if (!builder) return []

    if (isStaticBuilder(builder)) {
      conditions.push(eq(appsTable.customUser, builder.slug))
    } else if (isWorkspaceBuilder(builder)) {
      conditions.push(eq(appsTable.workspaceId, builder.workspaceId))
    }
  }

  const results = await db
    .with(latestTasks)
    .select({
      version: appsTable.dstackVersion,
      count: sql<number>`count(distinct ${appsTable.id})::int`.as('count'),
    })
    .from(appsTable)
    .innerJoin(latestTasks, eq(appsTable.id, latestTasks.appId))
    .where(and(...conditions))
    .groupBy(appsTable.dstackVersion)
    .orderBy(appsTable.dstackVersion)

  return results.map((row) => ({
    version: row.version!,
    count: row.count,
  }))
}

export const getUsers = cache(async function getUsers(): Promise<
  FeaturedUserCount[]
> {
  const latestTasks = db.$with('latest_tasks').as(
    db
      .select({
        appId: verificationTasksTable.appId,
        maxCreatedAt: sql<string>`max(${verificationTasksTable.createdAt})`.as(
          'maxCreatedAt',
        ),
      })
      .from(verificationTasksTable)
      .where(eq(verificationTasksTable.status, 'completed'))
      .groupBy(verificationTasksTable.appId),
  )

  const staticBuilderSlugs = FEATURED_BUILDERS.filter(isStaticBuilder).map(
    (b) => b.slug,
  )

  const workspaceBuilderIds = FEATURED_BUILDERS.filter(isWorkspaceBuilder).map(
    (b) => b.workspaceId,
  )

  const staticBuilderCounts =
    staticBuilderSlugs.length > 0
      ? await db
          .with(latestTasks)
          .select({
            customUser: appsTable.customUser,
            count: sql<number>`count(distinct ${appsTable.id})::int`.as(
              'count',
            ),
          })
          .from(appsTable)
          .innerJoin(latestTasks, eq(appsTable.id, latestTasks.appId))
          .where(
            and(
              eq(appsTable.isPublic, true),
              eq(appsTable.deleted, false),
              sql`${appsTable.customUser} IN (${sql.join(
                staticBuilderSlugs.map((slug) => sql`${slug}`),
                sql`, `,
              )})`,
            ),
          )
          .groupBy(appsTable.customUser)
      : []

  const workspaceBuilderCounts =
    workspaceBuilderIds.length > 0
      ? await db
          .with(latestTasks)
          .select({
            workspaceId: appsTable.workspaceId,
            count: sql<number>`count(distinct ${appsTable.id})::int`.as(
              'count',
            ),
          })
          .from(appsTable)
          .innerJoin(latestTasks, eq(appsTable.id, latestTasks.appId))
          .where(
            and(
              eq(appsTable.isPublic, true),
              eq(appsTable.deleted, false),
              sql`${appsTable.workspaceId} IN (${sql.join(
                workspaceBuilderIds.map((id) => sql`${id}`),
                sql`, `,
              )})`,
            ),
          )
          .groupBy(appsTable.workspaceId)
      : []

  const customUserCountMap = new Map<string, number>()
  const workspaceIdCountMap = new Map<number, number>()

  for (const row of staticBuilderCounts) {
    if (row.customUser) {
      customUserCountMap.set(row.customUser, row.count)
    }
  }

  for (const row of workspaceBuilderCounts) {
    workspaceIdCountMap.set(row.workspaceId, row.count)
  }

  const workspaceProfiles =
    workspaceBuilderIds.length > 0
      ? await db
          .select({
            entityId: profilesTable.entityId,
            displayName: profilesTable.displayName,
            avatarUrl: profilesTable.avatarUrl,
          })
          .from(profilesTable)
          .where(
            and(
              eq(profilesTable.entityType, 'workspace'),
              sql`${profilesTable.entityId} IN (${sql.join(
                workspaceBuilderIds.map((id) => sql`${id}`),
                sql`, `,
              )})`,
            ),
          )
      : []

  const workspaceProfileMap = new Map<
    number,
    {displayName: string; avatarUrl: string | null}
  >()
  for (const profile of workspaceProfiles) {
    if (profile.displayName) {
      workspaceProfileMap.set(profile.entityId, {
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
      })
    }
  }

  const owners: FeaturedUserCount[] = []

  for (const builder of FEATURED_BUILDERS) {
    let displayName: string
    let avatarUrl: string | null
    let appCount: number

    if (isStaticBuilder(builder)) {
      displayName = builder.displayName
      avatarUrl = builder.logoUrl
      appCount = customUserCountMap.get(builder.slug) || 0
    } else if (isWorkspaceBuilder(builder)) {
      const profile = workspaceProfileMap.get(builder.workspaceId)
      if (!profile || !profile.displayName) {
        continue
      }

      displayName = profile.displayName
      const rawAvatarUrl = profile.avatarUrl
      avatarUrl = rawAvatarUrl
        ? rawAvatarUrl.startsWith('/')
          ? rawAvatarUrl
          : `${AVATAR_BASE_URL}/${rawAvatarUrl}`
        : null
      appCount = workspaceIdCountMap.get(builder.workspaceId) || 0
    } else {
      continue
    }

    if (appCount > 0) {
      owners.push({
        user: builder.slug,
        displayName,
        count: appCount,
        avatarUrl,
      })
    }
  }

  return owners
})

export const getApp = cache(async function getApp(
  appId: string,
): Promise<AppWithTask | null> {
  const results = await db
    .select(profileSelection)
    .from(appsTable)
    .innerJoin(
      verificationTasksTable,
      and(
        eq(verificationTasksTable.appId, appsTable.id),
        eq(verificationTasksTable.status, 'completed'),
      ),
    )
    .leftJoin(
      appProfileTable,
      and(
        eq(appProfileTable.entityType, 'app'),
        eq(appProfileTable.entityId, appsTable.profileId),
      ),
    )
    .leftJoin(
      workspaceProfileTable,
      and(
        eq(workspaceProfileTable.entityType, 'workspace'),
        eq(workspaceProfileTable.entityId, appsTable.workspaceId),
      ),
    )
    .where(eq(appsTable.id, appId))
    .orderBy(desc(verificationTasksTable.createdAt))
    .limit(1)

  const result = results[0]
  if (!result || isHiddenApp(result.app)) {
    return null
  }

  return resultToAppWithTask(result)
})

export async function getTaskById(taskId: string): Promise<AppWithTask | null> {
  const task = await db
    .select()
    .from(verificationTasksTable)
    .where(eq(verificationTasksTable.id, taskId))
    .limit(1)

  if (!task[0] || !task[0].appId) {
    return null
  }

  const results = await db
    .select(profileSelection)
    .from(appsTable)
    .innerJoin(
      verificationTasksTable,
      and(
        eq(verificationTasksTable.appId, appsTable.id),
        eq(verificationTasksTable.id, taskId),
      ),
    )
    .leftJoin(
      appProfileTable,
      and(
        eq(appProfileTable.entityType, 'app'),
        eq(appProfileTable.entityId, appsTable.profileId),
      ),
    )
    .leftJoin(
      workspaceProfileTable,
      and(
        eq(workspaceProfileTable.entityType, 'workspace'),
        eq(workspaceProfileTable.entityId, appsTable.workspaceId),
      ),
    )
    .where(eq(appsTable.id, task[0].appId))
    .limit(1)

  const result = results[0]
  return result && !isHiddenApp(result.app) ? resultToAppWithTask(result) : null
}

export async function getTask(
  appId: string,
  taskId: string,
): Promise<AppWithTask | null> {
  const results = await db
    .select(profileSelection)
    .from(appsTable)
    .innerJoin(
      verificationTasksTable,
      and(
        eq(verificationTasksTable.appId, appsTable.id),
        eq(verificationTasksTable.id, taskId),
      ),
    )
    .leftJoin(
      appProfileTable,
      and(
        eq(appProfileTable.entityType, 'app'),
        eq(appProfileTable.entityId, appsTable.profileId),
      ),
    )
    .leftJoin(
      workspaceProfileTable,
      and(
        eq(workspaceProfileTable.entityType, 'workspace'),
        eq(workspaceProfileTable.entityId, appsTable.workspaceId),
      ),
    )
    .where(eq(appsTable.id, appId))
    .limit(1)

  const result = results[0]
  return result && !isHiddenApp(result.app) ? resultToAppWithTask(result) : null
}

const taskApiSelection = {
  id: verificationTasksTable.id,
  appId: verificationTasksTable.appId,
  status: verificationTasksTable.status,
  verificationFlags: verificationTasksTable.verificationFlags,
  createdAt: verificationTasksTable.createdAt,
  startedAt: verificationTasksTable.startedAt,
  finishedAt: verificationTasksTable.finishedAt,
}

function toTaskApiInfo(row: {
  id: string
  appId: string
  status: VerificationTaskStatus
  verificationFlags: unknown
  createdAt: Date
  startedAt: Date | null
  finishedAt: Date | null
}): TaskApiInfo {
  return {
    taskId: row.id,
    appId: row.appId,
    status: row.status,
    verificationFlags:
      (row.verificationFlags as VerificationFlags | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
  }
}

async function fetchLatestTaskByStatus(
  appId: string,
  status: VerificationTaskStatus,
): Promise<TaskApiInfo | null> {
  const rows = await db
    .select(taskApiSelection)
    .from(verificationTasksTable)
    .where(
      and(
        eq(verificationTasksTable.appId, appId),
        eq(verificationTasksTable.status, status),
      ),
    )
    .orderBy(desc(verificationTasksTable.createdAt))
    .limit(1)

  return rows[0] ? toTaskApiInfo(rows[0]) : null
}

// Fail-closed: missing or unlisted/unopted/deleted apps are hidden.
export async function isHiddenAppId(appId: string): Promise<boolean> {
  const [row] = await db
    .select({
      deleted: appsTable.deleted,
      isPublic: appsTable.isPublic,
    })
    .from(appsTable)
    .where(eq(appsTable.id, appId))
    .limit(1)
  return row ? isHiddenApp(row) : true
}

export async function getPrivateReportLocation(
  appId: string,
  taskId?: string,
): Promise<{s3Key: string; taskId: string} | null> {
  if (await isHiddenAppId(appId)) return null

  const conditions = [
    eq(verificationTasksTable.appId, appId),
    eq(verificationTasksTable.status, 'completed'),
  ]
  if (taskId) {
    conditions.push(eq(verificationTasksTable.id, taskId))
  }

  const [row] = await db
    .select({
      id: verificationTasksTable.id,
      s3Key: verificationTasksTable.s3Key,
    })
    .from(verificationTasksTable)
    .where(and(...conditions))
    .orderBy(desc(verificationTasksTable.createdAt))
    .limit(1)

  if (!row?.s3Key) return null
  return {
    s3Key: row.s3Key,
    taskId: row.id,
  }
}

export async function getLatestReportedTaskForApp(
  appId: string,
): Promise<TaskApiInfo | null> {
  if (await isHiddenAppId(appId)) return null
  const completed = await fetchLatestTaskByStatus(appId, 'completed')
  if (completed) return completed
  return fetchLatestTaskByStatus(appId, 'failed')
}

export async function getTaskApiInfoById(
  taskId: string,
): Promise<TaskApiInfo | null> {
  const rows = await db
    .select(taskApiSelection)
    .from(verificationTasksTable)
    .where(eq(verificationTasksTable.id, taskId))
    .limit(1)

  const task = rows[0]
  if (!task || (await isHiddenAppId(task.appId))) return null
  return toTaskApiInfo(task)
}

export async function getLandingStats(): Promise<LandingStats> {
  const [[appsRow], [tasksRow], [versionsRow]] = await Promise.all([
    db
      .select({count: sql<number>`count(distinct ${appsTable.id})::int`})
      .from(appsTable)
      .innerJoin(
        verificationTasksTable,
        eq(verificationTasksTable.appId, appsTable.id),
      )
      .where(
        and(
          eq(appsTable.isPublic, true),
          eq(appsTable.deleted, false),
          eq(verificationTasksTable.status, 'completed'),
        ),
      ),
    db
      .select({count: sql<number>`count(*)::int`})
      .from(verificationTasksTable)
      .innerJoin(appsTable, eq(verificationTasksTable.appId, appsTable.id))
      .where(
        and(
          eq(appsTable.isPublic, true),
          eq(appsTable.deleted, false),
          eq(verificationTasksTable.status, 'completed'),
        ),
      ),
    db
      .select({
        count: sql<number>`count(distinct ${appsTable.dstackVersion})::int`,
      })
      .from(appsTable)
      .where(
        and(
          eq(appsTable.isPublic, true),
          eq(appsTable.deleted, false),
          sql`${appsTable.dstackVersion} IS NOT NULL`,
        ),
      ),
  ])

  return {
    verifiedApps: Number(appsRow?.count ?? 0),
    completedTasks: Number(tasksRow?.count ?? 0),
    dstackVersions: Number(versionsRow?.count ?? 0),
  }
}

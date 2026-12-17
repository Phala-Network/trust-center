import {
  and,
  appsTable,
  createDbConnection,
  desc,
  eq,
  verificationTasksTable,
} from '@phala/trust-center-db'

const isHiddenApp = (app: {
  deleted: boolean
  isPublic: boolean
  flagPublicTcbinfo: boolean
}) => !app.isPublic || !app.flagPublicTcbinfo || app.deleted

export interface CloudAppStatus {
  // We know this app at all (apps row exists, or a task row exists)
  present: boolean
  // apps.isPublic — the listed flag as last received from Phala Cloud
  listed: boolean
  deleted: boolean
  // Unlisted and deleted-without-profile apps are not served on any per-app
  // route (so `indexed` is false for them)
  hidden: boolean
  hasCompletedTask: boolean
  lastIndexedAt: string | null
  latestTask: {
    taskId: string
    status: string
    finishedAt: string | null
    errorMessage: string | null
  } | null
}

export interface CloudStatusService {
  getStatus: (appId: string) => Promise<CloudAppStatus>
}

export function createCloudStatusService(
  databaseUrl: string,
): CloudStatusService {
  const db = createDbConnection(databaseUrl)

  const getStatus = async (appId: string): Promise<CloudAppStatus> => {
    const [appResult, completed, latest] = await Promise.all([
      db
        .select({
          id: appsTable.id,
          isPublic: appsTable.isPublic,
          flagPublicTcbinfo: appsTable.flagPublicTcbinfo,
          deleted: appsTable.deleted,
        })
        .from(appsTable)
        .where(eq(appsTable.id, appId))
        .limit(1),
      db
        .select({finishedAt: verificationTasksTable.finishedAt})
        .from(verificationTasksTable)
        .where(
          and(
            eq(verificationTasksTable.appId, appId),
            eq(verificationTasksTable.status, 'completed'),
          ),
        )
        .orderBy(desc(verificationTasksTable.createdAt))
        .limit(1),
      db
        .select({
          taskId: verificationTasksTable.id,
          status: verificationTasksTable.status,
          finishedAt: verificationTasksTable.finishedAt,
          errorMessage: verificationTasksTable.errorMessage,
        })
        .from(verificationTasksTable)
        .where(eq(verificationTasksTable.appId, appId))
        .orderBy(desc(verificationTasksTable.createdAt))
        .limit(1),
    ])

    const app = appResult[0]
    const latestTask = latest[0]
      ? {
          taskId: latest[0].taskId,
          status: latest[0].status,
          finishedAt: latest[0].finishedAt?.toISOString() ?? null,
          errorMessage: latest[0].errorMessage,
        }
      : null

    return {
      present: Boolean(app) || Boolean(latestTask),
      listed: app?.isPublic ?? false,
      deleted: app?.deleted ?? false,
      hidden: app ? isHiddenApp(app) : true,
      hasCompletedTask: Boolean(completed[0]),
      lastIndexedAt: completed[0]?.finishedAt?.toISOString() ?? null,
      latestTask,
    }
  }

  return {getStatus}
}

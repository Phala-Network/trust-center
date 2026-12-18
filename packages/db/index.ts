import {drizzle} from 'drizzle-orm/postgres-js'

const dbPool = new Map<string, ReturnType<typeof drizzle>>()

export function createDbConnection(databaseUrl: string) {
  let db = dbPool.get(databaseUrl)
  if (!db) {
    db = drizzle(databaseUrl, {casing: 'snake_case'})
    dbPool.set(databaseUrl, db)
  }
  return db
}

export type DbConnection = ReturnType<typeof createDbConnection>
export type DbTransaction = Parameters<
  Parameters<DbConnection['transaction']>[0]
>[0]
export type DbExecutor = DbConnection | DbTransaction

export * from 'drizzle-orm'
export {alias} from 'drizzle-orm/pg-core'

export * from './schema'

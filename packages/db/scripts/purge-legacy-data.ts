import {S3Client} from 'bun'
import {isNotNull, sql} from 'drizzle-orm'
import {
  appsTable,
  createDbConnection,
  profilesTable,
  verificationTasksTable,
} from '../index'

const args = new Set(process.argv.slice(2))
const execute = args.has('--execute')
const purgeS3 = args.has('--purge-s3')

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    console.error('DATABASE_URL environment variable is required')
    process.exit(1)
  }

  const db = createDbConnection(databaseUrl)

  const [taskCountRow] = await db
    .select({count: sql<number>`count(*)::int`})
    .from(verificationTasksTable)
  const [appCountRow] = await db
    .select({count: sql<number>`count(*)::int`})
    .from(appsTable)
  const [profileCountRow] = await db
    .select({count: sql<number>`count(*)::int`})
    .from(profilesTable)

  const s3Rows = await db
    .select({s3Key: verificationTasksTable.s3Key})
    .from(verificationTasksTable)
    .where(isNotNull(verificationTasksTable.s3Key))

  const s3Keys = Array.from(
    new Set(
      s3Rows
        .map((row) => row.s3Key)
        .filter((key): key is string => Boolean(key)),
    ),
  )

  console.log('Legacy data purge summary:')
  console.log(`  verification_tasks: ${taskCountRow?.count ?? 0}`)
  console.log(`  apps:               ${appCountRow?.count ?? 0}`)
  console.log(`  profiles:           ${profileCountRow?.count ?? 0}`)
  console.log(`  s3_key objects:     ${s3Keys.length}`)
  console.log(`  mode:               ${execute ? 'EXECUTE' : 'DRY RUN'}`)
  console.log(`  purge S3:           ${purgeS3 ? 'YES' : 'NO'}`)

  if (!execute) {
    console.log(
      '\n[DRY RUN] No changes made. Pass --execute to wipe verification_tasks, apps, and profiles (add --purge-s3 to delete S3 objects first).',
    )
    process.exit(0)
  }

  if (purgeS3 && s3Keys.length > 0) {
    const endpoint = process.env.S3_ENDPOINT
    const accessKeyId = process.env.S3_ACCESS_KEY_ID
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY
    const bucket = process.env.S3_BUCKET

    if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
      console.error(
        'S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_BUCKET are required when --purge-s3 is set',
      )
      process.exit(1)
    }

    const client = new S3Client({
      endpoint,
      accessKeyId,
      secretAccessKey,
      bucket,
    })

    let deletedS3 = 0
    let failedS3 = 0
    for (const key of s3Keys) {
      try {
        await client.delete(key)
        deletedS3++
      } catch (err) {
        failedS3++
        console.error(
          `Failed to delete S3 object ${key}:`,
          err instanceof Error ? err.message : String(err),
        )
      }
    }
    console.log(
      `Purged S3 objects: deleted=${deletedS3}, failed=${failedS3}`,
    )
  }

  await db.transaction(async (tx) => {
    await tx.delete(verificationTasksTable)
    await tx.delete(appsTable)
    await tx.delete(profilesTable)
  })

  console.log('Successfully wiped verification_tasks, apps, and profiles.')
  process.exit(0)
}

main().catch((err) => {
  console.error('Purge failed:', err instanceof Error ? err.message : String(err))
  process.exit(1)
})

import type {
  PhalaCloudConfig,
  VerificationLogContext,
  VerificationResponse,
} from '@phala/dstack-verifier'
import {
  runWithVerificationLogContext,
  toAppId,
  VerificationService,
} from '@phala/dstack-verifier'
import {
  and,
  eq,
  gte,
  type NewVerificationTask,
  verificationTasksTable,
} from '@phala/trust-center-db'
import {type Job, Queue, UnrecoverableError, Worker} from 'bullmq'
import IORedis from 'ioredis'
import {isAddress} from 'viem'

import {env} from '../env'
import type {AppService} from './appService'
import type {S3Service} from './s3'
import type {VerificationTaskService} from './taskService'

export interface QueueConfig {
  redisUrl: string
  queueName: string
  concurrency: number
  maxAttempts: number
  backoffDelay: number
}

export interface TaskData {
  postgresTaskId: string // PostgreSQL task ID for correlation
  appId: string // App ID from apps table (dstack app ID)
  appMetadata?: any // Runtime metadata from systemInfo
  verificationFlags?: any // Verification configuration
}

// NewTaskData for queue
export type NewTaskData = {
  appId: string // App ID from apps table (dstack app ID)
  appMetadata?: any
  verificationFlags?: any
}

export interface TaskResult {
  postgresTaskId: string // Include this for correlation
  success: boolean
  error?: string
  processingTimeMs: number
  appLabel?: string
  verificationResult?: VerificationResponse
}

export const createQueueService = (
  config: QueueConfig,
  verificationTaskService: VerificationTaskService,
  s3Service: S3Service,
  appService: AppService,
) => {
  const redis = new IORedis(config.redisUrl, {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000)
      console.log(
        `[QUEUE] Redis connection retry attempt ${times}, waiting ${delay}ms`,
      )
      return delay
    },
  })

  // Handle Redis connection errors
  redis.on('error', (error) => {
    console.error('[QUEUE] Redis connection error:', error)
  })

  redis.on('connect', () => {
    console.log('[QUEUE] Redis connected successfully')
  })

  redis.on('reconnecting', () => {
    console.log('[QUEUE] Redis reconnecting...')
  })

  const queue = new Queue(config.queueName, {
    connection: redis,
    defaultJobOptions: {
      // Retry logic handled at application level with 30-minute cooldown
      // (see appService.getAppsNeedingVerification). Default: 1 attempt (no retries)
      attempts: config.maxAttempts,
      // Auto-remove jobs from Redis after completion
      removeOnComplete: {
        age: 3600, // Keep completed jobs for 1 hour (3600 seconds)
        count: 100, // Keep last 100 completed jobs
      },
      removeOnFail: {
        age: 86400, // Keep failed jobs for 24 hours (86400 seconds)
        count: 1000, // Keep last 1000 failed jobs
      },
    },
  })

  const worker = new Worker(
    config.queueName,
    async (job: Job<TaskData>): Promise<TaskResult> => {
      const startTime = Date.now()
      const {postgresTaskId, appId, appMetadata, verificationFlags} = job.data
      const logContext: VerificationLogContext = {
        taskId: postgresTaskId,
        app: appId,
      }

      return await runWithVerificationLogContext(logContext, async () => {
        try {
          // Get app data from apps table
          const app = await appService.getAppById(appId)
          if (!app) {
            throw new Error(`App not found with ID: ${appId}`)
          }

          if (!app.isPublic || app.deleted) {
            throw new UnrecoverableError(
              `App ${appId} is not eligible for public verification (isPublic=${app.isPublic}, deleted=${app.deleted})`,
            )
          }

          const appLabel = `${app.id}/${app.appName}`
          logContext.app = appLabel
          logContext.domain = app.domain || undefined

          console.log(`[QUEUE] Processing verification task ${postgresTaskId}`)

          // Note: App should already be validated by getValidApps() or getAppsNeedingVerification()
          // This is a final safety check
          if (!isAddress(app.contractAddress)) {
            throw new Error(
              `Invalid contract address: ${app.contractAddress}. This should have been filtered earlier.`,
            )
          }

          if (!app.domain) {
            throw new Error(
              `Missing domain for app ${app.id}. This should have been filtered earlier.`,
            )
          }

          // Note: 24h duplicate check is now handled at the database query level
          // in appService.getAppsNeedingVerification() - no need to check here

          // Create task in database when actually starting processing
          await verificationTaskService.createTask({
            id: postgresTaskId,
            appId,
            status: 'active' as const,
            bullJobId: job.id,
            appMetadata,
            verificationFlags,
            createdAt: new Date(),
            startedAt: new Date(),
          })

          console.log('[QUEUE] Created DB record and started processing')

          console.log(
            `[QUEUE] Processing verification for ${app.appConfigType} config:`,
            JSON.stringify({
              contractAddress: app.contractAddress,
              domain: app.domain,
              metadata: appMetadata,
            }),
          )
          console.log(`[QUEUE] Verification flags:`, verificationFlags)

          // Create app config for VerificationService
          // Note: VerificationService will generate complete metadata from systemInfo
          // if the provided metadata is incomplete
          // We only support PhalaCloudConfig now as Redpill support has been removed
          const appConfig: PhalaCloudConfig = {
            appId: toAppId(app.id),
            domain: app.domain,
            metadata: appMetadata,
            // Authenticates guest-agent-info proxy reads (replaces direct
            // port-8090 fetches).
            phalaCloudApiKey: env.PHALA_CLOUD_API_KEY,
          }

          // Create a new VerificationService instance for each task to avoid state pollution
          // This ensures complete isolation between concurrent verification tasks
          const verificationService = new VerificationService()

          // Must exceed dstack-verifier image download timeout (300s) plus HTTP overhead.
          const TIMEOUT_MS = 10 * 60 * 1000

          // Create timeout promise that rejects after timeout
          const timeoutPromise = new Promise<never>((_, reject) => {
            setTimeout(() => {
              reject(
                new UnrecoverableError(
                  `Verification timeout after ${TIMEOUT_MS / 1000} seconds`,
                ),
              )
            }, TIMEOUT_MS)
          })

          // Merge verification flags with maskSensitiveData disabled
          const finalVerificationFlags = {
            ...verificationFlags,
            maskSensitiveData: false,
          }

          // Execute verification using VerificationService with timeout
          // verificationFlags can be partial - VerificationService will merge with defaults
          // Note: This timeout will prevent the worker from hanging, but won't abort
          // internal operations in VerificationService (requires AbortSignal support)
          const verificationResult = await Promise.race([
            verificationService.verify(appConfig, finalVerificationFlags),
            timeoutPromise,
          ])

          if (!verificationResult.success) {
            const allMessages = [
              ...verificationResult.errors.map(
                (error: {message: string}) => error.message,
              ),
              ...verificationResult.failures.map(
                (f: {error: string}) => f.error,
              ),
            ].filter(Boolean)

            console.error('[QUEUE] Verification result details:', {
              errors: verificationResult.errors,
              failures: verificationResult.failures,
              success: verificationResult.success,
            })

            throw new Error(allMessages.join(', ') || 'Verification failed')
          }

          const processingTimeMs = Date.now() - startTime

          console.log(`[QUEUE] Verification completed in ${processingTimeMs}ms`)

          return {
            postgresTaskId,
            success: true,
            processingTimeMs,
            appLabel,
            verificationResult,
          }
        } catch (error) {
          const processingTimeMs = Date.now() - startTime
          const errorMessage =
            error instanceof Error ? error.message : 'Unknown error'

          const contextualErrorMessage = `App ${logContext.app}: ${errorMessage}`

          console.error(
            `[QUEUE] Verification failed: ${contextualErrorMessage}`,
          )

          return {
            postgresTaskId,
            success: false,
            error: contextualErrorMessage,
            processingTimeMs,
            appLabel: logContext.app,
          }
        }
      })
    },
    {
      connection: redis,
      concurrency: config.concurrency,
    },
  )

  // Handle job completion
  const handleJobCompleted = async (job: Job<TaskData>, result: TaskResult) => {
    const {postgresTaskId} = result

    return await runWithVerificationLogContext(
      {taskId: postgresTaskId, app: result.appLabel ?? job.data.appId},
      async () => {
        try {
          console.log(`[QUEUE] Job ${job.id} completed`)

          let uploadResult: {
            s3Filename?: string
            s3Key?: string
            s3Bucket?: string
            dataObjects?: string[]
            reportVersion?: number
          } = {}

          // Store result in R2 if successful
          if (result.success && result.verificationResult) {
            const upload = await s3Service.uploadJson(result.verificationResult)

            // Extract data object IDs from verification result
            const dataObjectIds =
              result.verificationResult.dataObjects?.map((obj) => obj.id) || []

            uploadResult = {
              s3Filename: upload.s3Filename,
              s3Key: upload.s3Key,
              s3Bucket: upload.s3Bucket,
              dataObjects: dataObjectIds,
              reportVersion: result.verificationResult.v2 ? 2 : 1,
            }

            console.log(
              `[QUEUE] Uploaded verification result to S3: ${upload.s3Filename}`,
            )
            console.log(
              `[QUEUE] Extracted ${dataObjectIds.length} data object IDs`,
            )
          }

          // Update PostgreSQL task status based on verification result
          const taskStatus = result.success ? 'completed' : 'failed'
          const updateData: {
            status: 'completed' | 'failed'
            finishedAt: Date
            s3Filename?: string
            s3Key?: string
            s3Bucket?: string
            dataObjects?: string[]
            reportVersion?: number
            errorMessage?: string
          } = {
            status: taskStatus,
            finishedAt: new Date(),
            ...uploadResult,
          }

          // Add error message if verification failed
          if (!result.success && result.error) {
            updateData.errorMessage = result.error
          }

          const updated = await verificationTaskService.updateVerificationTask(
            postgresTaskId,
            updateData,
          )

          if (!updated) {
            console.error(
              '[QUEUE] Failed to update task - task not found in database',
            )
            return
          }

          if (result.success) {
            console.log('[QUEUE] Task completed successfully')
          } else {
            console.log(`[QUEUE] Task failed: ${result.error}`)
          }
        } catch (error) {
          console.error('[QUEUE] Failed to handle completion:', error)

          // Try to mark task as failed if update failed
          try {
            await verificationTaskService.updateVerificationTask(
              postgresTaskId,
              {
                status: 'failed',
                errorMessage:
                  error instanceof Error
                    ? error.message
                    : 'Post-processing failed',
                finishedAt: new Date(),
              },
            )
          } catch (updateError) {
            console.error('[QUEUE] Failed to update task status:', updateError)
          }
        }
      },
    )
  }

  // Handle job failure
  const handleJobFailed = async (
    job: Job<TaskData> | undefined,
    error: Error,
  ) => {
    if (!job) {
      console.error('[QUEUE] Job failure handler called with undefined job')
      return
    }

    const {postgresTaskId, appId} = job.data

    return await runWithVerificationLogContext(
      {taskId: postgresTaskId, app: appId},
      async () => {
        try {
          console.error(`[QUEUE] Job ${job.id} failed: ${error.message}`)

          // Update PostgreSQL task status
          await verificationTaskService.updateVerificationTask(postgresTaskId, {
            status: 'failed',
            errorMessage: error.message,
            finishedAt: new Date(),
          })

          console.log('[QUEUE] Marked task as failed')
        } catch (updateError) {
          console.error('[QUEUE] Failed to update task status:', updateError)
        }
      },
    )
  }

  // Handle job progress
  const handleJobProgress = async (job: Job<TaskData>, progress: unknown) => {
    const {postgresTaskId, appId} = job.data
    const progressValue = typeof progress === 'number' ? progress : 0
    runWithVerificationLogContext({taskId: postgresTaskId, app: appId}, () => {
      console.log(`[QUEUE] Job ${job.id} progress: ${progressValue}%`)
    })
  }

  // Event listeners
  worker.on('completed', handleJobCompleted)
  worker.on('failed', handleJobFailed)
  worker.on('progress', handleJobProgress)

  // Additional error event handlers for better observability
  worker.on('error', (error) => {
    console.error('[QUEUE] Worker error:', error)
  })

  worker.on('stalled', (jobId) => {
    console.warn(`[QUEUE] Job ${jobId} has stalled`)
  })

  queue.on('error', (error) => {
    console.error('[QUEUE] Queue error:', error)
  })

  const getStats = async () => {
    const [waiting, active, completed, failed, delayed] = await Promise.all([
      queue.getWaiting(),
      queue.getActive(),
      queue.getCompleted(),
      queue.getFailed(),
      queue.getDelayed(),
    ])

    return {
      waiting: waiting.length,
      active: active.length,
      completed: completed.length,
      failed: failed.length,
      delayed: delayed.length,
      paused: await queue.isPaused(),
    }
  }

  const healthCheck = async () => {
    try {
      await redis.ping()
      const stats = await getStats()
      return {
        status: 'healthy',
        redis: 'connected',
        queue: stats,
      }
    } catch (error) {
      return {
        status: 'unhealthy',
        redis: 'disconnected',
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }

  // Add new task (only adds to queue, worker will create DB record)
  const addTask = async (taskData: NewTaskData): Promise<string> => {
    // Validate app exists
    const app = await appService.getAppById(taskData.appId)
    if (!app) {
      throw new Error(`App not found with ID: ${taskData.appId}`)
    }

    // Create task ID
    const taskId = crypto.randomUUID()

    // Add to queue directly (worker will create DB record)
    const queueData: TaskData = {
      postgresTaskId: taskId,
      appId: taskData.appId,
      appMetadata: taskData.appMetadata,
      verificationFlags: taskData.verificationFlags,
    }

    try {
      const job = await queue.add('verification', queueData, {
        jobId: taskId,
      })

      console.log(
        `[QUEUE] Queued verification task ${taskId} for app ${app.id}/${app.appName}`,
      )

      return taskId
    } catch (error) {
      // Handle duplicate job ID error
      if (error instanceof Error && error.message.includes('job')) {
        console.warn(
          `[QUEUE] Job with ID ${taskId} may already exist, retrying with new ID`,
        )
        // Retry with a new UUID
        return addTask(taskData)
      }
      throw error
    }
  }

  const close = async () => {
    await worker.close()
    await queue.close()
    await redis.quit()
  }

  return {
    addTask,
    getStats,
    healthCheck,
    close,
  }
}

export type QueueService = ReturnType<typeof createQueueService>

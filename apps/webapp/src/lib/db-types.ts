import type {
  VerificationFlags,
  VerificationTaskStatus,
} from '@phala/trust-center-db'

// Unified profile display type used for app and workspace entities (never user PII)
export interface ProfileDisplay {
  displayName: string | null
  avatarUrl: string | null
  fullAvatarUrl: string | null
  description?: string
  customDomain?: string // Only used for app profiles
}

export type AppProfile = ProfileDisplay
export type WorkspaceProfile = ProfileDisplay

// Public App shape (never exposes Phala Cloud integer IDs or user PII)
export interface App {
  id: string // dstack app ID
  appName: string
  appConfigType: 'redpill' | 'phala_cloud'
  contractAddress: string
  domain: string
  dstackVersion: string | null
  chainId: number | null
  kmsContractAddress: string | null
  kmsSlug?: string | null
  policyChainId?: number | null
  policyContractAddress?: string | null
  enabledSshAccess?: boolean
  isPublic: boolean
  deleted: boolean
  customUser: string | null
  createdAt: string
  updatedAt: string | null
  lastSyncedAt: string | null
  profile?: ProfileDisplay | null
  workspaceProfile?: ProfileDisplay | null
}

// Public Task shape (strips s3Key, s3Bucket, s3Filename, errorMessage, user)
export interface TaskWithCounts {
  id: string
  appId: string | null
  appName: string
  appConfigType: 'redpill' | 'phala_cloud'
  contractAddress: string
  domain: string
  dstackVersion: string | null
  isPublic: boolean
  verificationFlags: VerificationFlags | null
  status: string
  dataObjects: string[] | null
  dataObjectsCount?: number
  reportVersion: number
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface AppWithTask extends App {
  task: TaskWithCounts
}

export interface PaginatedApps {
  apps: AppWithTask[]
  total: number
  page: number
  perPage: number
  hasMore: boolean
}

export interface DstackVersionCount {
  version: string
  count: number
}

export interface FeaturedUserCount {
  user: string
  displayName: string
  count: number
  avatarUrl: string | null
}

// Compact task info returned by public REST API routes (no raw errorMessage)
export interface TaskApiInfo {
  taskId: string
  appId: string
  status: VerificationTaskStatus
  verificationFlags: VerificationFlags | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
}

export interface LandingStats {
  verifiedApps: number
  completedTasks: number
  dstackVersions: number
}

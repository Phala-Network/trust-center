import {z} from 'zod'

import {
  GatewayReferenceValuesSchema,
  KmsListItemSchema,
  KmsReferenceValuesSchema,
  ManagedInitScriptsResponseSchema,
  OsImagesRegistrySchema,
  PreLaunchScriptResponseSchema,
  VerificationDevicesSchema,
} from '../schemas'

export type KmsListItem = z.infer<typeof KmsListItemSchema>
export type KmsReferenceValues = z.infer<typeof KmsReferenceValuesSchema>
export type GatewayReferenceValues = z.infer<typeof GatewayReferenceValuesSchema>
export type OsImagesRegistry = z.infer<typeof OsImagesRegistrySchema>
export type VerificationDevices = z.infer<typeof VerificationDevicesSchema>
export type PreLaunchScriptResponse = z.infer<typeof PreLaunchScriptResponseSchema>
export type ManagedInitScriptsResponse = z.infer<
  typeof ManagedInitScriptsResponseSchema
>

export interface ReferenceValuesClientConfig {
  baseUrl?: string
  ttlMs?: number
  fetchFn?: typeof fetch
  timeoutMs?: number
  now?: () => number
}

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const DEFAULT_TTL_MS = 5 * 60 * 1000

export class ReferenceValuesClient {
  private readonly baseUrl: string
  private readonly ttlMs: number
  private readonly fetchFn: typeof fetch
  private readonly timeoutMs: number
  private readonly now: () => number
  private readonly cache = new Map<string, CacheEntry<unknown>>()

  constructor(config: ReferenceValuesClientConfig = {}) {
    this.baseUrl = (
      config.baseUrl ??
      process.env.PHALA_CLOUD_API_URL ??
      'https://cloud-api.phala.com'
    ).replace(/\/$/, '')
    this.ttlMs = config.ttlMs ?? DEFAULT_TTL_MS
    this.fetchFn = config.fetchFn ?? fetch
    this.timeoutMs = config.timeoutMs ?? 15_000
    this.now = config.now ?? Date.now
  }

  clearCache(): void {
    this.cache.clear()
  }

  private async fetchCached<T>(
    path: string,
    parse: (json: unknown) => T,
  ): Promise<T> {
    const now = this.now()
    const cached = this.cache.get(path)
    if (cached && cached.expiresAt > now) {
      return cached.value as T
    }

    const url = `${this.baseUrl}${path}`
    const response = await this.fetchFn(url, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new Error(
        `Reference values API ${path} failed (${response.status}): ${text || response.statusText}`,
      )
    }

    const json = await response.json()
    const parsed = parse(json)
    this.cache.set(path, {
      value: parsed,
      expiresAt: now + this.ttlMs,
    })
    return parsed
  }

  async getKmsList(): Promise<KmsListItem[]> {
    return this.fetchCached('/api/v1/kms', (json) => {
      const raw =
        json && typeof json === 'object' && 'kms' in json
          ? (json as {kms: unknown}).kms
          : json && typeof json === 'object' && 'data' in json
            ? (json as {data: unknown}).data
            : json
      return z.array(KmsListItemSchema).parse(raw)
    })
  }

  async getKmsReferenceValues(slug: string): Promise<KmsReferenceValues> {
    return this.fetchCached(
      `/api/v1/verification/kms/${encodeURIComponent(slug)}/reference-values`,
      (json) => KmsReferenceValuesSchema.parse(json),
    )
  }

  async getGatewayReferenceValues(
    slug: string,
  ): Promise<GatewayReferenceValues> {
    return this.fetchCached(
      `/api/v1/verification/kms/${encodeURIComponent(slug)}/gateway/reference-values`,
      (json) => GatewayReferenceValuesSchema.parse(json),
    )
  }

  async getOsImagesRegistry(): Promise<OsImagesRegistry> {
    return this.fetchCached('/api/v1/os-images/registry', (json) =>
      OsImagesRegistrySchema.parse(json),
    )
  }

  async getVerificationDevices(): Promise<VerificationDevices> {
    return this.fetchCached('/api/v1/verification/devices', (json) =>
      VerificationDevicesSchema.parse(json),
    )
  }

  async getPreLaunchScript(): Promise<PreLaunchScriptResponse> {
    return this.fetchCached('/api/v1/pre-launch-script', (json) =>
      PreLaunchScriptResponseSchema.parse(json),
    )
  }

  async getManagedInitScripts(): Promise<ManagedInitScriptsResponse> {
    return this.fetchCached('/api/v1/managed-init-scripts', (json) =>
      ManagedInitScriptsResponseSchema.parse(json),
    )
  }
}

export const defaultReferenceValuesClient = new ReferenceValuesClient()

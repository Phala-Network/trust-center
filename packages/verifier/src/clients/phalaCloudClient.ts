import {
  ContractFactsResponseSchema,
  GuestAgentInfoSchema,
  SystemInfoSchema,
  TcbEvaluationResponseSchema,
} from '../schemas'
import type {ContractFactsResponse, TcbEvaluationResponse} from '../types/api'

export interface PhalaCloudClientConfig {
  apiKey?: string
  baseUrl?: string
  fetchFn?: typeof fetch
  timeoutMs?: number
}

export class PhalaCloudApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly endpoint: string,
    message: string,
  ) {
    super(message)
    this.name = 'PhalaCloudApiError'
  }
}

export class PhalaCloudClient {
  private readonly baseUrl: string
  private readonly apiKey?: string
  private readonly fetchFn: typeof fetch
  private readonly timeoutMs: number

  constructor(config: PhalaCloudClientConfig = {}) {
    this.baseUrl = (
      config.baseUrl ??
      process.env.PHALA_CLOUD_API_URL ??
      'https://cloud-api.phala.com'
    ).replace(/\/$/, '')
    this.apiKey = config.apiKey
    this.fetchFn = config.fetchFn ?? fetch
    this.timeoutMs = config.timeoutMs ?? 30_000
  }

  private normalizeAppId(appId: string): string {
    return appId.toLowerCase().startsWith('0x') ? appId.slice(2) : appId
  }

  private async getJson(path: string): Promise<unknown> {
    const url = `${this.baseUrl}${path}`
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (this.apiKey) {
      headers.Authorization = `Bearer ${this.apiKey}`
    }

    const response = await this.fetchFn(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(this.timeoutMs),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      throw new PhalaCloudApiError(
        response.status,
        path,
        `Phala Cloud API ${path} failed (${response.status}): ${text || response.statusText}`,
      )
    }

    return response.json()
  }

  async getAttestations(appId: string) {
    const id = this.normalizeAppId(appId)
    const json = await this.getJson(
      `/api/v1/trust-center/apps/${encodeURIComponent(id)}/attestations`,
    )
    return SystemInfoSchema.parse(json)
  }

  async getTcbEvaluation(appId: string): Promise<TcbEvaluationResponse> {
    const id = this.normalizeAppId(appId)
    const json = await this.getJson(
      `/api/v1/trust-center/apps/${encodeURIComponent(id)}/tcb-evaluation`,
    )
    return TcbEvaluationResponseSchema.parse(json)
  }

  async getContractFacts(appId: string): Promise<ContractFactsResponse> {
    const id = this.normalizeAppId(appId)
    const json = await this.getJson(
      `/api/v1/trust-center/apps/${encodeURIComponent(id)}/contract-facts`,
    )
    return ContractFactsResponseSchema.parse(json)
  }

  async getGuestAgentInfo(appId: string) {
    const id = this.normalizeAppId(appId)
    const json = await this.getJson(
      `/api/v1/trust-center/apps/${encodeURIComponent(id)}/guest-agent-info`,
    )
    return GuestAgentInfoSchema.parse(json)
  }
}

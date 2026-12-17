import {z} from 'zod'

import {PhalaCloudClient} from '../clients/phalaCloudClient'
import {AppDataObjectGenerator} from '../dataObjects/appDataObjectGenerator'
import {
  AppInfoSchema,
  BasicVmConfigSchema,
  EventLogSchema,
  KeyProviderSchema,
  LegacyTcbInfoSchema,
  NvidiaPayloadSchema,
  SystemInfoSchema,
  TcbInfoSchema,
  VmConfigSchema,
} from '../schemas'
import {
  type AppId,
  type AppInfo,
  type AttestationBundle,
  type CompleteAppMetadata,
  convertLegacyAppInfo,
  type LegacyAppInfo,
  parseAttestationBundle,
  parseJsonFields,
  type QuoteData,
  type SystemInfo,
  type VerificationFailure,
} from '../types'
import type {DataObjectCollector} from '../utils/dataObjectCollector'
import {DstackApp} from '../utils/dstackContract'
import {
  createImageVersion,
  createKmsVersion,
  getGitCommitFromImageVersion,
  supportsInfoRpcEndpoint,
  supportsOnchainKms,
} from '../utils/metadataUtils'
import {verifyEventLog} from '../verification/eventLogVerification'
import {isUpToDate, verifyTeeQuote} from '../verification/hardwareVerification'
import {
  formatOSVerificationFailure,
  verifyDstackEvidence,
  verifyOSIntegrityDetailed,
} from '../verification/osVerification'
import {verifyComposeHash} from '../verification/sourceCodeVerification'
import {Verifier} from '../verifier'

type ParsedDstackInstance = z.infer<
  typeof SystemInfoSchema
>['instances'][number]

type ValidParsedDstackInstance = ParsedDstackInstance & {
  eventlog: NonNullable<ParsedDstackInstance['eventlog']>
  image_version: string
}

function isValidDstackInstance(
  instance: ParsedDstackInstance,
): instance is ValidParsedDstackInstance {
  const hasQuote = typeof instance.quote === 'string'
  const hasSevSnp =
    instance.tee === 'sev-snp' &&
    instance.sev_snp !== null &&
    instance.sev_snp !== undefined
  return (
    (hasQuote || hasSevSnp) &&
    Array.isArray(instance.eventlog) &&
    typeof instance.image_version === 'string'
  )
}

export class PhalaCloudVerifier extends Verifier {
  public registrySmartContract?: DstackApp
  public appId: AppId
  // The app's own guest-agent URL, shown as the `endpoint` field on the
  // public report. Info is no longer fetched from it directly (see
  // guestAgentInfoUrl); it stays purely for display.
  private rpcEndpoint: string
  private dataObjectGenerator: AppDataObjectGenerator
  private appMetadata: CompleteAppMetadata
  private systemInfo: SystemInfo
  private attestationBundle?: AttestationBundle
  private phalaCloudApiUrl: string
  /** Cached quote data from hardware verification, used for deferred ITA */
  public lastQuoteHex: string | null = null

  // Cache for Redpill models
  private static modelCache: {models: any[]; timestamp: number} | null = null
  private static readonly CACHE_TTL = 5 * 60 * 1000 // 5 minutes

  constructor(
    systemInfo: SystemInfo,
    domain: string,
    metadata: CompleteAppMetadata,
    collector: DataObjectCollector,
    private phalaCloudApiKey?: string,
    phalaCloudApiUrl?: string,
  ) {
    super(metadata, 'app', collector)
    this.appId = systemInfo.app_id
    this.appMetadata = metadata
    this.systemInfo = systemInfo
    this.phalaCloudApiUrl = (
      phalaCloudApiUrl ??
      process.env.PHALA_CLOUD_API_URL ??
      'https://cloud-api.phala.com'
    ).replace(/\/$/, '')

    // Only create smart contract if governance is OnChain
    // Get contract_address from systemInfo instead of deriving it from appId
    if (metadata.governance?.type === 'OnChain') {
      const contractAddress = systemInfo.contract_address
      if (!contractAddress) {
        throw new Error('Contract address is required for OnChain governance')
      }
      this.registrySmartContract = new DstackApp(
        contractAddress,
        metadata.governance.chainId,
        {
          policyContractAddress: systemInfo.kms_info.policy_contract_address,
          policyChainId: systemInfo.kms_info.policy_chain_id,
        },
      )
    }

    this.rpcEndpoint = `https://${this.appId}-8090.${domain}`
    this.dataObjectGenerator = new AppDataObjectGenerator(metadata)
  }

  private guestAgentInfoUrl(): string {
    return `${this.phalaCloudApiUrl}/api/v1/trust-center/apps/${this.appId}/guest-agent-info`
  }

  private async fetchGuestAgentInfo(infoUrl: string): Promise<unknown> {
    const headers: Record<string, string> = {}
    if (this.phalaCloudApiKey) {
      headers.Authorization = `Bearer ${this.phalaCloudApiKey}`
    }

    let response: Response
    try {
      response = await fetch(infoUrl, {headers})
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown network error'
      throw new Error(
        `Network error contacting Phala Cloud guest-agent-info (${infoUrl}): ${errorMessage}`,
      )
    }

    if (response.status === 401) {
      throw new Error(
        'Phala Cloud guest-agent-info returned 401: missing or invalid Phala Cloud API token',
      )
    }
    if (response.status === 404) {
      throw new Error(
        'Phala Cloud guest-agent-info returned 404: unknown or deleted app or instance',
      )
    }
    if (!response.ok) {
      // 503 = CVM not running, guest agent unreachable, or timeout: transient.
      throw new Error(
        `Phala Cloud guest-agent-info request failed: ${response.status} ${response.statusText} (URL: ${infoUrl})`,
      )
    }

    return response.json()
  }

  /**
   * Determines if an application has NVIDIA GPU support based on VM configuration
   */
  private hasNvidiaSupport(appInfo: AppInfo): boolean {
    return appInfo.vm_config && 'num_gpus' in appInfo.vm_config
      ? appInfo.vm_config.num_gpus > 0
      : false
  }

  protected async getQuote(): Promise<QuoteData> {
    try {
      const systemInfo = this.systemInfo

      // Get the first instance's quote data
      if (systemInfo.instances.length === 0) {
        throw new Error('No instances found in Phala Cloud system info')
      }

      const instance = systemInfo.instances[0]
      if (!instance) {
        throw new Error(
          'First instance is undefined in Phala Cloud system info',
        )
      }

      return {
        quote: instance.quote,
        eventlog: instance.eventlog,
        vm_config: instance.vm_config,
        instance_id: instance.instance_id,
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Unknown error fetching quote from Phala Cloud API'
      throw new Error(`Failed to fetch Phala Cloud quote: ${errorMessage}`)
    }
  }

  protected async getAttestation(): Promise<AttestationBundle | null> {
    return null
  }

  protected async getAppInfo(): Promise<AppInfo> {
    if (supportsInfoRpcEndpoint(this.systemInfo.kms_info.version)) {
      const infoUrl = this.guestAgentInfoUrl()
      try {
        const responseData = await this.fetchGuestAgentInfo(infoUrl)
        const appInfo = parseJsonFields(
          responseData as Record<string, unknown>,
          {
            tcb_info: TcbInfoSchema,
            key_provider_info: KeyProviderSchema,
            vm_config: z.union([VmConfigSchema, BasicVmConfigSchema]),
          },
        ) as AppInfo

        if (
          appInfo.app_id.replace(/^0x/, '').toLowerCase() !==
          this.appId.replace(/^0x/, '').toLowerCase()
        ) {
          throw new Error('App info does not match the requested app')
        }

        // Update metadata with NVIDIA support detection
        const nvidiaSupported = this.hasNvidiaSupport(appInfo)
        this.appMetadata = {
          ...this.appMetadata,
          hardware: {
            ...this.appMetadata.hardware,
            hasNvidiaSupport: nvidiaSupported,
          },
        }
        this.metadata = this.appMetadata

        // Update data object generator with fresh metadata
        this.dataObjectGenerator = new AppDataObjectGenerator(this.appMetadata)

        return appInfo
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : `Unknown error fetching app info from ${infoUrl}`
        throw new Error(`Failed to fetch Phala Cloud app info: ${errorMessage}`)
      }
    } else {
      const infoUrl = this.guestAgentInfoUrl()
      try {
        const responseData = await this.fetchGuestAgentInfo(infoUrl)

        const legacyAppInfo = parseJsonFields(
          responseData as Record<string, unknown>,
          {
            tcb_info: LegacyTcbInfoSchema,
          },
        ) as LegacyAppInfo

        // Convert legacy format to standard AppInfo format
        const appInfo = convertLegacyAppInfo(legacyAppInfo)

        this.appMetadata = {
          ...this.appMetadata,
          hardware: {
            ...this.appMetadata.hardware,
            hasNvidiaSupport: false,
          },
        }
        this.metadata = this.appMetadata

        // Update data object generator with fresh metadata
        this.dataObjectGenerator = new AppDataObjectGenerator(this.appMetadata)

        return appInfo
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : `Unknown error fetching app info from ${infoUrl}`
        throw new Error(`Failed to fetch Phala Cloud app info: ${errorMessage}`)
      }
    }
  }

  /**
   * Static method to fetch system info from Phala Cloud API without instantiating the verifier
   */
  public static async getSystemInfo(
    appId: AppId,
    client?: PhalaCloudClient,
  ): Promise<SystemInfo> {
    const apiClient = client ?? new PhalaCloudClient()

    try {
      const parsed = await apiClient.getAttestations(appId)

      // Filter out invalid instances before quote normalization. Turned-off
      // instances can contain null fields even though running instances use strings.
      const validInstances = parsed.instances.filter(isValidDstackInstance)

      // Check if instances list is empty (instance is turned off)
      if (validInstances.length === 0) {
        throw new Error(
          `App '${appId}' has no running instances on Phala Cloud`,
        )
      }

      // Transform quotes to ensure they have 0x prefix
      const transformedData: SystemInfo = {
        ...parsed,
        kms_info: {
          ...parsed.kms_info,
          version: createKmsVersion(parsed.kms_info.version),
        },
        instances: validInstances.map((instance) => ({
          tee: instance.tee,
          quote: instance.quote
            ? instance.quote.startsWith('0x')
              ? (instance.quote as `0x${string}`)
              : (`0x${instance.quote}` as `0x${string}`)
            : ('0x' as `0x${string}`),
          sev_snp: instance.sev_snp ?? undefined,
          eventlog: instance.eventlog,
          vm_config: instance.vm_config ?? undefined,
          instance_id: instance.instance_id ?? undefined,
          image_version: createImageVersion(instance.image_version),
        })),
        kms_guest_agent_info: parsed.kms_guest_agent_info ?? undefined,
        gateway_guest_agent_info: parsed.gateway_guest_agent_info ?? undefined,
      }

      return transformedData
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : 'Unknown error fetching from Phala Cloud API'
      throw new Error(
        `Failed to fetch system info from Phala Cloud: ${errorMessage}`,
      )
    }
  }

  /**
   * Fetches the list of running models from Redpill API with caching
   */
  private static async getRunningModels(): Promise<any[]> {
    const now = Date.now()
    if (
      PhalaCloudVerifier.modelCache &&
      now - PhalaCloudVerifier.modelCache.timestamp <
        PhalaCloudVerifier.CACHE_TTL
    ) {
      return PhalaCloudVerifier.modelCache.models
    }

    try {
      const response = await fetch('https://api.redpill.ai/v1/models')
      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.statusText}`)
      }
      const data = await response.json()
      // The API returns { data: [...] }
      const models = (data as any).data || []
      PhalaCloudVerifier.modelCache = {models, timestamp: now}
      return models
    } catch (error) {
      console.warn('Failed to fetch Redpill models:', error)
      return []
    }
  }

  public async verifyHardware(): Promise<{
    isValid: boolean
    failures: VerificationFailure[]
  }> {
    const {quoteData, verificationResult} = supportsOnchainKms(
      this.systemInfo.kms_info.version,
    )
      ? await this.getHardwareEvidence()
      : await this.getLegacyHardwareEvidence()
    const failures: VerificationFailure[] = []

    this.attestationBundle = undefined

    // Save quote hex for deferred ITA verification
    this.lastQuoteHex = quoteData.quote

    // Check for GPU support via Redpill API
    await this.verifyNvidiaGpu(failures)

    // Generate DataObjects for App hardware verification (ITA result added later)
    const dataObjects = this.dataObjectGenerator.generateHardwareDataObjects(
      quoteData,
      verificationResult,
      this.attestationBundle,
      null,
    )
    dataObjects.forEach((obj) => {
      this.createDataObject(obj)
    })

    // Check hardware verification result
    const isValid = isUpToDate(verificationResult) && failures.length === 0
    if (!isUpToDate(verificationResult)) {
      failures.push({
        componentId: 'app-main',
        error: `Hardware verification failed: TEE attestation status is '${verificationResult.status}' (expected 'UpToDate')`,
      })
    }

    // Verify Event Logs against RTMRs in the quote
    const {rt_mr0, rt_mr1, rt_mr2, rt_mr3} = verificationResult.report.TD10
    const cvmResult = supportsOnchainKms(this.systemInfo.kms_info.version)
      ? await this.getCvmVerification()
      : null
    const eventLogVerification = cvmResult
      ? {
          isValid: cvmResult.details.event_log_verified,
          failures: cvmResult.details.event_log_verified
            ? []
            : [cvmResult.reason || 'Event log verification failed'],
        }
      : verifyEventLog(quoteData.eventlog, {
          rtmr0: rt_mr0,
          rtmr1: rt_mr1,
          rtmr2: rt_mr2,
          rtmr3: rt_mr3,
        })

    if (!eventLogVerification.isValid) {
      eventLogVerification.failures.forEach((failure) => {
        failures.push({
          componentId: 'app-main',
          error: failure,
        })
      })
    }

    console.log('Event log replay results:', eventLogVerification)

    // Verify all additional running instances (TDX + SEV-SNP)
    await this.verifyAdditionalInstancesHardware(failures)

    return {isValid: isValid && failures.length === 0, failures}
  }

  private async verifyAdditionalInstancesHardware(
    failures: VerificationFailure[],
  ): Promise<void> {
    for (let i = 1; i < this.systemInfo.instances.length; i++) {
      const instance = this.systemInfo.instances[i]!
      const label = instance.instance_id || `instance-${i}`
      try {
        if (instance.tee === 'sev-snp') {
          if (!instance.sev_snp?.report) {
            failures.push({
              componentId: 'app-main',
              error: `Instance ${label} SEV-SNP attestation report is missing`,
            })
          } else if (
            instance.sev_snp.tcb_status &&
            instance.sev_snp.tcb_status !== 'UpToDate'
          ) {
            failures.push({
              componentId: 'app-main',
              error: `Instance ${label} SEV-SNP TCB status is '${instance.sev_snp.tcb_status}' (expected 'UpToDate')`,
            })
          }
          continue
        }

        if (supportsOnchainKms(this.systemInfo.kms_info.version)) {
          if (!instance.vm_config) {
            failures.push({
              componentId: 'app-main',
              error: `Instance ${label} VM configuration is unavailable`,
            })
            continue
          }
          const res = await verifyDstackEvidence({
            quote: instance.quote,
            event_log: JSON.stringify(instance.eventlog),
            vm_config: instance.vm_config,
          })
          if (!res.is_valid || res.details.tcb_status !== 'UpToDate') {
            failures.push({
              componentId: 'app-main',
              error:
                res.reason ||
                `Instance ${label} attestation failed (status=${res.details.tcb_status ?? 'unknown'})`,
            })
          }
        } else {
          const quoteResult = await verifyTeeQuote({
            quote: instance.quote,
            eventlog: instance.eventlog,
          })
          if (!isUpToDate(quoteResult)) {
            failures.push({
              componentId: 'app-main',
              error: `Instance ${label} quote status is '${quoteResult.status}' (expected 'UpToDate')`,
            })
          }
        }
      } catch (error) {
        failures.push({
          componentId: 'app-main',
          error: `Instance ${label} hardware verification failed: ${error instanceof Error ? error.message : String(error)}`,
        })
      }
    }
  }

  private async getLegacyHardwareEvidence() {
    const quoteData = await this.getQuote()
    return {quoteData, verificationResult: await verifyTeeQuote(quoteData)}
  }

  private async verifyNvidiaGpu(failures: VerificationFailure[]) {
    try {
      const models = await PhalaCloudVerifier.getRunningModels()
      const matchingModel = models.find(
        (m: any) => m.metadata?.appid === this.appId,
      )

      if (matchingModel) {
        // Generate random nonce for replay protection
        const nonce = crypto.getRandomValues(new Uint8Array(32))
        const nonceHex = Array.from(nonce)
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')

        const attestationUrl = `https://api.redpill.ai/v1/attestation/report?model=${matchingModel.id}&nonce=${nonceHex}`
        console.log(`Fetching attestation from ${attestationUrl}`)

        const response = await fetch(attestationUrl, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer test`,
          },
        })

        if (response.ok) {
          const rawAppInfo = await response.json()
          this.attestationBundle = parseAttestationBundle(
            rawAppInfo as Record<string, unknown>,
            {
              nvidiaPayloadSchema: NvidiaPayloadSchema,
              eventLogSchema: EventLogSchema,
              appInfoSchema: AppInfoSchema,
            },
          )

          // Verify nonce in response
          const responseNonce = (rawAppInfo as any).request_nonce
          if (responseNonce !== nonceHex) {
            failures.push({
              componentId: 'app-main',
              error: `Redpill attestation nonce mismatch: expected ${nonceHex}, got ${responseNonce}`,
            })
          }

          // Verify GPU Attestation via NRAS
          if (this.attestationBundle.nvidia_payload) {
            try {
              const nrasUrl =
                'https://nras.attestation.nvidia.com/v3/attest/gpu'
              const nrasResponse = await fetch(nrasUrl, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Accept: 'application/json',
                },
                body: JSON.stringify(this.attestationBundle.nvidia_payload),
              })

              if (!nrasResponse.ok) {
                console.error('NRAS Error:', await nrasResponse.text())
                throw new Error(
                  `NRAS API responded with status ${nrasResponse.status}`,
                )
              }

              const tokens = await nrasResponse.json()
              if (!Array.isArray(tokens) || tokens.length < 1) {
                throw new Error('Invalid NRAS response format: expected array')
              }

              // Verify Platform Token (index 0)
              const platformEntry = tokens[0]
              if (!Array.isArray(platformEntry) || platformEntry[0] !== 'JWT') {
                throw new Error('Invalid platform token format')
              }

              const platformJwt = platformEntry[1]
              const platformClaims = JSON.parse(atob(platformJwt.split('.')[1]))

              if (platformClaims['x-nvidia-overall-att-result'] !== true) {
                console.error(
                  'NRAS Claims:',
                  JSON.stringify(platformClaims, null, 2),
                )
                failures.push({
                  componentId: 'app-main',
                  error:
                    'Nvidia GPU attestation failed: x-nvidia-overall-att-result is not true',
                })
              } else {
                console.log('Nvidia GPU attestation passed successfully')
              }
            } catch (error) {
              failures.push({
                componentId: 'app-main',
                error: `GPU verification failed: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              })
            }
          }
        } else {
          console.warn(
            `Redpill API failed: ${response.status} ${response.statusText}`,
          )
        }
      } else {
        console.warn(`Model not found for app ${this.appId}`)
      }
    } catch (error) {
      console.warn(
        `Failed to fetch GPU attestation for app ${this.appId}:`,
        error,
      )
    }
  }

  public async verifyOperatingSystem(): Promise<{
    isValid: boolean
    failures: VerificationFailure[]
  }> {
    const {appInfo} = await this.getVerificationEvidence()
    const failures: VerificationFailure[] = []
    const result = await this.getCvmVerification()
    if (result) {
      if (!result.is_valid) {
        return {
          isValid: false,
          failures: [
            {
              componentId: 'app-main',
              error: result.reason || 'dstack-verifier verification failed',
            },
          ],
        }
      }
      this.dataObjectGenerator
        .generateVerifiedOSDataObjects(appInfo, result)
        .forEach((obj) => this.createDataObject(obj))

      // Verify OS integrity for all additional running instances
      for (let i = 1; i < this.systemInfo.instances.length; i++) {
        const instance = this.systemInfo.instances[i]!
        const label = instance.instance_id || `instance-${i}`
        if (instance.tee === 'sev-snp') {
          if (!instance.sev_snp?.report) {
            failures.push({
              componentId: 'app-main',
              error: `Instance ${label} SEV-SNP OS evidence is missing`,
            })
          }
          continue
        }
        if (!instance.vm_config) {
          failures.push({
            componentId: 'app-main',
            error: `Instance ${label} VM configuration is unavailable`,
          })
          continue
        }
        const extraResult = await verifyDstackEvidence({
          quote: instance.quote,
          event_log: JSON.stringify(instance.eventlog),
          vm_config: instance.vm_config,
        })
        if (!extraResult.is_valid || !extraResult.details.os_image_hash_verified) {
          failures.push({
            componentId: 'app-main',
            error:
              extraResult.reason ||
              `Instance ${label} OS verification failed`,
          })
        }
      }

      return {isValid: failures.length === 0, failures}
    }

    // Get image version from first instance
    const imageFolderName = this.systemInfo.instances[0]?.image_version
    if (!imageFolderName) {
      throw new Error('No image_version found in SystemInfo.instances[0]')
    }

    this.appMetadata = {
      ...this.appMetadata,
      osSource: {
        version: imageFolderName,
        github_repo: 'https://github.com/Dstack-TEE/meta-dstack',
        git_commit: await getGitCommitFromImageVersion(imageFolderName),
      },
    }
    this.metadata = this.appMetadata
    this.dataObjectGenerator = new AppDataObjectGenerator(this.appMetadata)

    // Ensure image is downloaded
    const {ensureDstackImage} = await import('../utils/imageDownloader')
    await ensureDstackImage(imageFolderName)

    // Legacy app OS measurements cannot be reliably recomputed.
    const osVerification = supportsOnchainKms(this.systemInfo.kms_info.version)
      ? await verifyOSIntegrityDetailed(appInfo, imageFolderName)
      : null
    const isValid = osVerification?.isValid ?? true

    // Generate DataObjects for App OS verification
    const dataObjects = this.dataObjectGenerator.generateOSDataObjects(
      appInfo,
      false,
    )
    dataObjects.forEach((obj) => {
      this.createDataObject(obj)
    })

    if (!isValid && osVerification) {
      failures.push({
        componentId: 'app-main',
        error: formatOSVerificationFailure(imageFolderName, osVerification),
      })
    }

    return {isValid, failures}
  }

  public async verifySourceCode(): Promise<{
    isValid: boolean
    failures: VerificationFailure[]
  }> {
    const {appInfo} = await this.getVerificationEvidence()
    const {quoteData} = await this.getVerificationEvidence()
    const failures: VerificationFailure[] = []

    const {isValid, calculatedHash, isRegistered} = await verifyComposeHash(
      appInfo,
      quoteData,
      this.registrySmartContract,
    )

    // Generate DataObjects for App source code verification
    const dataObjects = this.dataObjectGenerator.generateSourceCodeDataObjects(
      appInfo,
      quoteData,
      calculatedHash,
      isRegistered ?? false,
      this.attestationBundle,
      this.rpcEndpoint,
    )
    dataObjects.forEach((obj) => {
      this.createDataObject(obj)
    })

    if (!isValid) {
      if (this.registrySmartContract && !isRegistered) {
        failures.push({
          componentId: 'app-main',
          error:
            'Source code verification failed: Compose hash is not registered in the on-chain registry',
        })
      } else {
        failures.push({
          componentId: 'app-main',
          error:
            'Source code verification failed: Calculated compose hash does not match the hash in RTMR3 event log',
        })
      }
    }

    return {isValid, failures}
  }
}

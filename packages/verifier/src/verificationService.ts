/**
 * Verification service for orchestrating conditional verification steps
 *
 * This service coordinates the execution of verification steps based on
 * configuration and flags, collecting DataObjects and tracking execution metadata.
 */

import {PhalaCloudClient} from './clients/phalaCloudClient'
import type {PhalaCloudConfig, VerificationFlags} from './config'
import {DEFAULT_VERIFICATION_FLAGS} from './config'
import type {
  ObjectRelationship,
  SystemInfo,
  TrustReportSnapshotV2,
  VerificationError,
  VerificationFailure,
  VerificationResponse,
} from './types'
import {DataObjectCollector} from './utils/dataObjectCollector'
import {maskSensitiveDataObjects} from './utils/maskSensitiveData'
import {supportsOnchainKms} from './utils/metadataUtils'
import {createVerifiers, executeVerifiers} from './verifierChain'
import {PhalaCloudVerifier} from './verifiers/phalaCloudVerifier'

/**
 * Service class for orchestrating verification operations
 * Each instance maintains its own DataObjectCollector to avoid
 * data pollution between concurrent verifications.
 */
export class VerificationService {
  private failures: VerificationFailure[] = []
  private errors: VerificationError[] = []
  private collector: DataObjectCollector
  private shouldMaskSensitiveData = true

  constructor() {
    // Each verification service gets its own collector instance
    this.collector = new DataObjectCollector()
  }

  /**
   * Execute verification based on app configuration and flags
   */
  async verify(
    appConfig: PhalaCloudConfig,
    flags?: Partial<VerificationFlags>,
  ): Promise<VerificationResponse> {
    this.errors = []
    this.failures = []

    // Merge provided flags with default flags
    const mergedFlags: VerificationFlags = {
      ...DEFAULT_VERIFICATION_FLAGS,
      ...flags,
    }

    // Store mask sensitive data flag for use in buildResponse
    this.shouldMaskSensitiveData = mergedFlags.maskSensitiveData

    // Clear any existing DataObjects from previous verifications
    this.collector.clear()

    try {
      // Get complete DStack info from the app
      const systemInfo = await this.getSystemInfo(appConfig)

      // Seed display metadata; modern OS identity comes from verified evidence.
      if (systemInfo.instances[0]?.image_version) {
        const imageVersion = systemInfo.instances[0].image_version
        if (!appConfig.metadata) {
          appConfig.metadata = {}
        }
        appConfig.metadata.osSource = {
          github_repo: 'https://github.com/Dstack-TEE/dstack',
          git_commit: '',
          version: imageVersion,
        }
      }

      // Create and execute verifier chain with this collector instance
      const verifiers = createVerifiers(appConfig, systemInfo, this.collector)

      const result = await executeVerifiers(
        verifiers,
        mergedFlags,
        this.collector,
      )
      this.configureVerifierRelationships(systemInfo)

      // Convert errors to the expected format
      this.errors = result.errors.map((error) => ({message: error}))
      this.failures = result.failures

      return this.buildResponse(appConfig, systemInfo)
    } catch (error) {
      let errorMessage: string
      if (error instanceof Error) {
        // Provide context for common error patterns
        if (error.message === 'fetch() URL is invalid') {
          errorMessage =
            'Verification failed due to invalid URL configuration - check your app configuration or endpoint URLs'
        } else if (error.message.includes('Failed to fetch')) {
          errorMessage = `Network error during verification: ${error.message}`
        } else {
          errorMessage = error.message
        }
      } else {
        errorMessage = 'Unknown verification error occurred'
      }

      console.error(
        '[VERIFICATION_SERVICE] Top-level verification error:',
        error,
      )
      this.addError(errorMessage)
      return this.buildResponse()
    }
  }

  /**
   * Add an error to the error collection
   */
  private addError(message: string): void {
    this.errors.push({
      message,
    })
  }

  /**
   * Configure relationships between verifiers
   */
  private configureVerifierRelationships(systemInfo: SystemInfo): void {
    const kmsInTee = !supportsOnchainKms(systemInfo.kms_info.version)

    const relationships: ObjectRelationship[] = [
      // KMS -> Gateway relationships
      {
        sourceObjectId: 'kms-main',
        targetObjectId: 'gateway-main',
        ...(kmsInTee
          ? {
              sourceField: 'gateway_app_id',
              targetField: 'app_id',
            }
          : {}),
      },
      {
        sourceObjectId: 'kms-main',
        targetObjectId: 'gateway-main',
        ...(kmsInTee
          ? {
              sourceField: 'cert_pubkey',
              targetField: 'app_cert',
            }
          : {}),
      },
      // KMS -> App relationships
      {
        sourceObjectId: 'kms-main',
        targetObjectId: 'app-main',
        ...(kmsInTee
          ? {
              sourceField: 'cert_pubkey',
              targetField: 'app_cert',
            }
          : {}),
      },
    ]

    this.collector.configureVerifierRelationships({relationships})
  }

  /**
   * Get DStack info using verifier static methods
   */
  private async getSystemInfo(
    appConfig: PhalaCloudConfig,
  ): Promise<SystemInfo> {
    const client = new PhalaCloudClient({
      apiKey: appConfig.phalaCloudApiKey,
      baseUrl: appConfig.phalaCloudApiUrl,
    })
    return await PhalaCloudVerifier.getSystemInfo(appConfig.appId, client)
  }

  private buildSnapshotV2(
    appConfig: PhalaCloudConfig,
    systemInfo: SystemInfo,
    success: boolean,
  ): TrustReportSnapshotV2 {
    const appFailureMessages = this.failures
      .filter((f) => f.componentId === 'app-main')
      .map((f) => f.error)

    const instances = systemInfo.instances.map((instance) => ({
      instanceId: instance.instance_id,
      tee: instance.tee ?? ('tdx' as const),
      imageVersion: instance.image_version,
      quote: instance.quote,
      sevSnp: instance.sev_snp ?? null,
      vmConfig: instance.vm_config,
      eventLog: instance.eventlog,
      verification: {
        hardwareValid: success,
        osValid: success,
        sourceCodeValid: success,
        errors: appFailureMessages.length > 0 ? appFailureMessages : undefined,
      },
    }))

    return {
      version: 2,
      generatedAt: new Date().toISOString(),
      app: {
        appId: systemInfo.app_id,
        domain: appConfig.domain,
        kmsSlug: systemInfo.kms_info.slug ?? null,
        chainId: systemInfo.kms_info.chain_id,
        contractAddress: systemInfo.contract_address,
        policyChainId: systemInfo.kms_info.policy_chain_id ?? null,
        policyContractAddress:
          systemInfo.kms_info.policy_contract_address ?? null,
        kmsContractAddress: systemInfo.kms_info.contract_address,
        gatewayAppId: systemInfo.kms_info.gateway_app_id,
        gatewayBaseDomain: systemInfo.kms_info.gateway_base_domain ?? null,
      },
      instances,
      kms: {
        version: systemInfo.kms_info.version,
        slug: systemInfo.kms_info.slug ?? null,
        contractAddress: systemInfo.kms_info.contract_address,
        chainId: systemInfo.kms_info.chain_id,
        policyChainId: systemInfo.kms_info.policy_chain_id ?? null,
        policyContractAddress:
          systemInfo.kms_info.policy_contract_address ?? null,
        gatewayAppId: systemInfo.kms_info.gateway_app_id,
        gatewayBaseDomain: systemInfo.kms_info.gateway_base_domain ?? null,
      },
      gateway: {
        appId: systemInfo.kms_info.gateway_app_id,
        url: systemInfo.kms_info.gateway_app_url,
        baseDomain:
          systemInfo.kms_info.gateway_base_domain ?? appConfig.domain,
      },
      contractFacts: {
        chainId: systemInfo.kms_info.chain_id,
        contractAddress: systemInfo.contract_address,
        policyChainId: systemInfo.kms_info.policy_chain_id ?? null,
        policyContractAddress:
          systemInfo.kms_info.policy_contract_address ?? null,
      },
      tcbEvaluation: null,
      summary: {
        success,
        totalInstances: instances.length,
        verifiedInstances: success ? instances.length : 0,
        failures: [...this.failures],
        errors: [...this.errors],
      },
    }
  }

  /**
   * Build the final verification response
   */
  private buildResponse(
    appConfig?: PhalaCloudConfig,
    systemInfo?: SystemInfo,
  ): VerificationResponse {
    // Use this instance's collector
    const dataObjects = this.collector.getAllObjects()

    // Conditionally mask sensitive data based on flag
    const finalDataObjects = this.shouldMaskSensitiveData
      ? maskSensitiveDataObjects(dataObjects)
      : dataObjects

    const success = this.errors.length === 0 && this.failures.length === 0

    return {
      dataObjects: finalDataObjects,
      ...(appConfig && systemInfo
        ? {v2: this.buildSnapshotV2(appConfig, systemInfo, success)}
        : {}),
      completedAt: new Date().toISOString(),
      errors: [...this.errors],
      failures: [...this.failures],
      success,
    }
  }
}

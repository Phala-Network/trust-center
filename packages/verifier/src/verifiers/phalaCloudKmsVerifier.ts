import {
  defaultReferenceValuesClient,
  type ReferenceValuesClient,
} from '../clients/referenceValuesClient'
import {
  type AppInfo,
  convertGuestAgentInfoToAppInfo,
  type KmsMetadata,
  type QuoteData,
  type SystemInfo,
} from '../types'
import type {DataObjectCollector} from '../utils/dataObjectCollector'
import {KmsVerifier} from './kmsVerifier'

/**
 * Phala Cloud-specific KMS verifier implementation.
 *
 * Uses kms_guest_agent_info from the Cloud API response when available, and
 * resolves KMS root metadata / fallback attestation from on-chain DstackKms or
 * Phala Cloud Reference Values (no hardcoded KMS roots).
 */
export class PhalaCloudKmsVerifier extends KmsVerifier {
  private readonly referenceValuesClient: ReferenceValuesClient

  constructor(
    metadata: KmsMetadata,
    systemInfo: SystemInfo,
    collector: DataObjectCollector,
    referenceValuesClient: ReferenceValuesClient = defaultReferenceValuesClient,
  ) {
    super(metadata, systemInfo, collector)
    this.referenceValuesClient = referenceValuesClient
  }

  protected override async getAppInfo(): Promise<AppInfo> {
    if (this.systemInfo.kms_guest_agent_info) {
      return convertGuestAgentInfoToAppInfo(
        this.systemInfo.kms_guest_agent_info,
      )
    }

    throw new Error(
      'kms_guest_agent_info not available in SystemInfo. This KMS version may not be supported.',
    )
  }

  private async resolveKmsSlug(): Promise<string | null> {
    if (this.kmsInfo.slug) {
      return this.kmsInfo.slug
    }

    try {
      const kmsList = await this.referenceValuesClient.getKmsList()
      const matched = kmsList.find(
        (item) =>
          (this.kmsInfo.contract_address &&
            item.contract_address?.toLowerCase() ===
              this.kmsInfo.contract_address.toLowerCase()) ||
          (this.kmsInfo.url && item.url === this.kmsInfo.url) ||
          (this.kmsInfo.gateway_app_id &&
            item.gateway_app_id === this.kmsInfo.gateway_app_id),
      )
      return matched?.slug ?? null
    } catch {
      return null
    }
  }

  protected override async getQuote(): Promise<QuoteData> {
    const guestAgentInfo = this.systemInfo.kms_guest_agent_info
    const leafCert = guestAgentInfo?.app_certificates?.find(
      (cert) => !cert.is_ca,
    )

    if (guestAgentInfo && leafCert?.quote) {
      if (this.registrySmartContract) {
        const contractKmsInfo = await this.registrySmartContract.kmsInfo()
        this.certificateAuthorityPublicKey = contractKmsInfo.caPubkey
      }

      const rawQuote = leafCert.quote
      const quote = (
        rawQuote.startsWith('0x') ? rawQuote : `0x${rawQuote}`
      ) as `0x${string}`
      return {
        quote,
        eventlog: guestAgentInfo.tcb_info.event_log,
      }
    }

    if (this.registrySmartContract) {
      return super.getQuote()
    }

    const slug = await this.resolveKmsSlug()
    if (slug) {
      const refValues =
        await this.referenceValuesClient.getKmsReferenceValues(slug)
      const caPubkey = (refValues as {ca_pubkey?: unknown}).ca_pubkey
      if (typeof caPubkey === 'string' && caPubkey.startsWith('0x')) {
        this.certificateAuthorityPublicKey = caPubkey as `0x${string}`
      }
      if (refValues.quote && refValues.event_log) {
        const quote = (
          refValues.quote.startsWith('0x')
            ? refValues.quote
            : `0x${refValues.quote}`
        ) as `0x${string}`
        return {
          quote,
          eventlog: refValues.event_log,
        }
      }
    }

    throw new Error(
      `KMS quote unavailable for ${this.kmsInfo.url} (no kms_guest_agent_info, on-chain KMS contract, or Reference Values)`,
    )
  }
}

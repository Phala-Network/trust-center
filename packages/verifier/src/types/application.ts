import type {EventLog, Quote} from './core'
import type {ImageVersionString, KmsVersionString} from './metadata'
import type {AppId, ContractAddress} from './utils'

/**
 * Types related to application configuration and deployment.
 */

/**
 * Represents the application composition configuration for DStack deployment.
 */
export interface AppCompose {
  /** Version of the manifest format */
  manifest_version: number
  /** Application name */
  name: string
  /** Container runtime configuration */
  runner: string
  /** Path to the Docker Compose file */
  docker_compose_file: string
  /** Whether KMS (Key Management Service) is enabled */
  kms_enabled: boolean
  /** Whether Gateway service is enabled */
  gateway_enabled: boolean
  /** Whether local key provider is enabled */
  local_key_provider_enabled: boolean
  /** Identifier for the key provider */
  key_provider_id: string
  /** Whether logs are publicly accessible */
  public_logs: boolean
  /** Whether system information is publicly accessible */
  public_sysinfo: boolean
  /** List of allowed environment variables */
  allowed_envs: string[]
  /** Whether to disable instance ID generation */
  no_instance_id: boolean
  /** Whether secure time synchronization is enabled */
  secure_time: boolean
  /** Script to run before launch */
  pre_launch_script: string
  /** Hash of the launch token */
  launch_token_hash: string
}

/**
 * Represents the TCB (Trusted Computing Base) information containing measurement registers.
 */
export interface TcbInfo {
  /** Measurement Register for Trust Domain (MRTD) */
  mrtd: string
  /** Runtime Measurement Register 0 */
  rtmr0: string
  /** Runtime Measurement Register 1 */
  rtmr1: string
  /** Runtime Measurement Register 2 */
  rtmr2: string
  /** Runtime Measurement Register 3 */
  rtmr3: string
  /** Aggregated measurement register value */
  mr_aggregated: string
  /** Hash of the operating system image */
  os_image_hash: string
  /** Hash of the Docker Compose configuration */
  compose_hash: string
  /** Unique identifier for the device */
  device_id: string
  /** Complete event log for this TCB */
  event_log: EventLog
  /** Application composition configuration as JSON string */
  app_compose: string
}

/**
 * Legacy TCB information format with different field names and structure.
 * Used by older Phala Cloud applications with slightly different measurement data format.
 */
export interface LegacyTcbInfo {
  /** Hash of the root filesystem */
  rootfs_hash: string
  /** Measurement Register for Trust Domain (MRTD) */
  mrtd: string
  /** Runtime Measurement Register 0 */
  rtmr0: string
  /** Runtime Measurement Register 1 */
  rtmr1: string
  /** Runtime Measurement Register 2 */
  rtmr2: string
  /** Runtime Measurement Register 3 */
  rtmr3: string
  /** Complete event log for this TCB */
  event_log: EventLog
  /** Application composition configuration as parsed JSON object */
  app_compose: string
}

/**
 * Represents the key provider information for cryptographic operations.
 */
export interface KeyProvider {
  /** Human-readable name of the key provider */
  name: string
  /** Unique identifier for the key provider */
  id: string
}

/**
 * Intermediate VM configuration format used in dstack 0.5.0 - 0.5.2.
 * Contains only the core fields without extended configuration options.
 */
export interface BasicVmConfig {
  /** Hash of the operating system image */
  os_image_hash: string
  /** Number of CPU cores allocated */
  cpu_count: number
  /** Memory size in bytes */
  memory_size: number
}

/**
 * Full VM configuration format used in dstack >= 0.5.3.
 * Represents the complete virtual machine configuration for TEE deployment.
 *
 * Different dstack versions have different vm_config formats:
 * - prod7+: has qemu_single_pass_add_pages, pic
 * - use1/use2: has qemu_version, image
 */
export interface VmConfig {
  tdx_attestation_variant?: 'legacy' | 'lite'
  tdx_measurement?: {measurement: string; checksum_file: string}
  ovmf_variant?: string
  [key: string]: unknown

  /** Specification version for the VM configuration */
  spec_version: number
  /** Hash of the operating system image */
  os_image_hash: string
  /** Number of CPU cores allocated */
  cpu_count: number
  /** Memory size in bytes */
  memory_size: number
  /** Whether QEMU uses single-pass page addition (prod7+ format) */
  qemu_single_pass_add_pages?: boolean
  /** Whether Programmable Interrupt Controller is enabled (prod7+ format) */
  pic?: boolean
  /** QEMU version string (use1/use2 format) */
  qemu_version?: string
  /** Image name (use1/use2 format) */
  image?: string
  /** Size of the 64-bit PCI memory hole */
  pci_hole64_size: number
  /** Whether huge pages are enabled */
  hugepages: boolean
  /** Number of GPUs allocated */
  num_gpus: number
  /** Number of NVSwitches allocated */
  num_nvswitches: number
  /** Whether hotplug functionality is disabled */
  hotplug_off: boolean
}

/**
 * Legacy application info format used by Phala Cloud for older applications.
 * This format has tcb_info with a different structure than the standard TcbInfo.
 */
export interface LegacyAppInfo {
  /** Unique application identifier */
  app_id: string
  /** Unique instance identifier for this deployment */
  instance_id: string
  /** Application certificate for authentication */
  app_cert: string
  /** Trusted Computing Base information in legacy format */
  tcb_info: LegacyTcbInfo
  /** Human-readable application name */
  app_name: string
  /** Whether logs are publicly accessible */
  public_logs: boolean
  /** Whether system information is publicly accessible */
  public_sysinfo: boolean
}

/**
 * Represents comprehensive application information for TEE attestation.
 * Supports both intermediate (0.5.0-0.5.2) and full (>=0.5.3) VM config formats.
 */
export interface AppInfo {
  /** Unique application identifier */
  app_id: string
  /** Unique instance identifier for this deployment */
  instance_id: string
  /** Application certificate for authentication */
  app_cert: string
  /** Trusted Computing Base information */
  tcb_info: TcbInfo
  /** Human-readable application name */
  app_name: string
  /** Device identifier where the app is running */
  device_id: string
  /** Aggregated measurement register value */
  mr_aggregated: string
  /** Hash of the operating system image */
  os_image_hash: string
  /** Key provider configuration */
  key_provider_info: KeyProvider
  /** Hash of the Docker Compose configuration */
  compose_hash: string
  /** Virtual machine configuration (supports both intermediate and full formats) */
  vm_config: BasicVmConfig | VmConfig
}

/**
 * Information about KMS (Key Management Service) for a DStack application.
 */
export interface KmsInfo {
  /** Contract address of the KMS, null if not deployed on-chain */
  contract_address: ContractAddress | null
  /** Chain ID where the contract is deployed, null for legacy versions without governance contracts */
  chain_id: number | null
  /** KMS slug identifier (e.g. "phala-kms-base") */
  slug?: string | null
  /** Chain ID where the split policy contract is deployed */
  policy_chain_id?: number | null
  /** Split policy contract address */
  policy_contract_address?: ContractAddress | null
  /** Version of the KMS software, like "v0.5.3 (git:ca4af023e974427e4153)" */
  version: KmsVersionString
  /** URL endpoint for the KMS service */
  url: string
  /** Gateway application ID associated with this KMS */
  gateway_app_id: AppId | null
  /** URL endpoint for the associated Gateway service */
  gateway_app_url: string
  /** Base domain for the associated Gateway service */
  gateway_base_domain?: string | null
  /** KMS type identifier (e.g. "phala"), present in new Cloud API format */
  kms_type?: string
}

export type TeeType = 'tdx' | 'sev-snp'

export interface SevSnpReport {
  report?: string
  cert_chain?: string
  measurement?: string
  tcb_status?: string
  advisory_ids?: string[]
  [key: string]: unknown
}

/**
 * Instance information containing attestation data.
 */
export interface DstackInstance {
  instance_id?: string
  vm_config?: string
  /** TEE hardware type */
  tee?: TeeType
  /** Cryptographic quote from the TEE */
  quote: Quote
  /** SEV-SNP attestation report material */
  sev_snp?: SevSnpReport | null
  /** Event log containing measurement data */
  eventlog: EventLog
  /** Version of the DStack OS image, like "dstack[-nvidia][-dev]-0.5.3" */
  image_version: ImageVersionString
}

/**
 * Certificate information from app_certificates array in GuestAgentInfo.
 */
export interface AppCertificate {
  subject: {
    common_name: string
    organization: string | null
    country: string | null
    state: string | null
    locality: string | null
  }
  issuer: {
    common_name: string
    organization: string | null
    country: string | null
  }
  serial_number: string
  not_before: string
  not_after: string
  version: string
  fingerprint: string
  signature_algorithm: string
  sans: string[] | null
  is_ca: boolean
  position_in_chain: number
  quote: string | null
  app_id: string | null
  cert_usage: string | null
}

/**
 * TCB info structure from GuestAgentInfo (uses legacy format with rootfs_hash).
 */
export interface GuestAgentTcbInfo {
  mrtd: string
  rootfs_hash: string | null
  rtmr0: string
  rtmr1: string
  rtmr2: string
  rtmr3: string
  event_log: EventLog
  app_compose: string
}

/**
 * Guest Agent Info from Cloud API for KMS and Gateway.
 * Contains application info in a format similar to LegacyAppInfo.
 */
export interface GuestAgentInfo {
  app_id: string
  instance_id: string
  app_name: string
  device_id: string
  public_logs: boolean
  public_sysinfo: boolean
  mr_aggregated: string
  os_image_hash: string | null
  mr_key_provider: string | null
  /** JSON string containing KeyProvider */
  key_provider_info: string
  compose_hash: string
  /** JSON string containing VmConfig */
  vm_config: string
  tcb_info: GuestAgentTcbInfo
  app_certificates?: AppCertificate[]
}

/**
 * Complete system information including KMS details and attestation instances.
 */
export interface SystemInfo {
  /** Application ID */
  app_id: AppId
  /** Contract address with 0x prefix, null if not deployed on-chain */
  contract_address: ContractAddress | null
  /** KMS configuration and endpoints */
  kms_info: KmsInfo
  /** Array of attestation instances */
  instances: DstackInstance[]
  /** QEMU version used for the VM */
  qemu_version?: string | null
  /** KMS Guest Agent info from Cloud API */
  kms_guest_agent_info?: GuestAgentInfo | null
  /** Gateway Guest Agent info from Cloud API */
  gateway_guest_agent_info?: GuestAgentInfo | null
}

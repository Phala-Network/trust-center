import {z} from 'zod'

import {AppIdSchema, ContractAddressSchema} from './types/utils'

// Zod schemas for JSON parsing validation

export const LogEntrySchema = z
  .object({
    imr: z.number(),
    event_type: z.number(),
    digest: z.string(),
    event: z.string(),
    event_payload: z.string(),
  })
  .passthrough()

export const EventLogSchema = z.array(LogEntrySchema)

export const QuoteSchema = z
  .string()
  .refine(
    (val): val is `0x${string}` => val.startsWith('0x'),
    'Quote must be a hex string starting with 0x',
  )

export const TeeTypeSchema = z.enum(['tdx', 'sev-snp'])

export const SevSnpReportSchema = z
  .object({
    report: z.string().optional(),
    cert_chain: z.string().optional(),
    measurement: z.string().optional(),
    tcb_status: z.string().optional(),
    advisory_ids: z.array(z.string()).optional(),
  })
  .passthrough()

export const KmsInfoSchema = z.object({
  contract_address: z
    .string()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .pipe(z.union([z.null(), ContractAddressSchema])),
  chain_id: z.number().nullable(),
  slug: z.string().nullable().optional(),
  policy_chain_id: z.number().nullable().optional(),
  policy_contract_address: z
    .string()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .pipe(z.union([z.null(), ContractAddressSchema]))
    .optional(),
  version: z.string(),
  url: z.string(),
  gateway_app_id: z
    .string()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .pipe(z.union([z.null(), AppIdSchema])),
  gateway_app_url: z.string(),
  gateway_base_domain: z.string().nullable().optional(),
  kms_type: z.string().optional(),
})

/**
 * TcbInfo schema embedded in new-format instance responses.
 * Contains measurement registers and event log.
 */
export const InstanceTcbInfoSchema = z.object({
  mrtd: z.string(),
  rootfs_hash: z.string().nullable(),
  rtmr0: z.string(),
  rtmr1: z.string(),
  rtmr2: z.string(),
  rtmr3: z.string(),
  event_log: EventLogSchema,
  app_compose: z.string(),
})

/**
 * DstackInstance schema that supports both old and new Cloud API formats:
 * - Old format: top-level `eventlog` field
 * - New format: `tcb_info.event_log` field (no top-level eventlog)
 */
export const DstackInstanceSchema = z
  .object({
    tee: TeeTypeSchema.optional(),
    quote: z.string().nullable().optional(),
    sev_snp: SevSnpReportSchema.nullable().optional(),
    instance_id: z.string().nullable().optional(),
    vm_config: z.string().nullable().optional(),
    // Old format: top-level eventlog
    eventlog: EventLogSchema.nullable().optional(),
    // New format: tcb_info with nested event_log
    tcb_info: InstanceTcbInfoSchema.nullable().optional(),
    image_version: z
      .string()
      .nullable()
      .optional()
      .transform((val) => {
        if (!val) return val

        const trimmed = val.trim()

        // Fix common malformation: "vnvidia-" instead of "dstack-nvidia-"
        if (trimmed.startsWith('vnvidia-')) {
          const corrected = `dstack-nvidia-${trimmed.slice(8)}`
          console.warn(
            `[Schema] Auto-corrected malformed image_version from API: "${val}" -> "${corrected}"`,
          )
          return corrected
        }

        return trimmed
      })
      .refine((val) => !val || val.startsWith('dstack-'), {
        message:
          'image_version must start with "dstack-" (format: dstack-[nvidia-][dev-]<version>)',
      }),
  })
  .transform((data) => ({
    ...data,
    // Normalize: prefer top-level eventlog, fall back to tcb_info.event_log
    eventlog: data.eventlog ?? data.tcb_info?.event_log,
  }))

/**
 * Guest Agent Info schema for KMS and Gateway responses from Cloud API.
 * This format uses LegacyTcbInfo structure (rootfs_hash instead of modern fields).
 */
export const GuestAgentInfoSchema = z.object({
  app_id: z.string(),
  instance_id: z.string(),
  app_name: z.string(),
  device_id: z.string(),
  public_logs: z.boolean(),
  public_sysinfo: z.boolean(),
  mr_aggregated: z.string(),
  os_image_hash: z.string().nullable(),
  mr_key_provider: z.string().nullable(),
  key_provider_info: z.string(), // JSON string
  compose_hash: z.string(),
  vm_config: z.string(), // JSON string
  tcb_info: z.object({
    mrtd: z.string(),
    rootfs_hash: z.string().nullable(),
    rtmr0: z.string(),
    rtmr1: z.string(),
    rtmr2: z.string(),
    rtmr3: z.string(),
    event_log: EventLogSchema,
    app_compose: z.string(),
  }),
  app_certificates: z
    .array(
      z.object({
        subject: z.object({
          common_name: z.string(),
          organization: z.string().nullable(),
          country: z.string().nullable(),
          state: z.string().nullable(),
          locality: z.string().nullable(),
        }),
        issuer: z.object({
          common_name: z.string(),
          organization: z.string().nullable(),
          country: z.string().nullable(),
        }),
        serial_number: z.string(),
        not_before: z.string(),
        not_after: z.string(),
        version: z.string(),
        fingerprint: z.string(),
        signature_algorithm: z.string(),
        sans: z.array(z.string()).nullable(),
        is_ca: z.boolean(),
        position_in_chain: z.number(),
        quote: z.string().nullable(),
        app_id: z.string().nullable(),
        cert_usage: z.string().nullable(),
      }),
    )
    .optional(),
})

export const AcmeInfoSchema = z
  .object({
    account_uri: z.string(),
    quoted_hist_keys: z
      .array(
        z.object({
          public_key: z.string(),
          quote: z.string(),
          attestation: z.string().optional(),
        }),
      )
      .optional()
      .default([]),
    account_quote: z.string(),
    account_attestation: z.string().optional(),
    // Legacy fields - present in older gateway versions, absent in newer ones
    hist_keys: z.array(z.string()).optional(),
    active_cert: z.string().optional(),
    base_domain: z.string().optional(),
  })
  .transform((data) => ({
    ...data,
    // Derive hist_keys from quoted_hist_keys if not provided by legacy API
    hist_keys: data.hist_keys ?? data.quoted_hist_keys.map((k) => k.public_key),
  }))

export const SystemInfoSchema = z.object({
  app_id: AppIdSchema,
  contract_address: z
    .string()
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .pipe(z.union([z.null(), ContractAddressSchema])),
  kms_info: KmsInfoSchema,
  instances: z.array(DstackInstanceSchema),
  qemu_version: z.string().nullable().optional(),
  kms_guest_agent_info: GuestAgentInfoSchema.nullable().optional(),
  gateway_guest_agent_info: GuestAgentInfoSchema.nullable().optional(),
})

export const TcbEvaluationResponseSchema = z
  .object({
    app_id: z.string().optional(),
    status: z.string().optional(),
    tcb_status: z.string().optional(),
    advisory_ids: z.array(z.string()).optional(),
    instances: z.array(z.record(z.string(), z.unknown())).optional(),
    evaluated_at: z.string().optional(),
  })
  .passthrough()

export const ContractFactsResponseSchema = z
  .object({
    app_id: z.string().optional(),
    chain_id: z.number().nullable().optional(),
    contract_address: z.string().nullable().optional(),
    policy_chain_id: z.number().nullable().optional(),
    policy_contract_address: z.string().nullable().optional(),
    current_epoch: z.number().nullable().optional(),
    allowed_compose_hashes: z.array(z.string()).optional(),
    kms_contract_address: z.string().nullable().optional(),
    kms_slug: z.string().nullable().optional(),
  })
  .passthrough()

export const KmsListItemSchema = z
  .object({
    slug: z.string(),
    name: z.string().optional(),
    chain_id: z.number().nullable().optional(),
    contract_address: z.string().nullable().optional(),
    policy_chain_id: z.number().nullable().optional(),
    policy_contract_address: z.string().nullable().optional(),
    gateway_app_id: z.string().nullable().optional(),
    gateway_base_domain: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
  })
  .passthrough()

export const KmsReferenceValuesSchema = z
  .object({
    slug: z.string().optional(),
    mrtd: z.string().nullable().optional(),
    rtmr0: z.string().nullable().optional(),
    rtmr1: z.string().nullable().optional(),
    rtmr2: z.string().nullable().optional(),
    rtmr3: z.string().nullable().optional(),
    os_image_hash: z.string().nullable().optional(),
    compose_hash: z.string().nullable().optional(),
    app_id: z.string().nullable().optional(),
    chain_id: z.number().nullable().optional(),
    contract_address: z.string().nullable().optional(),
    policy_chain_id: z.number().nullable().optional(),
    policy_contract_address: z.string().nullable().optional(),
    version: z.string().nullable().optional(),
    quote: z.string().nullable().optional(),
    event_log: EventLogSchema.nullable().optional(),
    app_compose: z.string().nullable().optional(),
  })
  .passthrough()

export const GatewayReferenceValuesSchema = z
  .object({
    slug: z.string().optional(),
    gateway_app_id: z.string().nullable().optional(),
    gateway_base_domain: z.string().nullable().optional(),
    os_image_hash: z.string().nullable().optional(),
    compose_hash: z.string().nullable().optional(),
    mrtd: z.string().nullable().optional(),
    rtmr0: z.string().nullable().optional(),
    rtmr1: z.string().nullable().optional(),
    rtmr2: z.string().nullable().optional(),
    rtmr3: z.string().nullable().optional(),
    quote: z.string().nullable().optional(),
    event_log: EventLogSchema.nullable().optional(),
    app_compose: z.string().nullable().optional(),
  })
  .passthrough()

export const OsImagesRegistrySchema = z
  .object({
    images: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .passthrough()

export const VerificationDevicesSchema = z
  .object({
    devices: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .passthrough()

export const PreLaunchScriptResponseSchema = z
  .object({
    scripts: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .passthrough()

export const ManagedInitScriptsResponseSchema = z
  .object({
    scripts: z.array(z.record(z.string(), z.unknown())).optional(),
  })
  .passthrough()

export const AppComposeSchema = z.object({
  manifest_version: z.number(),
  name: z.string(),
  runner: z.string(),
  docker_compose_file: z.string(),
  kms_enabled: z.boolean(),
  gateway_enabled: z.boolean(),
  local_key_provider_enabled: z.boolean(),
  key_provider_id: z.string(),
  public_logs: z.boolean(),
  public_sysinfo: z.boolean(),
  allowed_envs: z.array(z.string()),
  no_instance_id: z.boolean(),
  secure_time: z.boolean(),
  pre_launch_script: z.string(),
  launch_token_hash: z.string(),
})

export const BasicVmConfigSchema = z
  .object({
    os_image_hash: z.string(),
    cpu_count: z.number(),
    memory_size: z.number(),
  })
  .passthrough()

export const VmConfigSchema = z
  .object({
    spec_version: z.number(),
    os_image_hash: z.string(),
    cpu_count: z.number(),
    memory_size: z.number(),
    // Optional fields - different dstack versions have different vm_config formats
    // prod7+: has qemu_single_pass_add_pages, pic
    // use1/use2: has qemu_version, image
    qemu_single_pass_add_pages: z.boolean().optional(),
    pic: z.boolean().optional(),
    qemu_version: z.string().optional(),
    image: z.string().optional(),
    pci_hole64_size: z.number(),
    hugepages: z.boolean(),
    num_gpus: z.number(),
    num_nvswitches: z.number(),
    hotplug_off: z.boolean(),
  })
  .passthrough()

export const TcbInfoSchema = z.object({
  mrtd: z.string(),
  rtmr0: z.string(),
  rtmr1: z.string(),
  rtmr2: z.string(),
  rtmr3: z.string(),
  mr_aggregated: z.string(),
  os_image_hash: z.string(),
  compose_hash: z.string(),
  device_id: z.string(),
  event_log: EventLogSchema,
  app_compose: z.string(),
})

export const LegacyTcbInfoSchema = z.object({
  rootfs_hash: z.string(),
  mrtd: z.string(),
  rtmr0: z.string(),
  rtmr1: z.string(),
  rtmr2: z.string(),
  rtmr3: z.string(),
  event_log: EventLogSchema,
  app_compose: z.string(),
})

export const KeyProviderSchema = z.object({
  name: z.string(),
  id: z.string(),
})

export const AppInfoSchema = z.object({
  app_id: z.string(),
  instance_id: z.string(),
  app_cert: z.string(),
  tcb_info: TcbInfoSchema,
  app_name: z.string(),
  device_id: z.string(),
  mr_aggregated: z.string(),
  os_image_hash: z.string(),
  key_provider_info: KeyProviderSchema,
  compose_hash: z.string(),
  vm_config: z.union([VmConfigSchema, BasicVmConfigSchema]),
})

export const LegacyAppInfoSchema = z.object({
  app_id: z.string(),
  instance_id: z.string(),
  app_cert: z.string(),
  tcb_info: LegacyTcbInfoSchema,
  app_name: z.string(),
  public_logs: z.boolean(),
  public_sysinfo: z.boolean(),
})

export const TDReport10Schema = z.object({
  tee_tcb_svn: z.string(),
  mr_seam: z.string(),
  mr_signer_seam: z.string(),
  seam_attributes: z.string(),
  td_attributes: z.string(),
  xfam: z.string(),
  mr_td: z.string(),
  mr_config_id: z.string(),
  mr_owner: z.string(),
  mr_owner_config: z.string(),
  rt_mr0: z.string(),
  rt_mr1: z.string(),
  rt_mr2: z.string(),
  rt_mr3: z.string(),
  report_data: z.string(),
})

export const VerifyQuoteResultSchema = z.object({
  status: z.string(),
  advisory_ids: z.array(z.string()),
  report: z.object({
    TD10: TDReport10Schema,
  }),
})

export const QuoteHeaderSchema = z.object({
  version: z.number(),
  attestation_key_type: z.number(),
  tee_type: z.number(),
  qe_svn: z.number(),
  pce_svn: z.number(),
  qe_vendor_id: z.string(),
  user_data: z.string(),
})

export const CertDataSchema = z.object({
  cert_type: z.number(),
  body: z.string(),
})

export const QEReportCertSchema = z.object({
  qe_report: z.string(),
  qe_report_signature: z.string(),
  qe_auth_data: z.string(),
  certification_data: CertDataSchema,
})

export const AuthDataSchema = z.object({
  V4: z.object({
    ecdsa_signature: z.string(),
    ecdsa_attestation_key: z.string(),
    certification_data: CertDataSchema,
    qe_report_data: QEReportCertSchema,
  }),
})

export const QuoteResultSchema = z.object({
  header: QuoteHeaderSchema,
  report: z.object({
    TD10: TDReport10Schema,
  }),
  auth_data: AuthDataSchema,
})

export const OsMeasurementSchema = z.object({
  mrtd: z.string(),
  rtmr0: z.string(),
  rtmr1: z.string(),
  rtmr2: z.string(),
})

export const ExtendedQuoteDataSchema = z.object({
  quote: z.string(),
  event_log: z.string(),
  vm_config: z.string().optional(),
})

export const NvidiaEvidenceSchema = z.object({
  certificate: z.string(),
  evidence: z.string(),
  arch: z.string(),
})

export const NvidiaPayloadSchema = z.object({
  nonce: z.string(),
  evidence_list: z.array(NvidiaEvidenceSchema),
  arch: z.string(),
})

export const AttestationSchema = z.object({
  signing_address: z.string(),
  intel_quote: z.string(),
  nvidia_payload: NvidiaPayloadSchema,
  event_log: z.array(LogEntrySchema),
  info: AppInfoSchema,
})

export const AttestationBundleSchema = AttestationSchema.extend({
  all_attestations: z.array(AttestationSchema),
})

// Safe JSON parsing functions using Zod validation
export function safeParseEventLog(jsonString: string) {
  const parsed = JSON.parse(jsonString)
  return EventLogSchema.parse(parsed)
}

export function safeParseQuoteResult(jsonString: string) {
  const parsed = JSON.parse(jsonString)
  return VerifyQuoteResultSchema.parse(parsed)
}

export function safeParseQuoteData(jsonString: string) {
  const parsed = JSON.parse(jsonString)
  return QuoteResultSchema.parse(parsed)
}

export function safeParseOsMeasurement(jsonString: string) {
  const parsed = JSON.parse(jsonString)
  return OsMeasurementSchema.parse(parsed)
}

export function safeParseQuoteExt(jsonString: string) {
  const parsed = JSON.parse(jsonString)
  return ExtendedQuoteDataSchema.parse(parsed)
}

// Generic safe parse function with schema parameter
export function safeParse<T>(jsonString: string, schema: z.ZodSchema<T>): T {
  const parsed = JSON.parse(jsonString)
  return schema.parse(parsed)
}

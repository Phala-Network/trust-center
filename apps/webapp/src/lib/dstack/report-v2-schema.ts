import type {TrustReportSnapshotV2} from '@phala/dstack-verifier'
import {z} from 'zod'

const EventLogEntryV2Schema = z.object({
  imr: z.number(),
  event_type: z.number(),
  digest: z.string(),
  event: z.string(),
  event_payload: z.string(),
})

const TrustReportInstanceV2Schema = z.object({
  instanceId: z.string().optional(),
  tee: z.enum(['tdx', 'sev-snp']),
  imageVersion: z.string(),
  quote: z.string().optional(),
  sevSnp: z.record(z.string(), z.unknown()).nullable().optional(),
  vmConfig: z.string().optional(),
  eventLog: z.array(EventLogEntryV2Schema),
  tcbInfo: z
    .object({
      mrtd: z.string().optional(),
      rtmr0: z.string().optional(),
      rtmr1: z.string().optional(),
      rtmr2: z.string().optional(),
      rtmr3: z.string().optional(),
      osImageHash: z.string().optional(),
      composeHash: z.string().optional(),
      appCompose: z.string().optional(),
    })
    .optional(),
  verification: z.object({
    hardwareValid: z.boolean(),
    osValid: z.boolean(),
    sourceCodeValid: z.boolean(),
    tcbStatus: z.string().optional(),
    advisoryIds: z.array(z.string()).optional(),
    errors: z.array(z.string()).optional(),
  }),
})

export const ClientTrustReportSnapshotV2Schema: z.ZodType<TrustReportSnapshotV2> =
  z.object({
    version: z.literal(2),
    generatedAt: z.string(),
    app: z.object({
      appId: z.string(),
      domain: z.string(),
      kmsSlug: z.string().nullable().optional(),
      chainId: z.number().nullable().optional(),
      contractAddress: z.string().nullable().optional(),
      policyChainId: z.number().nullable().optional(),
      policyContractAddress: z.string().nullable().optional(),
      kmsContractAddress: z.string().nullable().optional(),
      gatewayAppId: z.string().nullable().optional(),
      gatewayBaseDomain: z.string().nullable().optional(),
    }),
    instances: z.array(TrustReportInstanceV2Schema),
    kms: z.object({
      version: z.string(),
      slug: z.string().nullable().optional(),
      contractAddress: z.string().nullable().optional(),
      chainId: z.number().nullable().optional(),
      policyChainId: z.number().nullable().optional(),
      policyContractAddress: z.string().nullable().optional(),
      gatewayAppId: z.string().nullable().optional(),
      gatewayBaseDomain: z.string().nullable().optional(),
      referenceValues: z.record(z.string(), z.unknown()).nullable().optional(),
    }),
    gateway: z.object({
      appId: z.string().nullable().optional(),
      url: z.string().nullable().optional(),
      baseDomain: z.string().nullable().optional(),
      acmeAccountUri: z.string().nullable().optional(),
      dnsCaaValid: z.boolean().nullable().optional(),
      ctLogValid: z.boolean().nullable().optional(),
      referenceValues: z.record(z.string(), z.unknown()).nullable().optional(),
    }),
    contractFacts: z
      .object({
        chainId: z.number().nullable().optional(),
        contractAddress: z.string().nullable().optional(),
        policyChainId: z.number().nullable().optional(),
        policyContractAddress: z.string().nullable().optional(),
        currentEpoch: z.number().nullable().optional(),
        allowedComposeHashes: z.array(z.string()).optional(),
        isComposeHashRegistered: z.boolean().nullable().optional(),
      })
      .nullable()
      .optional(),
    tcbEvaluation: z
      .object({
        status: z.string().optional(),
        tcbStatus: z.string().optional(),
        advisoryIds: z.array(z.string()).optional(),
        evaluatedAt: z.string().optional(),
      })
      .nullable()
      .optional(),
    summary: z.object({
      success: z.boolean(),
      totalInstances: z.number(),
      verifiedInstances: z.number(),
      failures: z.array(
        z.object({
          componentId: z.string().optional(),
          error: z.string(),
        }),
      ),
      errors: z.array(z.object({message: z.string()})),
    }),
  })

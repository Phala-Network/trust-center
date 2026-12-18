import {describe, expect, test} from 'bun:test'
import {
  type DbExecutor,
  UpstreamAppDataSchema,
  type UpstreamProfileData,
} from '@phala/trust-center-db'

import {createAppService} from './appService'
import {createProfileService} from './profileService'
import type {QueueService} from './queue'
import {convertToAppRecord, createSyncService} from './syncService'

describe('zero-leak sync & purge unit tests', () => {
  test('UpstreamAppDataSchema allows omitting PII and compose fields', () => {
    const parsed = UpstreamAppDataSchema.parse({
      dstack_app_id: '0x1234',
      app_id: 42,
      app_name: 'My App',
      workspace_id: 7,
      chain_id: 8453,
      kms_contract_address: '0xkms',
      kms_slug: 'phala-kms-base',
      policy_chain_id: 8453,
      policy_contract_address: '0xpolicy',
      contract_address: '0xapp',
      base_image: 'dstack-0.5.4',
      tproxy_base_domain: null,
      gateway_domain_suffix: 'dstack-pha-prod7.phala.network',
      listed: true,
      flag_public_tcbinfo: true,
      enabled_ssh_access: false,
      app_created_at: '2026-01-01T00:00:00Z',
      vm_created_at: '2026-01-01T00:00:00Z',
    })

    expect(parsed.kms_slug).toBe('phala-kms-base')
    expect(parsed.policy_chain_id).toBe(8453)
    expect(parsed.policy_contract_address).toBe('0xpolicy')
    expect(parsed.flag_public_tcbinfo).toBe(true)
    expect(parsed.enabled_ssh_access).toBe(false)
  })

  test('convertToAppRecord strips PII/compose and folds flag_public_tcbinfo into isPublic', () => {
    const hiddenRecord = convertToAppRecord({
      dstack_app_id: 'abcd1234',
      app_id: 100,
      app_name: 'Test App',
      workspace_id: 9,
      creator_id: 999,
      chain_id: 8453,
      kms_contract_address: '0xkms',
      kms_slug: 'prod-kms',
      policy_chain_id: 8453,
      policy_contract_address: '0xpolicy',
      contract_address: null,
      base_image: 'dstack-0.5.4',
      tproxy_base_domain: null,
      gateway_domain_suffix: 'prod7.phala.network',
      listed: true,
      flag_public_tcbinfo: false,
      enabled_ssh_access: true,
      username: 'Renalabs',
      email: 'volod@opendatalabs.xyz',
      app_created_at: '2026-01-01T00:00:00Z',
      vm_created_at: '2026-01-01T00:00:00Z',
      docker_compose_file: 'image: primuslabs/attestor-node',
    })

    expect(hiddenRecord.username).toBeNull()
    expect(hiddenRecord.email).toBeNull()
    expect(hiddenRecord.creatorId).toBe(0)
    expect(hiddenRecord.customUser).toBeNull()
    expect(hiddenRecord.isPublic).toBe(false)

    const publicRecord = convertToAppRecord({
      dstack_app_id: 'abcd1234',
      app_id: 100,
      app_name: 'Test App',
      workspace_id: 9,
      chain_id: 8453,
      kms_contract_address: '0xkms',
      contract_address: null,
      base_image: 'dstack-0.5.4',
      tproxy_base_domain: null,
      gateway_domain_suffix: 'prod7.phala.network',
      listed: true,
      flag_public_tcbinfo: true,
      app_created_at: '2026-01-01T00:00:00Z',
      vm_created_at: '2026-01-01T00:00:00Z',
    })
    expect(publicRecord.isPublic).toBe(true)
  })

  test('syncService fetches /api/v1/trust-center/apps and /profiles with Bearer token', async () => {
    const calls: Array<{url: string; auth: string | null}> = []
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url
      const headers = new Headers(init?.headers)
      calls.push({url, auth: headers.get('authorization')})
      return new Response(JSON.stringify({data: []}), {
        status: 200,
        headers: {'content-type': 'application/json'},
      })
    }) as typeof fetch

    try {
      const syncService = createSyncService(
        {
          phalaCloudApiKey: 'test-tc-token',
          phalaCloudApiUrl: 'https://cloud-api.example.test/',
        },
        {} as QueueService,
        {} as ReturnType<typeof createProfileService>,
        {getDb: () => ({})} as unknown as ReturnType<typeof createAppService>,
      )

      await syncService.fetchApps()
      await syncService.fetchProfiles()

      expect(calls).toEqual([
        {
          url: 'https://cloud-api.example.test/api/v1/trust-center/apps',
          auth: 'Bearer test-tc-token',
        },
        {
          url: 'https://cloud-api.example.test/api/v1/trust-center/profiles',
          auth: 'Bearer test-tc-token',
        },
      ])
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test('profileService.upsertProfiles ignores user entity profiles defensively', async () => {
    const profileService = createProfileService(
      'postgres://postgres@127.0.0.1:1/db',
    )
    const userOnlyProfiles: UpstreamProfileData[] = [
      {
        entity_type: 'user',
        entity_id: 1,
        display_name: 'Private User',
        avatar_url: null,
        description: null,
        custom_domain: null,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: null,
      },
    ]

    let touchedExecutor = false
    const fakeExecutor = {
      insert() {
        touchedExecutor = true
        throw new Error('Should not insert user profiles')
      },
    } as unknown as DbExecutor

    const changed = await profileService.upsertProfiles(
      userOnlyProfiles,
      fakeExecutor,
    )
    expect(changed).toBe(0)
    expect(touchedExecutor).toBe(false)
  })

  test('appService.purgeAppArtifacts deletes verification_tasks and non-null S3 keys', async () => {
    const appService = createAppService('postgres://postgres@127.0.0.1:1/db')
    const deletedS3Keys: string[] = []
    let deletedFromTasks = false

    const fakeExecutor = {
      select() {
        return {
          from() {
            return {
              where: async () => [
                {s3Key: 'report-1.json'},
                {s3Key: null},
                {s3Key: 'report-2.json'},
                {s3Key: 'report-1.json'},
              ],
            }
          },
        }
      },
      delete() {
        deletedFromTasks = true
        return {
          where() {
            return {
              returning: async () => [{id: 't1'}, {id: 't2'}],
            }
          },
        }
      },
    } as unknown as DbExecutor

    const result = await appService.purgeAppArtifacts(
      ['app-1'],
      async (key) => {
        deletedS3Keys.push(key)
      },
      fakeExecutor,
    )

    expect(deletedFromTasks).toBe(true)
    expect(deletedS3Keys).toEqual(['report-1.json', 'report-2.json'])
    expect(result).toEqual({deletedTasks: 2, deletedS3Objects: 2})
  })
})

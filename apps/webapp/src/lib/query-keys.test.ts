import {describe, expect, test} from 'bun:test'

import {
  normalizeAppsQueryParams,
  normalizeDstackVersionsParams,
  queryKeys,
} from './query-keys'

describe('canonical query keys', () => {
  test('SSR and client apps query keys match when optional fields are undefined or empty', () => {
    const ssrKey = queryKeys.apps({sortBy: 'appName', perPage: 24})
    const clientKey = queryKeys.apps({
      sortBy: 'appName',
      keyword: '   ',
      dstackVersions: [],
      username: undefined,
      perPage: 24,
    })
    expect(ssrKey).toEqual(clientKey)
  })

  test('normalizes dstackVersions ordering and trims keyword', () => {
    expect(
      normalizeAppsQueryParams({
        keyword: '  blindfill  ',
        dstackVersions: ['dstack-0.6.7', 'dstack-0.5.5'],
      }),
    ).toEqual({
      keyword: 'blindfill',
      dstackVersions: ['dstack-0.5.5', 'dstack-0.6.7'],
      perPage: 24,
    })
  })

  test('SSR and client dstack-versions query keys match with empty keyword', () => {
    expect(queryKeys.dstackVersions()).toEqual(
      queryKeys.dstackVersions({keyword: '', username: undefined}),
    )
    expect(normalizeDstackVersionsParams({keyword: '  tdx '})).toEqual({
      keyword: 'tdx',
    })
  })
})

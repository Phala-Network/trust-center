import type {Data} from '@/data/schema'

export type CardKind = 'gateway' | 'kms' | 'app'

export interface CardTheme {
  title: string
  card: string
}

export const getKindFromItemId = (id: string): CardKind => {
  if (id.startsWith('gateway')) return 'gateway'
  if (id.startsWith('kms')) return 'kms'
  return 'app'
}

const VENDOR_THEMES: Record<string, CardTheme> = {
  intel: {
    title: 'bg-intel-blue-500 text-white',
    card: 'bg-intel-blue-50',
  },
  nvidia: {
    title: 'bg-nvidia-green-500 text-white',
    card: 'bg-nvidia-green-50',
  },
}

const KIND_THEMES: Record<CardKind, CardTheme> = {
  gateway: {
    title: 'bg-phala-orange-500 text-white',
    card: 'bg-phala-orange-50',
  },
  kms: {title: 'bg-primary-700 text-white', card: 'bg-primary-50'},
  app: {title: 'bg-phala-blue-500 text-white', card: 'bg-phala-blue-50'},
}

const getVendorFromIcon = (vendorIcon?: string): string | null => {
  if (!vendorIcon) return null
  if (vendorIcon.includes('intel')) return 'intel'
  if (vendorIcon.includes('nvidia')) return 'nvidia'
  return null
}

export const getKindTheme = (kind: CardKind): CardTheme => KIND_THEMES[kind]

export const getCardTheme = (item: {
  id: string
  vendorIcon?: string
}): CardTheme => {
  const vendor = getVendorFromIcon(item.vendorIcon)
  if (vendor && VENDOR_THEMES[vendor]) return VENDOR_THEMES[vendor]
  return KIND_THEMES[getKindFromItemId(item.id)]
}

export const getVendorIconSrc = (icon: string) => {
  const darkIcons: Record<string, string> = {
    '/nvidia.svg': '/nvidia_dark.svg',
    '/dstack.svg': '/dstack_dark.svg',
    '/logo.svg': '/logo_dark.svg',
  }
  return {
    light: icon,
    dark: darkIcons[icon] || icon,
  }
}

export function shouldShowItaCertifiedBadge(
  itemId: string,
  attestationData: Array<{id: string; fields?: Record<string, unknown>}>,
): boolean {
  const itaValue = attestationData.find((o) => o.id === itemId)?.fields
    ?.intel_trust_authority
  if (typeof itaValue === 'string') {
    return itaValue.trim() !== '' && itaValue !== 'N/A'
  }
  return itaValue !== undefined && itaValue !== null
}

export function collectReportItemFields(
  fields: Array<{objectId: string; field: string}> | undefined,
  attestationData: Data,
): {fieldValues: Record<string, unknown>; quoteValue: string | undefined} {
  const fieldValues: Record<string, unknown> = {}
  let quoteValue: string | undefined
  if (!fields || fields.length === 0) {
    return {fieldValues, quoteValue}
  }

  const objectById = new Map<string, Data[number]>(attestationData.map((o) => [o.id, o]))
  for (const f of fields) {
    const obj = objectById.get(f.objectId)
    const value = obj?.fields?.[f.field]
    if (value !== undefined && value !== null) {
      fieldValues[f.field] = value
      if (f.field === 'intel_attestation_report') {
        quoteValue = String(value)
      }
    }
  }
  return {fieldValues, quoteValue}
}

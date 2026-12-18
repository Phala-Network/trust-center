export const REFERENCE_VALUES_BASE_URL =
  'https://cloud.phala.com/reference-values'

export const PUBLIC_COPY = {
  devImageWarning:
    'dev images include SSH and the SSH key is not in the compose hash, so the guarantee is weaker',
  port8090Note: 'Guest agent port 8090 is open to Phala Cloud only.',
  phalaKmsNote:
    "When using Phala KMS, only Phala Cloud's nodes may boot the application.",
} as const

export function kmsReferenceUrl(slug?: string | null): string {
  if (!slug) return `${REFERENCE_VALUES_BASE_URL}/kms`
  return `${REFERENCE_VALUES_BASE_URL}/kms/${encodeURIComponent(slug)}`
}

export function gatewayReferenceUrl(slug?: string | null): string {
  if (!slug) return `${REFERENCE_VALUES_BASE_URL}/kms`
  return `${REFERENCE_VALUES_BASE_URL}/kms/${encodeURIComponent(slug)}/gateway`
}

export function osImageReferenceUrl(imageVersion?: string | null): string {
  if (!imageVersion) return `${REFERENCE_VALUES_BASE_URL}/os-images`
  return `${REFERENCE_VALUES_BASE_URL}/os-images#${encodeURIComponent(imageVersion)}`
}

export function devicesReferenceUrl(): string {
  return `${REFERENCE_VALUES_BASE_URL}/devices`
}

export function preLaunchScriptReferenceUrl(): string {
  return `${REFERENCE_VALUES_BASE_URL}/pre-launch-script`
}

import {createPublicClient, http, parseAbi} from 'viem'
import type {Chain} from 'viem/chains'
import {base, baseSepolia, mainnet, sepolia} from 'viem/chains'

import {abi as appAbi} from './abi/DstackApp.json'
import {abi as kmsAbi} from './abi/DstackKms.json'

const ERC165_ABI = parseAbi([
  'function supportsInterface(bytes4 interfaceId) view returns (bool)',
])

const EPOCH_APP_ABI = parseAbi([
  'function currentAppEpoch() view returns (uint256)',
  'function allowedComposeHashesAtEpoch(uint256 epoch, bytes32 composeHash) view returns (bool)',
])

/**
 * Gets the appropriate chain configuration based on chain ID
 */
function getChainFromId(chainId: number): {
  chain: Chain
  rpcUrl?: string
} {
  switch (chainId) {
    case 1:
      return {
        chain: mainnet,
        rpcUrl: process.env.ETHEREUM_RPC_URL,
      }
    case 8453:
      return {
        chain: base,
        rpcUrl: process.env.BASE_RPC_URL,
      }
    case 11155111:
      return {
        chain: sepolia,
        rpcUrl: process.env.SEPOLIA_RPC_URL,
      }
    case 84532:
      return {
        chain: baseSepolia,
        rpcUrl: process.env.BASE_SEPOLIA_RPC_URL,
      }
    default:
      throw new Error(`Unsupported chain ID: ${chainId}`)
  }
}

/**
 * Abstract base class for DStack smart contract interactions.
 */
export abstract class DstackContract {
  protected client
  public address: `0x${string}`
  public chainId: number

  constructor(contractAddress: `0x${string}`, chainId: number) {
    this.address = contractAddress
    this.chainId = chainId
    const {chain, rpcUrl} = getChainFromId(chainId)
    this.client = createPublicClient({
      chain,
      transport: http(rpcUrl),
    })
  }

  /**
   * ERC-165 interface probe (returns false if contract does not implement ERC-165).
   */
  async supportsInterface(interfaceId: `0x${string}`): Promise<boolean> {
    try {
      return (await this.client.readContract({
        address: this.address,
        abi: ERC165_ABI,
        functionName: 'supportsInterface',
        args: [interfaceId],
      })) as boolean
    } catch {
      return false
    }
  }
}

/**
 * DStack App registry contract for managing application compose hashes.
 * Supports both legacy allowedComposeHashes(bytes32) and DstackApp 0.6.4+
 * epoch-based currentAppEpoch() / allowedComposeHashesAtEpoch(uint256, bytes32),
 * as well as split policy contracts.
 */
export class DstackApp extends DstackContract {
  private readonly policyContract?: DstackApp

  constructor(
    contractAddress: `0x${string}`,
    chainId: number,
    policyConfig?: {
      policyContractAddress?: `0x${string}` | null
      policyChainId?: number | null
    },
  ) {
    super(contractAddress, chainId)
    if (
      policyConfig?.policyContractAddress &&
      policyConfig?.policyChainId &&
      policyConfig.policyContractAddress.toLowerCase() !==
        contractAddress.toLowerCase()
    ) {
      this.policyContract = new DstackApp(
        policyConfig.policyContractAddress,
        policyConfig.policyChainId,
      )
    }
  }

  async getCurrentAppEpoch(): Promise<bigint | null> {
    const target = this.policyContract ?? this
    try {
      return (await target.client.readContract({
        address: target.address,
        abi: EPOCH_APP_ABI,
        functionName: 'currentAppEpoch',
      })) as bigint
    } catch {
      return null
    }
  }

  /**
   * Checks if a compose hash is registered and allowed in the app/policy registry.
   */
  async isComposeHashRegistered(composeHashValue: string): Promise<boolean> {
    const target = this.policyContract ?? this
    const normalizedHash = (
      composeHashValue.startsWith('0x')
        ? composeHashValue
        : `0x${composeHashValue}`
    ) as `0x${string}`

    // Try DstackApp 0.6.4+ epoch-based check first
    const epoch = await target.getCurrentAppEpoch()
    if (epoch !== null) {
      try {
        return (await target.client.readContract({
          address: target.address,
          abi: EPOCH_APP_ABI,
          functionName: 'allowedComposeHashesAtEpoch',
          args: [epoch, normalizedHash],
        })) as boolean
      } catch {
        // Fall through to legacy allowedComposeHashes
      }
    }

    return (await target.client.readContract({
      address: target.address,
      abi: appAbi,
      functionName: 'allowedComposeHashes',
      args: [normalizedHash],
    })) as boolean
  }
}

export interface KmsInfo {
  k256Pubkey: `0x${string}`
  caPubkey: `0x${string}`
  quote: `0x${string}`
  eventlog: `0x${string}`
}

export class DstackKms extends DstackContract {
  async gatewayAppId(): Promise<string> {
    return (await this.client.readContract({
      address: this.address,
      abi: kmsAbi,
      functionName: 'gatewayAppId',
    })) as string
  }

  async kmsInfo(): Promise<KmsInfo> {
    const contractKmsInfo = (await this.client.readContract({
      address: this.address,
      abi: kmsAbi,
      functionName: 'kmsInfo',
    })) as [string, string, string, string]

    return {
      k256Pubkey: contractKmsInfo[0] as `0x${string}`,
      caPubkey: contractKmsInfo[1] as `0x${string}`,
      quote: contractKmsInfo[2] as `0x${string}`,
      eventlog: contractKmsInfo[3] as `0x${string}`,
    }
  }
}

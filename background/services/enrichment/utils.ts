import { formatUnits } from "quais"
import { EIP2612SignTypedDataAnnotation } from "./types"
import { EIP712TypedData, HexString } from "../../types"
import { EIP2612TypedData } from "../../utils/signing"
import { ERC20TransferLog } from "../../lib/erc20"
import {
  isMaxUint256,
  isProbablyEVMAddress,
  sameQuaiAddress,
} from "../../lib/utils"
import { AddressOnNetwork } from "../../accounts"
import { SmartContractFungibleAsset } from "../../assets"
import {
  EnrichedQuaiTransaction,
  QuaiTransactionDB,
} from "../transactions/types"

// A permit summary must account for every field in the signed struct, in order.
const permitFields = [
  ["owner", "address"],
  ["spender", "address"],
  ["value", "uint256"],
  ["nonce", "uint256"],
  ["deadline", "uint256"],
]

export function isEIP2612TypedData(
  typedData: EIP712TypedData
): typedData is EIP2612TypedData {
  const { primaryType, types, message } = typedData
  return (
    primaryType === "Permit" &&
    types.Permit?.length === permitFields.length &&
    permitFields.every(([name, type], index) => {
      const field = types.Permit[index]
      const value = message[name]
      return (
        field.name === name &&
        field.type === type &&
        typeof value === "string" &&
        (type === "address" ? isProbablyEVMAddress(value) : /^\d+$/.test(value))
      )
    })
  )
}

export function enrichEIP2612SignTypedDataRequest(
  { message }: EIP2612TypedData,
  asset: SmartContractFungibleAsset | undefined
): EIP2612SignTypedDataAnnotation {
  const { value, deadline } = message
  // quais.formatUnits supports at most 80 decimals. Keep the raw value visible
  // even when cached token metadata is missing or unusable.
  const token =
    asset &&
    Number.isInteger(asset.decimals) &&
    asset.decimals >= 0 &&
    asset.decimals <= 80
      ? { amount: formatUnits(value, asset.decimals), symbol: asset.symbol }
      : undefined

  // Permit deadlines are uint256 seconds and may exceed the JS Date range.
  const expiry =
    BigInt(deadline) <= 8640000000000n
      ? new Date(Number(deadline) * 1000).toISOString()
      : undefined

  return {
    type: "EIP-2612",
    token,
    unlimited: isMaxUint256(value),
    expiry,
  }
}

export function getDistinctRecipentAddressesFromERC20Logs(
  logs: ERC20TransferLog[]
): string[] {
  return [...new Set([...logs.map(({ recipientAddress }) => recipientAddress)])]
}

export const getERC20LogsForAddresses = (
  logs: ERC20TransferLog[],
  addresses: string[]
): ERC20TransferLog[] => {
  const relevantAddresses = new Set(addresses)

  return logs.filter(
    (log) =>
      relevantAddresses.has(log.recipientAddress) ||
      relevantAddresses.has(log.senderAddress)
  )
}

export function getRecipient(
  transaction: EnrichedQuaiTransaction | QuaiTransactionDB
): {
  address?: HexString
  name?: string
} {
  if (!("annotation" in transaction)) {
    // @ts-ignore we always have a to field in the tx object, at least here
    return { address: transaction.to }
  }

  const { annotation } = transaction

  switch (annotation?.type) {
    case "asset-transfer":
      return {
        address: annotation.recipient?.address,
        name: annotation.recipient?.annotation.nameRecord?.resolved
          .nameOnNetwork.name,
      }
    case "contract-interaction":
      return {
        address: transaction.to ?? "",
        name: annotation.contractInfo?.annotation.nameRecord?.resolved
          .nameOnNetwork.name,
      }
    case "asset-approval":
      return {
        address: annotation.spender.address,
        name: annotation.spender.annotation?.nameRecord?.resolved.nameOnNetwork
          .name,
      }
    default:
      return { address: transaction.to ?? "" }
  }
}

export function getSender(
  transaction: EnrichedQuaiTransaction | QuaiTransactionDB
): {
  address?: HexString
  name?: string
} {
  if (!("annotation" in transaction)) {
    return { address: transaction.from }
  }

  const { annotation } = transaction

  switch (annotation?.type) {
    case "asset-transfer":
      return {
        address: annotation.sender.address,
        name: annotation.sender?.annotation.nameRecord?.resolved.nameOnNetwork
          .name,
      }
    default:
      return { address: transaction.from }
  }
}

export function getRelevantTransactionAddresses(
  transaction: EnrichedQuaiTransaction | QuaiTransactionDB,
  trackedAccounts: AddressOnNetwork[]
): string[] {
  const { address: recipientAddress } = getRecipient(transaction)
  const { address: senderAddress } = getSender(transaction)

  if (!senderAddress) return []

  const addressSet = new Set<string>()

  // This is the ETX landing transaction, so return the recipient account
  if (senderAddress === "0x0000000000000000000000000000000000000000") {
    trackedAccounts.forEach(({ address }) => {
      if (sameQuaiAddress(recipientAddress, address)) {
        addressSet.add(address)
      }
    })
  } else if (recipientAddress === "") {
    trackedAccounts.forEach(({ address }) => {
      if (sameQuaiAddress(senderAddress, address)) {
        addressSet.add(address)
      }
    })
  } else {
    trackedAccounts.forEach(({ address }) => {
      if (
        sameQuaiAddress(senderAddress, address) ||
        sameQuaiAddress(recipientAddress, address)
      ) {
        addressSet.add(address)
      }
    })
  }

  return Array.from(addressSet)

  // TODO temp fix
  // if (
  //   recipientAddress &&
  //   getExtendedZoneForAddress(senderAddress, false) ===
  //     getExtendedZoneForAddress(recipientAddress, false)
  // ) {
  //   // If sender and recipient are on the same shard, return both accounts
  //   const result = trackedAccounts
  //     .filter(({ address }) => {
  //       return (
  //         sameQuaiAddress(senderAddress, address) ||
  //         sameQuaiAddress(recipientAddress, address)
  //       )
  //     })
  //     .map(({ address }) => address)
  //   return result
  // }
  // if (senderAddress === "0x0000000000000000000000000000000000000000") {
  //   // This is the ETX landing transaction, so return the recipient account
  //   const result = trackedAccounts
  //     .filter(({ address }) => sameQuaiAddress(recipientAddress, address))
  //     .map(({ address }) => address)
  //   return result
  // }
  // // If they are not on the same shard, only return the sender account
  // const result = trackedAccounts
  //   .filter(({ address }) => sameQuaiAddress(senderAddress, address))
  //   .map(({ address }) => address)
  // return result
}

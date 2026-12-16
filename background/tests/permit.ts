import { QuaiMainnet } from "../constants/networks/networks"
import { EIP2612TypedData } from "../utils/signing"

const contract = "0x0010000000000000000000000000000000000000"
export const permit: EIP2612TypedData = {
  domain: { verifyingContract: contract, chainId: 9 },
  primaryType: "Permit",
  types: {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  },
  message: {
    owner: "0x0020000000000000000000000000000000000000",
    spender: "0x0030000000000000000000000000000000000000",
    value: "123456789012345678901234567890123456789012",
    nonce: "12345678901234567890",
    deadline: "1893456000",
  },
}

export const asset = {
  contractAddress: contract,
  homeNetwork: QuaiMainnet,
  name: "Example",
  symbol: "TOK",
  decimals: 6,
}

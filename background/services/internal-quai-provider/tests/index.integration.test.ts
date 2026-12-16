import sinon from "sinon"
import InternalQuaiProviderService from ".."
import * as featureFlags from "../../../features"
import {
  createChainService,
  createInternalQuaiProviderService,
} from "../../../tests/factories"
import { validateAddEthereumChainParameter } from "../../provider-bridge/utils"
import { SignTypedDataRequest } from "../../../utils/signing"
import { EIP712TypedData } from "../../../types"
import { QuaiMainnet } from "../../../constants/networks/networks"
import { NetworkInterface } from "../../../constants/networks/networkTypes"

const TEST_ADDRESS = "0x208e94d5661a73360d9387d3ca169e5c130090cd"

describe("Internal Quai Provider Service", () => {
  const sandbox = sinon.createSandbox()
  let IQPService: InternalQuaiProviderService

  beforeEach(async () => {
    sandbox.restore()
    IQPService = await createInternalQuaiProviderService()
    await IQPService.startService()
  })

  afterEach(async () => {
    await IQPService.stopService()
  })

  it("should correctly persist chains sent in via wallet_addEthereumChain", async () => {
    const chainService = createChainService()

    jest.spyOn(featureFlags, "isEnabled").mockImplementation(() => true)

    IQPService = await createInternalQuaiProviderService({ chainService })
    const startedChainService = await chainService
    await startedChainService.startService()
    await IQPService.startService()
    const method = "wallet_addEthereumChain"
    const origin = "https://chainlist.org"

    const EIP3085Params = [
      validateAddEthereumChainParameter({
        chainId: "0xfa",
        chainName: "Fantom Opera",
        nativeCurrency: { name: "Fantom", symbol: "FTM", decimals: 18 },
        rpcUrls: [
          "https://fantom-mainnet.gateway.pokt.network/v1/lb/62759259ea1b320039c9e7ac",
          "https://rpc.ftm.tools",
          "https://rpc.ankr.com/fantom",
          "https://rpc.fantom.network",
        ],
        blockExplorerUrls: ["https://ftmscan.com"],
      }),
      "0xd8da6bf26964af9d7eed9e03e53415d37aa96045",
    ]

    await IQPService.routeSafeRPCRequest(method, EIP3085Params, origin)

    expect(
      startedChainService.supportedNetworks.find(
        (network: NetworkInterface) => network.baseAsset.name === "Fantom Opera"
      )
    ).toBeTruthy()
  })

  it.each(
    ["eth", "quai"].flatMap((prefix) =>
      ["", "_v1", "_v3", "_v4"].map(
        (suffix) => `${prefix}_signTypedData${suffix}`
      )
    )
  )(
    "%s carries the requesting origin and only the fields to be signed",
    async (method) => {
      const origin = "https://app.test"

      const types = {
        EIP712Domain: [
          { name: "name", type: "string" },
          { name: "version", type: "string" },
          { name: "chainId", type: "uint256" },
          { name: "verifyingContract", type: "address" },
        ],
        Request: [{ name: "text", type: "string" }],
      }

      const primaryType = "Request"

      const domain = {
        name: "EIP-712 Test",
        version: "1",
        chainId: "9",
        verifyingContract: "0x0010000000000000000000000000000000000000",
      }

      const EIP712Object: EIP712TypedData = {
        types,
        domain,
        primaryType,
        message: {
          "": "This should be removed",
          "text ": "This should be removed",
          " text": "This should be removed",
          text: "This is correct",
        },
      }

      const EIP712ObjectFiltered: SignTypedDataRequest = {
        origin,
        account: {
          address: TEST_ADDRESS,
          network: QuaiMainnet,
        },
        typedData: {
          types: { Request: types.Request },
          domain: { ...domain, chainId: "0x9" },
          primaryType,
          message: { text: "This is correct" },
        },
      }

      const EIP712Params = [TEST_ADDRESS, JSON.stringify(EIP712Object)]

      jest.spyOn(IQPService.emitter, "emit")

      IQPService.emitter.on("signTypedDataRequest", ({ resolver }) => {
        resolver("") // We have to manually resolve promise here
      })

      await IQPService.routeSafeRPCRequest(method, EIP712Params, origin)

      expect(IQPService.emitter.emit).toHaveBeenCalledWith(
        "signTypedDataRequest",
        expect.objectContaining({
          payload: EIP712ObjectFiltered,
        })
      )
    }
  )
})

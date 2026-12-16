import { MaxUint256, TypedDataEncoder } from "quais"
import { isProbablyEVMAddress } from "../../../lib/utils"
import { asset, permit } from "../../../tests/permit"
import EnrichmentService from ".."
import { enrichEIP2612SignTypedDataRequest, isEIP2612TypedData } from "../utils"

const contract = asset.contractAddress

describe("permit display", () => {
  it("requires a hex prefix and exactly 20 bytes for address formatting", () => {
    expect(isProbablyEVMAddress(contract)).toBe(true)
    expect(isProbablyEVMAddress(permit.message.value)).toBe(false)
    expect(isProbablyEVMAddress(`0x${"g".repeat(40)}`)).toBe(false)
    expect(isProbablyEVMAddress(contract.slice(0, -1))).toBe(false)
    expect(isProbablyEVMAddress(`${contract}0`)).toBe(false)
  })

  it("recognizes the encoder's canonical permit and preserves its integers", () => {
    const data = TypedDataEncoder.getPayload(
      permit.domain,
      permit.types,
      permit.message
    )
    expect(isEIP2612TypedData(data)).toBe(true)
    const annotation = enrichEIP2612SignTypedDataRequest(data, asset)
    expect(annotation.token).toEqual({
      amount: "123456789012345678901234567890123456.789012",
      symbol: "TOK",
    })
    expect(annotation.unlimited).toBe(false)
    expect(annotation.expiry).toBe("2030-01-01T00:00:00.000Z")
    expect(data.message).toEqual(permit.message)
  })

  it("keeps nonstandard permit schemas in the generic typed-data view", () => {
    const fields = permit.types.Permit
    const variants = [
      fields.slice(1),
      [...fields, { name: "extra", type: "string" }],
      fields.map((field) =>
        field.name === "value" ? { ...field, type: "string" } : field
      ),
      [...fields].reverse(),
    ]
    variants.forEach((schema) => {
      expect(isEIP2612TypedData({ ...permit, types: { Permit: schema } })).toBe(
        false
      )
    })
  })

  it("uses the wallet cache only for the signed chain and contract", async () => {
    const getKnownSmartContractAsset = jest.fn().mockReturnValue(asset)
    const service = {
      indexingService: { getKnownSmartContractAsset },
      emitter: { emit: jest.fn() },
    } as unknown as EnrichmentService
    const request = {
      origin: "https://app.example",
      account: { address: permit.message.owner, network: asset.homeNetwork },
      typedData: permit,
    }
    const enrich =
      EnrichmentService.prototype.enrichSignTypedDataRequest.bind(service)
    const result = await enrich(request)
    expect(getKnownSmartContractAsset).toHaveBeenCalledWith(
      asset.homeNetwork,
      contract
    )
    expect(result.annotation?.token?.symbol).toBe(asset.symbol)
    expect(result.typedData).toBe(permit)
    expect(result.origin).toBe(request.origin)

    const otherChain = await enrich({
      ...request,
      typedData: { ...permit, domain: { ...permit.domain, chainId: 15000 } },
    })
    expect(otherChain.annotation?.token).toBeUndefined()
    expect(getKnownSmartContractAsset).toHaveBeenCalledTimes(1)
  })

  it("does not assume token decimals when metadata is missing or unusable", () => {
    const tokens = [undefined, { ...asset, decimals: 255 }]
    tokens.forEach((token) => {
      expect(
        enrichEIP2612SignTypedDataRequest(permit, token).token
      ).toBeUndefined()
    })
    expect(
      enrichEIP2612SignTypedDataRequest(permit, { ...asset, decimals: 0 }).token
        ?.amount
    ).toBe(permit.message.value)
  })

  it("marks the maximum uint256 allowance and preserves out-of-range deadlines", () => {
    const max = MaxUint256.toString()
    const message = { ...permit.message, value: max, deadline: max }
    const annotation = enrichEIP2612SignTypedDataRequest(
      { ...permit, message },
      undefined
    )
    expect(annotation.unlimited).toBe(true)
    expect(annotation.expiry).toBeUndefined()
    expect(message.deadline).toBe(max)
  })
})

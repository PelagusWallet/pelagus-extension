import React from "react"
import { Provider } from "react-redux"
import { createStore } from "redux"
import { render, screen } from "@testing-library/react"
import { MaxUint256 } from "quais"
import { asset, permit } from "@pelagus/pelagus-background/tests/permit"
import { QuaiMainnet } from "@pelagus/pelagus-background/constants/networks/networks"
import { EnrichedSignTypedDataRequest } from "@pelagus/pelagus-background/services/enrichment"
import { enrichEIP2612SignTypedDataRequest } from "@pelagus/pelagus-background/services/enrichment/utils"
import TypedDataSignatureDetails from "./TypedDataSignatureDetails"

const origin = "https://app.example"
const account = { address: permit.message.owner, network: QuaiMainnet }

function renderRequest(request: EnrichedSignTypedDataRequest) {
  return render(
    <Provider store={createStore(() => ({}))}>
      <TypedDataSignatureDetails typedDataRequest={request} />
    </Provider>
  )
}

describe("typed-data approval", () => {
  it("shows the complete permit and distinguishes the site from the domain name", () => {
    const typedData = {
      ...permit,
      domain: { ...permit.domain, name: "Example token" },
    }
    const annotation = enrichEIP2612SignTypedDataRequest(typedData, undefined)
    renderRequest({ account, origin, typedData, annotation })

    expect(screen.getByRole("heading")).toHaveTextContent(
      "Approve token spending"
    )
    expect(screen.getByText("Requesting site").nextSibling).toHaveTextContent(
      origin
    )
    expect(
      screen.getByText("Domain name in signed data").nextSibling
    ).toHaveTextContent("Example token")
    expect(screen.getByText(permit.message.value)).toBeVisible()
    expect(
      screen.getByText(permit.message.value).closest("button, a, .ellipsis")
    ).toBeNull()
    expect(screen.getByText(/Token decimals unavailable/)).toBeVisible()
    expect(screen.getByText(permit.message.nonce)).toBeVisible()
    expect(screen.getByText("2030-01-01 00:00:00 UTC")).toBeVisible()
    expect(screen.getByText("Quai Network (9)")).toBeVisible()
    const addresses = [
      permit.message.spender,
      permit.message.owner,
      asset.contractAddress,
    ]
    addresses.forEach((address) => {
      expect(screen.getByText(address)).toBeVisible()
    })
    expect(screen.getAllByRole("link")).toHaveLength(3)
    expect(screen.getAllByRole("link")[0]).toHaveAttribute(
      "href",
      `https://quaiscan.io/address/${permit.message.spender}`
    )
  })

  it("shows exact token and base units together", () => {
    const annotation = enrichEIP2612SignTypedDataRequest(permit, asset)
    renderRequest({ account, origin, typedData: permit, annotation })
    expect(screen.getByText("Maximum allowance").nextSibling).toHaveTextContent(
      "123456789012345678901234567890123456.789012 TOK"
    )
    expect(screen.getByText(permit.message.value)).toBeVisible()
  })

  it("shows unlimited approval and the full numeric limit and deadline", () => {
    const max = MaxUint256.toString()
    const typedData = {
      ...permit,
      message: { ...permit.message, value: max, deadline: max },
    }
    const annotation = enrichEIP2612SignTypedDataRequest(typedData, undefined)
    renderRequest({ account, origin, typedData, annotation })
    expect(screen.getByText("Unlimited spending")).toBeVisible()
    expect(screen.getByText(max)).toBeVisible()
    expect(screen.getByText(`Unix timestamp ${max}`)).toBeVisible()
  })

  it("only offers address actions for declared addresses in nested arrays", () => {
    const { owner, spender, value } = permit.message
    const typedData = {
      primaryType: "Order",
      domain: {},
      types: {
        Order: [{ name: "items", type: "Item[]" }],
        Item: [
          { name: "recipient", type: "address" },
          { name: "reference", type: "string" },
          { name: "amount", type: "uint256" },
          { name: "ids", type: "bytes20[]" },
        ],
      },
      message: {
        items: [
          {
            recipient: owner,
            reference: spender,
            amount: value,
            ids: [asset.contractAddress],
          },
        ],
      },
    }
    renderRequest({ account, origin, typedData })
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      `https://quaiscan.io/address/${owner}`
    )
    expect(screen.getByRole("button")).toHaveTextContent(owner)
    const plainValues = [spender, value, asset.contractAddress]
    plainValues.forEach((text) => {
      expect(screen.getByText(text)).toBeVisible()
      expect(screen.getByText(text).closest("button, a, .ellipsis")).toBeNull()
    })
  })
})

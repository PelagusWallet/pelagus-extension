import { selectTypedData } from "@pelagus/pelagus-background/redux-slices/signing"
import React, { ReactElement } from "react"
import TypedDataSignatureDetails from "../components/Signing/SignatureDetails/DataSignatureDetails/TypedDataSignatureDetails"
import SharedSkeletonLoader from "../components/Shared/SharedSkeletonLoader"
import { useBackgroundSelector } from "../hooks"

export default function SignDataDetailPanel(): ReactElement {
  const request = useBackgroundSelector(selectTypedData)

  return (
    <SharedSkeletonLoader isLoaded={!!request} height={355} width={280}>
      {request && <TypedDataSignatureDetails typedDataRequest={request} />}
    </SharedSkeletonLoader>
  )
}

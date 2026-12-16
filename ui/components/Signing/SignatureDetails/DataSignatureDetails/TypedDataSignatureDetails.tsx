import { isProbablyEVMAddress } from "@pelagus/pelagus-background/lib/utils"
import { EnrichedSignTypedDataRequest } from "@pelagus/pelagus-background/services/enrichment"
import { EIP712TypedData } from "@pelagus/pelagus-background/types"
import React, { ReactElement, ReactNode } from "react"
import { useTranslation } from "react-i18next"
import SharedAddress from "../../../Shared/SharedAddress"
import SharedIcon from "../../../Shared/SharedIcon"

function Detail({
  label,
  children,
}: {
  label: string
  children: ReactNode
}): ReactElement {
  return (
    <div className="field">
      <dt>{label}</dt>
      <dd>{children}</dd>
      <style jsx>{`
        .field {
          margin-top: 12px;
        }
        dt {
          font-size: 14px;
          line-height: 20px;
          opacity: 0.8;
        }
        dd {
          margin: 2px 0 0;
          white-space: pre-wrap;
          unicode-bidi: isolate;
          user-select: text;
        }
      `}</style>
    </div>
  )
}

type ValueProps = {
  type: string
  value: unknown
  types: EIP712TypedData["types"]
  explorer?: string
}

function TypedDataFieldValue({
  type,
  value,
  types,
  explorer,
}: ValueProps): ReactElement {
  const { t } = useTranslation()

  if (
    type === "address" &&
    typeof value === "string" &&
    isProbablyEVMAddress(value)
  ) {
    return (
      <div className="address">
        <SharedAddress address={value} showFullAddress />
        {explorer?.startsWith("https://") && (
          <a
            href={`${explorer}/address/${value}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("viewAddressOnBlockExplorer", {
              blockExplorer: new URL(explorer).hostname,
            })}
          >
            <SharedIcon
              icon="new_tab@2x.png"
              width={16}
              color="var(--primary-text)"
            />
          </a>
        )}
        <style jsx>{`
          .address {
            display: flex;
            align-items: center;
            gap: 8px;
          }
          a {
            padding: 4px;
          }
        `}</style>
      </div>
    )
  }

  if (Array.isArray(value)) {
    const itemType = type.replace(/\[\d*\]$/, "")
    return value.length ? (
      <ol>
        {value.map((item, index) => (
          // The signed array is immutable and its order is significant.
          // eslint-disable-next-line react/no-array-index-key
          <li key={index}>
            <TypedDataFieldValue
              type={itemType}
              value={item}
              types={types}
              explorer={explorer}
            />
          </li>
        ))}
        <style jsx>{`
          ol {
            margin: 0;
            padding-left: 24px;
          }
          li {
            display: list-item;
            list-style: decimal;
            margin-top: 4px;
          }
        `}</style>
      </ol>
    ) : (
      <>[]</>
    )
  }

  if (
    value !== null &&
    typeof value === "object" &&
    Array.isArray(types[type])
  ) {
    return (
      <dl>
        {types[type].map((field) => (
          <Detail label={`${field.name} (${field.type})`} key={field.name}>
            <TypedDataFieldValue
              type={field.type}
              value={(value as Record<string, unknown>)[field.name]}
              types={types}
              explorer={explorer}
            />
          </Detail>
        ))}
        <style jsx>{`
          dl {
            margin: 0;
          }
        `}</style>
      </dl>
    )
  }

  return (
    <>{typeof value === "object" ? JSON.stringify(value) : String(value)}</>
  )
}

export type TypedDataSignatureDetailsProps = {
  typedDataRequest: EnrichedSignTypedDataRequest
}

export default function TypedDataSignatureDetails({
  typedDataRequest,
}: TypedDataSignatureDetailsProps): ReactElement {
  const { t } = useTranslation("translation", { keyPrefix: "signing" })
  const { account, origin, annotation, typedData } = typedDataRequest
  const { domain, types, primaryType, message } = typedData
  const { network } = account
  const permit = annotation?.type === "EIP-2612" ? annotation : undefined
  const address = (value: unknown) => (
    <TypedDataFieldValue
      type="address"
      value={value}
      types={types}
      explorer={network.blockExplorerURL}
    />
  )

  return (
    <article>
      <h1>{permit ? t("permit.title") : t("signatureRequired")}</h1>
      <dl>
        <Detail label={t("requestingSite")}>{origin || t("unknown")}</Detail>
        {permit && (
          <>
            <Detail label={t("permit.limit")}>
              {permit.unlimited && (
                <strong className="warning">
                  {t("permit.unlimited")}
                  {permit.token && (
                    <>
                      {" "}
                      (<bdi>{permit.token.symbol}</bdi>)
                    </>
                  )}
                </strong>
              )}
              {!permit.unlimited && permit.token && (
                <strong>
                  {permit.token.amount} <bdi>{permit.token.symbol}</bdi>
                </strong>
              )}
              {!permit.unlimited && !permit.token && (
                <span className="unknown">{t("permit.unknownDecimals")}</span>
              )}
              <span className="amount">{String(message.value)}</span>{" "}
              {t("permit.baseUnits")}
            </Detail>
            <Detail label={t("permit.spender")}>
              {address(message.spender)}
            </Detail>
          </>
        )}
        <Detail
          label={permit ? t("permit.tokenContract") : t("verifyingContract")}
        >
          {domain.verifyingContract
            ? address(domain.verifyingContract)
            : t("unknown")}
        </Detail>
        <Detail label={t("network")}>
          {network.baseAsset.name} ({network.chainID})
        </Detail>
        {permit ? (
          <>
            <Detail label={t("permit.deadline")}>
              {permit.expiry && (
                <time dateTime={permit.expiry}>
                  {permit.expiry.replace("T", " ").replace(".000Z", " UTC")}
                </time>
              )}
              {t("permit.timestamp", { seconds: String(message.deadline) })}
            </Detail>
            <Detail label={t("permit.owner")}>{address(message.owner)}</Detail>
            <Detail label={t("EIP4361.nonce")}>{String(message.nonce)}</Detail>
          </>
        ) : (
          <>
            <Detail label={t("type")}>{primaryType}</Detail>
            <Detail label={t("message")}>
              <TypedDataFieldValue
                type={primaryType}
                value={message}
                types={types}
                explorer={network.blockExplorerURL}
              />
            </Detail>
          </>
        )}
        <Detail label={t("signedChain")}>
          {domain.chainId == null
            ? t("unknown")
            : BigInt(domain.chainId).toString()}
        </Detail>
        {domain.name != null && (
          <Detail label={t("domainName")}>{domain.name}</Detail>
        )}
        {domain.version != null && (
          <Detail label={t("EIP4361.version")}>{domain.version}</Detail>
        )}
        {domain.salt != null && (
          <Detail label={t("salt")}>{String(domain.salt)}</Detail>
        )}
      </dl>
      <style jsx>{`
        article {
          width: min(352px, calc(100vw - 24px));
          box-sizing: border-box;
          border-radius: 16px;
          background-color: var(--primary-bg);
          padding: 18px 20px;
          margin-bottom: 16px;
          line-height: 22px;
          overflow-wrap: anywhere;
          font-variant-numeric: tabular-nums;
        }
        h1 {
          margin: 0;
          font-size: 20px;
          line-height: 26px;
          font-weight: 600;
        }
        dl {
          margin: 0;
        }
        strong,
        .unknown,
        time {
          display: block;
        }
        strong {
          font-size: 18px;
          margin-bottom: 4px;
        }
        .warning {
          color: var(--error-color);
        }
        .unknown {
          font-size: 14px;
          margin-bottom: 4px;
        }
        .amount {
          font-weight: 500;
        }
      `}</style>
    </article>
  )
}

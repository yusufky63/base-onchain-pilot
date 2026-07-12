import { Activity, CheckCircle2, ExternalLink, Radio } from "lucide-react";

import { BASE_EXPLORER_URL } from "@/lib/b20/constants";
import type {
  ProtocolStatus,
  TransactionReceiptSummary,
} from "@/lib/b20/types";
import { formatDateTime, shortenAddress } from "@/lib/utils";

export function ActivityRail({
  protocolStatus,
  receipts,
}: {
  protocolStatus: ProtocolStatus | null;
  receipts: TransactionReceiptSummary[];
}) {
  return (
    <aside aria-label="Protocol activity" className="activity-rail">
      <section className="rail-section protocol-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Protocol</p>
            <h2>Base Mainnet</h2>
          </div>
          <Radio className="live-radio" size={17} />
        </div>
        <div className="protocol-row">
          <span>Asset variant</span>
          <strong className={protocolStatus?.asset ? "status-live" : "status-wait"}>
            {protocolStatus ? (protocolStatus.asset ? "Active" : "Inactive") : "Checking"}
          </strong>
        </div>
        <div className="protocol-row">
          <span>Stablecoin variant</span>
          <strong
            className={protocolStatus?.stablecoin ? "status-live" : "status-wait"}
          >
            {protocolStatus
              ? protocolStatus.stablecoin
                ? "Active"
                : "Inactive"
              : "Checking"}
          </strong>
        </div>
        <div className="protocol-row mono-row">
          <span>Observed block</span>
          <strong>
            {protocolStatus
              ? `#${protocolStatus.blockNumber.toLocaleString("en-US")}`
              : "--"}
          </strong>
        </div>
      </section>

      <section className="rail-section receipt-section">
        <div className="section-heading compact-heading">
          <div>
            <p className="eyebrow">Receipts</p>
            <h2>Recent operations</h2>
          </div>
          <Activity size={17} />
        </div>

        <div className="receipt-list">
          {receipts.length ? (
            receipts.slice(0, 8).map((receipt) => (
              <article className="receipt-item" key={receipt.id}>
                <span className="receipt-status">
                  <CheckCircle2 size={15} />
                </span>
                <div className="receipt-copy">
                  <strong>{receipt.title}</strong>
                  <span>{receipt.description}</span>
                  <time>{formatDateTime(receipt.createdAt)}</time>
                </div>
                {receipt.hash ? (
                  <a
                    aria-label={`Open ${shortenAddress(receipt.hash)} on BaseScan`}
                    href={`${BASE_EXPLORER_URL}/tx/${receipt.hash}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <ExternalLink size={14} />
                  </a>
                ) : null}
              </article>
            ))
          ) : (
            <div className="rail-empty">
              <Activity size={20} />
              <span>No operations recorded</span>
            </div>
          )}
        </div>
      </section>
    </aside>
  );
}

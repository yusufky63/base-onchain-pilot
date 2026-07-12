import { Activity, ExternalLink, FileClock } from "lucide-react";

import { BASE_EXPLORER_URL } from "@/lib/b20/constants";
import type { TransactionReceiptSummary } from "@/lib/b20/types";
import { formatDateTime, shortenAddress } from "@/lib/utils";

export function ActivityPage({ receipts }: { receipts: TransactionReceiptSummary[] }) {
  return (
    <section className="canvas-section activity-page">
      <header className="section-heading page-heading">
        <div>
          <p className="eyebrow">Audit trail</p>
          <h1>Operation receipts</h1>
          <p className="section-description">Confirmed local workspace history</p>
        </div>
        <FileClock size={22} />
      </header>

      <div className="activity-table">
        <div className="activity-table-head">
          <span>Operation</span><span>Asset</span><span>Status</span><span>Time</span><span />
        </div>
        {receipts.length ? receipts.map((receipt) => (
          <div className="activity-table-row" key={receipt.id}>
            <div><span className="activity-icon"><Activity size={15} /></span><span><strong>{receipt.title}</strong><small>{receipt.type}</small></span></div>
            <code>{receipt.tokenAddress ? shortenAddress(receipt.tokenAddress, 5) : "Workspace"}</code>
            <span className="confirmed-label">Confirmed</span>
            <time>{formatDateTime(receipt.createdAt)}</time>
            {receipt.hash ? <a aria-label="Open transaction on BaseScan" href={`${BASE_EXPLORER_URL}/tx/${receipt.hash}`} rel="noreferrer" target="_blank"><ExternalLink size={15} /></a> : <span />}
          </div>
        )) : (
          <div className="activity-page-empty"><FileClock size={24} /><strong>No receipts yet</strong><span>Confirmed operations will appear here.</span></div>
        )}
      </div>
    </section>
  );
}


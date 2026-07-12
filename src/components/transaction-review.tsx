"use client";

import { AlertTriangle, CheckCircle2, LoaderCircle, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

export type ReviewRow = {
  label: string;
  value: string;
  mono?: boolean;
};

type TransactionReviewProps = {
  open: boolean;
  title: string;
  description: string;
  rows: ReviewRow[];
  l2FeeEth?: string | null;
  l1FeeEth?: string | null;
  risk?: "low" | "medium" | "high";
  state: "ready" | "executing" | "success" | "error";
  error?: string | null;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
};

export function TransactionReview({
  open,
  title,
  description,
  rows,
  l2FeeEth,
  l1FeeEth,
  risk = "low",
  state,
  error,
  confirmLabel,
  onConfirm,
  onClose,
}: TransactionReviewProps) {
  return (
    <Modal
      description={description}
      onClose={state === "executing" ? () => undefined : onClose}
      open={open}
      title={title}
    >
      <div className="review-state-row">
        <span className={`risk-indicator risk-${risk}`}>
          {risk === "high" ? <AlertTriangle size={16} /> : <ShieldCheck size={16} />}
          {risk === "low" ? "Low risk" : risk === "medium" ? "Review" : "High impact"}
        </span>
        <span className="network-lock">Base Mainnet | 8453</span>
      </div>

      <dl className="review-table">
        {rows.map((row) => (
          <div className="review-row" key={row.label}>
            <dt>{row.label}</dt>
            <dd className={row.mono ? "mono-value" : undefined}>{row.value}</dd>
          </div>
        ))}
        <div className="review-row">
          <dt>Estimated L2 fee</dt>
          <dd>{l2FeeEth ? `${l2FeeEth} ETH` : "Calculated by wallet"}</dd>
        </div>
        <div className="review-row subtle-row">
          <dt>L1 security fee</dt>
          <dd>{l1FeeEth ? `${l1FeeEth} ETH upper bound` : "Added by wallet"}</dd>
        </div>
      </dl>

      {state === "success" ? (
        <div className="review-success">
          <CheckCircle2 size={19} />
          <span>Transaction confirmed on Base.</span>
        </div>
      ) : null}
      {state === "error" && error ? (
        <p className="inline-error review-error">{error}</p>
      ) : null}

      <footer className="modal-actions">
        <Button
          disabled={state === "executing"}
          onClick={onClose}
          variant="secondary"
        >
          {state === "success" ? "Close" : "Cancel"}
        </Button>
        {state !== "success" ? (
          <Button disabled={state === "executing"} onClick={onConfirm}>
            {state === "executing" ? (
              <>
                <LoaderCircle className="spin" size={17} />
                Waiting for wallet
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        ) : null}
      </footer>
    </Modal>
  );
}

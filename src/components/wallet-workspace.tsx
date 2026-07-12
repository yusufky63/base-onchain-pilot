"use client";

import { Coins, WalletCards } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import type { Address } from "viem";

import { MyTokensPage } from "@/components/my-tokens-page";
import { WalletCenter } from "@/components/wallet-center";
import type {
  B20Token,
  StoredToken,
  TransactionReceiptSummary,
} from "@/lib/b20/types";

type WalletWorkspaceTab = "assets" | "tokens";

export function WalletWorkspace({
  activeToken,
  onOpenToken,
  onReceipt,
  receipts,
  storedTokens,
}: {
  activeToken: B20Token | null;
  onOpenToken: (address: Address) => void;
  onReceipt: (receipt: TransactionReceiptSummary) => void;
  receipts: TransactionReceiptSummary[];
  storedTokens: StoredToken[];
}) {
  const [tab, setTab] = useState<WalletWorkspaceTab>("assets");

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    let nextTab: WalletWorkspaceTab | null = null;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      nextTab = tab === "assets" ? "tokens" : "assets";
    } else if (event.key === "Home") {
      nextTab = "assets";
    } else if (event.key === "End") {
      nextTab = "tokens";
    }
    if (!nextTab) return;

    event.preventDefault();
    setTab(nextTab);
    document.getElementById(`wallet-${nextTab}-tab`)?.focus();
  };

  return (
    <div className="wallet-hub">
      <div className="wallet-hub-nav">
        <div
          aria-label="Wallet workspace"
          className="wallet-hub-tabs"
          role="tablist"
        >
          <button
            aria-controls="wallet-assets-panel"
            aria-selected={tab === "assets"}
            id="wallet-assets-tab"
            onKeyDown={handleTabKeyDown}
            onClick={() => setTab("assets")}
            role="tab"
            tabIndex={tab === "assets" ? 0 : -1}
            type="button"
          >
            <WalletCards size={16} /> Core assets
          </button>
          <button
            aria-controls="wallet-tokens-panel"
            aria-selected={tab === "tokens"}
            id="wallet-tokens-tab"
            onKeyDown={handleTabKeyDown}
            onClick={() => setTab("tokens")}
            role="tab"
            tabIndex={tab === "tokens" ? 0 : -1}
            type="button"
          >
            <Coins size={16} /> B20 tokens
          </button>
        </div>
      </div>

      {tab === "assets" ? (
        <div
          aria-labelledby="wallet-assets-tab"
          id="wallet-assets-panel"
          role="tabpanel"
        >
          <WalletCenter onReceipt={onReceipt} />
        </div>
      ) : (
        <div
          aria-labelledby="wallet-tokens-tab"
          id="wallet-tokens-panel"
          role="tabpanel"
        >
          <MyTokensPage
            activeToken={activeToken}
            onOpenToken={onOpenToken}
            receipts={receipts}
            storedTokens={storedTokens}
          />
        </div>
      )}
    </div>
  );
}

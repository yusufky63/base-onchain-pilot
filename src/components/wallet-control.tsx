"use client";

import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Check,
  ChevronDown,
  LogOut,
  WalletCards,
} from "lucide-react";

import { useWallet } from "@/components/providers/wallet-provider";
import { Button } from "@/components/ui/button";
import { BASE_CHAIN_ID } from "@/lib/b20/constants";
import { shortenAddress } from "@/lib/utils";

export function WalletControl() {
  const wallet = useWallet();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const address = wallet.status === "connected" ? wallet.address : null;

  return (
    <div className="wallet-control" ref={containerRef}>
      <Button
        aria-expanded={open}
        className="wallet-trigger"
        disabled={
          wallet.status === "restoring" || wallet.status === "connecting"
        }
        onClick={() => setOpen((current) => !current)}
        variant={address ? "secondary" : "primary"}
      >
        <WalletCards size={17} />
        <span className="wallet-trigger-copy">
          <strong>
            {wallet.status === "restoring"
              ? "Restoring wallet"
              : wallet.status === "connecting"
                ? "Connecting"
                : address
                  ? wallet.basename || shortenAddress(address)
                  : "Connect wallet"}
          </strong>
          {address && wallet.basename ? (
            <small>{shortenAddress(address)}</small>
          ) : null}
        </span>
        <ChevronDown size={15} />
      </Button>

      {open ? (
        <div className="wallet-menu">
          {address ? (
            <>
              <div className="wallet-summary">
                <span className="wallet-avatar">
                  {address.slice(2, 4).toUpperCase()}
                </span>
                <div>
                  <strong>{wallet.basename || shortenAddress(address, 6)}</strong>
                  <span>
                    {wallet.basename
                      ? `${shortenAddress(address, 6)} / ${wallet.connectorLabel}`
                      : wallet.connectorLabel}
                  </span>
                </div>
                {wallet.basename ? <BadgeCheck size={17} /> : <Check size={16} />}
              </div>
              {wallet.chainId !== BASE_CHAIN_ID ? (
                <Button
                  className="wallet-menu-button"
                  onClick={wallet.ensureBaseMainnet}
                  variant="danger"
                >
                  Switch to Base Mainnet
                </Button>
              ) : null}
              <Button
                className="wallet-menu-button"
                onClick={wallet.disconnect}
                variant="ghost"
              >
                <LogOut size={16} />
                Disconnect
              </Button>
            </>
          ) : (
            <>
              <p className="wallet-menu-title">Choose connection</p>
              <button
                className="connector-option"
                onClick={() => {
                  setOpen(false);
                  void wallet.connectBaseAccount();
                }}
              >
                <span className="connector-mark connector-mark-base">B</span>
                <span>
                  <strong>Base Account</strong>
                  <small>Passkey and smart wallet</small>
                </span>
                <ChevronDown className="connector-arrow" size={15} />
              </button>
              <button
                className="connector-option"
                onClick={() => {
                  setOpen(false);
                  void wallet.connectBrowserWallet();
                }}
              >
                <span className="connector-mark">
                  <WalletCards size={17} />
                </span>
                <span>
                  <strong>Browser wallet</strong>
                  <small>Injected EIP-1193 wallet</small>
                </span>
                <ChevronDown className="connector-arrow" size={15} />
              </button>
              {wallet.error ? (
                <p className="inline-error wallet-error">{wallet.error}</p>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

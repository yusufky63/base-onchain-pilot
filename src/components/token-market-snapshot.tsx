"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
} from "lucide-react";

import type { B20TokenAnalytics } from "@/lib/b20/analytics";
import type { B20Token } from "@/lib/b20/types";

function formatUsd(value: number | null, compact = false) {
  if (value === null) return "--";
  const absolute = Math.abs(value);
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact
      ? 2
      : absolute >= 1
        ? 4
        : absolute >= 0.01
          ? 6
          : 10,
  }).format(value);
}

function formatPercent(value: number | null) {
  if (value === null) return "--";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function TokenMarketSnapshot({ token }: { token: B20Token }) {
  const [analytics, setAnalytics] = useState<B20TokenAnalytics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const load = async () => {
      try {
        const query = new URLSearchParams({
          address: token.address,
          range: "24h",
        });
        const response = await fetch(`/api/b20/analytics?${query}`, {
          signal: controller.signal,
        });
        const body = (await response.json()) as
          | B20TokenAnalytics
          | { error?: string };
        if (!response.ok) {
          throw new Error(
            "error" in body && body.error
              ? body.error
              : "Market snapshot request failed.",
          );
        }
        if (!active) return;
        setAnalytics(body as B20TokenAnalytics);
        setStatus("ready");
      } catch {
        if (!active || controller.signal.aborted) return;
        setStatus("error");
      }
    };

    void load();
    const interval = window.setInterval(load, 60_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [token.address]);

  const change = analytics?.priceChange24h ?? null;
  const changeDirection =
    change === null ? "neutral" : change >= 0 ? "positive" : "negative";
  return (
    <div
      aria-label="Live token price"
      aria-live="polite"
      className={`token-market-inline ${status}`}
      role="status"
      title={
        status === "error"
          ? "Market data is unavailable"
          : analytics?.primaryPool
            ? `Price from ${analytics.primaryPool.name}`
            : "Reading indexed Base markets"
      }
    >
      <span className="token-market-signal" />
      <span className="token-market-inline-copy">
        <small>Live price</small>
        <strong>{formatUsd(analytics?.priceUsd ?? null)}</strong>
      </span>
      <span className={`token-market-inline-change ${changeDirection}`}>
        {changeDirection === "positive" ? <ArrowUpRight size={13} /> : null}
        {changeDirection === "negative" ? <ArrowDownRight size={13} /> : null}
        {formatPercent(change)}
        <small>24h</small>
      </span>
    </div>
  );
}

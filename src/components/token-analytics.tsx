"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  ExternalLink,
  RefreshCw,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  B20_ANALYTICS_RANGES,
  type B20AnalyticsRange,
  type B20PriceCandle,
  type B20TokenAnalytics,
} from "@/lib/b20/analytics";
import type { B20Token } from "@/lib/b20/types";
import { formatDateTime, shortenAddress } from "@/lib/utils";

const RANGE_LABELS: Record<B20AnalyticsRange, string> = {
  "1h": "1H",
  "24h": "24H",
  "7d": "7D",
  "30d": "30D",
};

function formatUsd(value: number | null, compact = false) {
  if (value === null) return "--";
  if (compact) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(value);
  }

  const absolute = Math.abs(value);
  const maximumFractionDigits =
    absolute >= 1_000 ? 2 : absolute >= 1 ? 4 : absolute >= 0.01 ? 6 : 10;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits,
  }).format(value);
}

function formatCount(value: number | null) {
  return value === null ? "--" : new Intl.NumberFormat("en-US").format(value);
}

function formatPercent(value: number | null) {
  if (value === null) return "--";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}%`;
}

function formatAxisPrice(value: number) {
  if (Math.abs(value) >= 1_000_000) {
    return new Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(value);
  }
  if (Math.abs(value) >= 1_000) {
    return new Intl.NumberFormat("en-US", {
      maximumFractionDigits: 0,
    }).format(value);
  }
  if (Math.abs(value) >= 1) return value.toFixed(2);
  if (Math.abs(value) >= 0.01) return value.toFixed(4);
  return value.toPrecision(3);
}

function formatChartTime(timestamp: number, range: B20AnalyticsRange) {
  return new Intl.DateTimeFormat("en-US", {
    month: range === "7d" || range === "30d" ? "short" : undefined,
    day: range === "7d" || range === "30d" ? "numeric" : undefined,
    hour: range === "1h" || range === "24h" ? "numeric" : undefined,
    minute: range === "1h" ? "2-digit" : undefined,
  }).format(timestamp);
}

function PriceChart({
  candles,
  range,
  symbol,
}: {
  candles: B20PriceCandle[];
  range: B20AnalyticsRange;
  symbol: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const geometry = useMemo(() => {
    const chartWidth = 1_000;
    const chartHeight = 260;
    const low = Math.min(...candles.map((candle) => candle.low));
    const high = Math.max(...candles.map((candle) => candle.high));
    const baseRange = high - low;
    const padding = baseRange > 0 ? baseRange * 0.08 : Math.max(Math.abs(high) * 0.01, 0.000001);
    const minimum = low - padding;
    const maximum = high + padding;
    const valueRange = maximum - minimum;
    const xFor = (index: number) =>
      candles.length === 1
        ? chartWidth / 2
        : (index / (candles.length - 1)) * chartWidth;
    const yFor = (value: number) =>
      ((maximum - value) / valueRange) * chartHeight;
    const points = candles.map((candle, index) => ({
      x: xFor(index),
      y: yFor(candle.close),
    }));
    const linePath =
      points.length > 1
        ? points
            .map(
              (point, index) =>
                `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`,
            )
            .join(" ")
        : "";
    const areaPath = linePath
      ? `${linePath} L ${points.at(-1)?.x ?? chartWidth} ${chartHeight} L ${points[0]?.x ?? 0} ${chartHeight} Z`
      : "";
    const ticks = Array.from({ length: 5 }, (_, index) => {
      const ratio = index / 4;
      return {
        y: ratio * chartHeight,
        value: maximum - ratio * valueRange,
      };
    });
    return { areaPath, chartHeight, chartWidth, linePath, maximum, minimum, points, ticks };
  }, [candles]);

  const selectedIndex =
    activeIndex === null ? null : Math.min(activeIndex, candles.length - 1);
  const activeCandle = selectedIndex === null ? null : candles[selectedIndex];
  const activePoint = selectedIndex === null ? null : geometry.points[selectedIndex];
  const first = candles[0];
  const last = candles.at(-1) ?? first;
  const trend = last.close >= first.close ? "positive" : "negative";
  const midpoint = candles[Math.floor((candles.length - 1) / 2)];

  const selectFromPointer = (clientX: number, element: HTMLDivElement) => {
    const bounds = element.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
    setActiveIndex(Math.round(ratio * (candles.length - 1)));
  };

  return (
    <div className="analytics-chart-frame">
      <div className="analytics-y-axis" aria-hidden="true">
        {geometry.ticks.map((tick) => (
          <span key={tick.y}>{formatAxisPrice(tick.value)}</span>
        ))}
      </div>
      <div>
        <div
          aria-label={`${symbol} USD price chart with ${candles.length} candles`}
          className="analytics-plot"
          onBlur={() => setActiveIndex(null)}
          onFocus={() => setActiveIndex(candles.length - 1)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            const current = activeIndex ?? candles.length - 1;
            const direction = event.key === "ArrowLeft" ? -1 : 1;
            setActiveIndex(Math.max(0, Math.min(candles.length - 1, current + direction)));
          }}
          onPointerDown={(event) => selectFromPointer(event.clientX, event.currentTarget)}
          onPointerLeave={() => setActiveIndex(null)}
          onPointerMove={(event) => selectFromPointer(event.clientX, event.currentTarget)}
          role="img"
          tabIndex={0}
        >
          <svg aria-hidden="true" preserveAspectRatio="none" viewBox={`0 0 ${geometry.chartWidth} ${geometry.chartHeight}`}>
            {geometry.ticks.map((tick) => (
              <line className="analytics-grid-line" key={tick.y} vectorEffect="non-scaling-stroke" x1="0" x2={geometry.chartWidth} y1={tick.y} y2={tick.y} />
            ))}
            <path className={`analytics-area ${trend}`} d={geometry.areaPath} />
            <path className={`analytics-line ${trend}`} d={geometry.linePath} fill="none" vectorEffect="non-scaling-stroke" />
            {candles.length === 1 ? (
              <circle
                className="analytics-single-point"
                cx={geometry.points[0].x}
                cy={geometry.points[0].y}
                r="6"
                vectorEffect="non-scaling-stroke"
              />
            ) : null}
          </svg>
          {activeCandle && activePoint ? (
            <>
              <span className="analytics-crosshair" style={{ left: `${(activePoint.x / geometry.chartWidth) * 100}%` }} />
              <span className={`analytics-chart-dot ${trend}`} style={{ left: `${(activePoint.x / geometry.chartWidth) * 100}%`, top: `${(activePoint.y / geometry.chartHeight) * 100}%` }} />
              <span
                className={`analytics-tooltip ${activePoint.x < 180 ? "align-left" : activePoint.x > 820 ? "align-right" : ""} ${activePoint.y < 78 ? "below" : ""}`}
                style={{ left: `${(activePoint.x / geometry.chartWidth) * 100}%`, top: `${(activePoint.y / geometry.chartHeight) * 100}%` }}
              >
                <time>{formatDateTime(activeCandle.timestamp)}</time>
                <strong>{formatUsd(activeCandle.close)}</strong>
                <small>Vol. {formatUsd(activeCandle.volumeUsd, true)}</small>
              </span>
            </>
          ) : null}
        </div>
        <div
          className={`analytics-x-axis ${candles.length === 1 ? "single" : ""}`}
          aria-hidden="true"
        >
          {candles.length === 1 ? (
            <span>{formatChartTime(first.timestamp, range)}</span>
          ) : (
            <>
              <span>{formatChartTime(first.timestamp, range)}</span>
              <span>{formatChartTime(midpoint.timestamp, range)}</span>
              <span>{formatChartTime(last.timestamp, range)}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AnalyticsLoading() {
  return (
    <div className="analytics-loading" aria-label="Loading token analytics" role="status">
      <span className="analytics-loading-line wide" />
      <span className="analytics-loading-chart" />
      <div className="analytics-loading-metrics">
        {Array.from({ length: 4 }, (_, index) => <span key={index} />)}
      </div>
    </div>
  );
}

export function TokenAnalytics({ token }: { token: B20Token }) {
  const [range, setRange] = useState<B20AnalyticsRange>("24h");
  const [refreshKey, setRefreshKey] = useState(0);
  const [analytics, setAnalytics] = useState<B20TokenAnalytics | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const query = new URLSearchParams({ address: token.address, range });
    void fetch(`/api/b20/analytics?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const body = (await response.json()) as B20TokenAnalytics | { error?: string };
        if (!response.ok) {
          throw new Error("error" in body && body.error ? body.error : "Analytics request failed.");
        }
        return body as B20TokenAnalytics;
      })
      .then((body) => {
        if (!active) return;
        setAnalytics(body);
        setStatus("ready");
      })
      .catch((requestError: unknown) => {
        if (!active || controller.signal.aborted) return;
        setStatus("error");
        setError(requestError instanceof Error ? requestError.message : "Token analytics are unavailable.");
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [range, refreshKey, token.address]);

  const changeDirection =
    analytics?.priceChange24h !== null && analytics?.priceChange24h !== undefined
      ? analytics.priceChange24h >= 0
        ? "positive"
        : "negative"
      : "neutral";
  const marketAvailable = Boolean(
    analytics?.primaryPool && analytics.priceUsd !== null,
  );
  const marketCap = analytics?.marketCapUsd ?? analytics?.fullyDilutedValueUsd ?? null;
  const refreshAnalytics = () => {
    setStatus("loading");
    setError(null);
    setRefreshKey((value) => value + 1);
  };

  if (!analytics && status === "loading") return <AnalyticsLoading />;

  return (
    <div className={`token-analytics ${status === "loading" ? "is-refreshing" : ""}`}>
      <div className="analytics-toolbar">
        <div className="analytics-market-heading">
          <p className="eyebrow">DEX market</p>
          <div>
            <strong>{formatUsd(analytics?.priceUsd ?? null)}</strong>
            <span className={`analytics-change ${changeDirection}`}>
              {changeDirection === "positive" ? <ArrowUpRight size={14} /> : changeDirection === "negative" ? <ArrowDownRight size={14} /> : null}
              {formatPercent(analytics?.priceChange24h ?? null)}
              <small>24h</small>
            </span>
          </div>
        </div>
        <div className="analytics-toolbar-actions">
          <div aria-label="Chart range" className="analytics-range-control" role="group">
            {B20_ANALYTICS_RANGES.map((item) => (
              <button
                aria-pressed={range === item}
                key={item}
                onClick={() => {
                  if (item === range) return;
                  setStatus("loading");
                  setError(null);
                  setAnalytics(null);
                  setRange(item);
                }}
                type="button"
              >
                {RANGE_LABELS[item]}
              </button>
            ))}
          </div>
          <Button aria-label="Refresh analytics" disabled={status === "loading"} onClick={refreshAnalytics} size="icon" title="Refresh analytics" variant="secondary">
            <RefreshCw className={status === "loading" ? "spin" : undefined} size={17} />
          </Button>
        </div>
      </div>

      {status === "error" && !analytics ? (
        <div className="analytics-error-state">
          <Activity size={22} />
          <div><strong>Analytics unavailable</strong><span>{error}</span></div>
          <Button onClick={refreshAnalytics} size="sm" variant="secondary">Retry</Button>
        </div>
      ) : (
        <>
          {status === "error" && analytics ? (
            <p className="inline-error analytics-inline-error">
              {error} Showing the last successful update.
            </p>
          ) : null}
          <div className="analytics-main-grid">
            <section className="analytics-chart-panel">
              <div className="analytics-section-heading">
                <div><span>USD price</span><strong>{analytics?.candles.length === 1 ? `${RANGE_LABELS[range]} - 1 indexed observation` : `${RANGE_LABELS[range]} history`}</strong></div>
                <BarChart3 size={18} />
              </div>
              {analytics && analytics.candles.length > 0 ? (
                <PriceChart candles={analytics.candles} range={range} symbol={token.symbol} />
              ) : (
                <div className="analytics-empty-chart">
                  <BarChart3 size={25} />
                  <div>
                    <strong>{marketAvailable ? "Historical candles unavailable" : "No indexed liquidity pool"}</strong>
                    <span>{marketAvailable ? "The current market snapshot is available, but this range has no OHLCV history yet." : "Price and chart data appear after a Base DEX pool has liquidity and is indexed."}</span>
                  </div>
                </div>
              )}
            </section>

            <section className="analytics-pool-panel">
              <div className="analytics-section-heading">
                <div><span>Price source</span><strong>Primary pool</strong></div>
                <Activity size={18} />
              </div>
              {analytics?.primaryPool ? (
                <div className="analytics-pool-details">
                  <div><span>Pair</span><strong>{analytics.primaryPool.name}</strong></div>
                  <div><span>DEX</span><strong className="analytics-dex-name">{analytics.primaryPool.dexId.replaceAll("-", " ")}</strong></div>
                  <div><span>Pool</span><code>{shortenAddress(analytics.primaryPool.address, 7)}</code></div>
                  <div><span>Created</span><strong>{analytics.primaryPool.createdAt ? formatDateTime(analytics.primaryPool.createdAt) : "--"}</strong></div>
                  <a href={analytics.primaryPool.url} rel="noreferrer" target="_blank">Open market <ExternalLink size={14} /></a>
                </div>
              ) : (
                <div className="analytics-pool-empty"><span>No Base DEX market indexed</span><code>{shortenAddress(token.address, 7)}</code></div>
              )}
            </section>
          </div>

          <div className="analytics-metric-grid">
            <article><span><Users size={14} /> Holders</span><strong>{formatCount(analytics?.holdersCount ?? null)}</strong><small>{analytics?.sources.holders ? "Indexed on Base" : "Indexing pending"}</small></article>
            <article><span><Activity size={14} /> Transfers</span><strong>{formatCount(analytics?.transfersCount ?? null)}</strong><small>All-time onchain</small></article>
            <article><span>24h volume</span><strong>{formatUsd(analytics?.volume24hUsd ?? null, true)}</strong><small>{analytics?.transactions24h ? `${formatCount(analytics.transactions24h.buys)} buys / ${formatCount(analytics.transactions24h.sells)} sells` : "No indexed trades"}</small></article>
            <article><span>Liquidity</span><strong>{formatUsd(analytics?.liquidityUsd ?? null, true)}</strong><small>Primary pool reserve</small></article>
            <article><span>Market cap</span><strong>{formatUsd(marketCap, true)}</strong><small>{analytics?.marketCapUsd !== null && analytics?.marketCapUsd !== undefined ? "Verified market cap" : marketCap !== null ? "Fully diluted value" : "Unavailable"}</small></article>
            <article><span>FDV</span><strong>{formatUsd(analytics?.fullyDilutedValueUsd ?? null, true)}</strong><small>Fully diluted value</small></article>
          </div>

          <footer className="analytics-sources">
            <div>
              <span>Updated {analytics ? formatDateTime(analytics.fetchedAt) : "--"}</span>
              {status === "loading" ? <span className="analytics-updating"><RefreshCw className="spin" size={12} /> Updating</span> : null}
            </div>
            <div>
              {analytics?.sources.market ? <a href={analytics.sources.market.url} rel="noreferrer" target="_blank">Market: {analytics.sources.market.label} <ExternalLink size={12} /></a> : <span>Market: not indexed</span>}
              {analytics?.sources.holders ? <a href={analytics.sources.holders.url} rel="noreferrer" target="_blank">Holders: {analytics.sources.holders.label} <ExternalLink size={12} /></a> : <span>Holders: indexing</span>}
            </div>
          </footer>
        </>
      )}
    </div>
  );
}

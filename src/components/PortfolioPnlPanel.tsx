import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Layers,
  Lock,
  PieChart,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  buildEquityCurve,
  computeMultiWalletPortfolioValuation,
  computeSvgEquityGeometry,
  type PnlTimeframe,
} from '../shared/portfolioAlertsUtils';
import { useCommandStore } from '../store/useCommandStore';

const TIMEFRAMES: Array<{ id: PnlTimeframe; label: string }> = [
  { id: '24h', label: '24H' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
];

export const PortfolioPnlPanel: React.FC = () => {
  const vaultStatus = useCommandStore((s) => s.vaultStatus);
  const walletBalancesMap = useCommandStore((s) => s.walletBalancesMap);
  const walletPortfolio = useCommandStore((s) => s.walletPortfolio);
  const marketPrice = useCommandStore((s) => s.marketPrice);
  const portfolioHistory = useCommandStore((s) => s.portfolioHistory);
  const setActiveTab = useCommandStore((s) => s.setActiveTab);
  const refreshAllWalletBalances = useCommandStore((s) => s.refreshAllWalletBalances);
  const refreshMarketPrice = useCommandStore((s) => s.refreshMarketPrice);

  const [timeframe, setTimeframe] = useState<PnlTimeframe>('24h');
  const [refreshing, setRefreshing] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const isVaultLocked = vaultStatus.initialized && !vaultStatus.unlocked;

  const valuation = useMemo(
    () =>
      computeMultiWalletPortfolioValuation({
        accounts: vaultStatus.accounts,
        walletBalancesMap,
        activePortfolio: walletPortfolio,
        xrpUsd: marketPrice.xrpUsd,
      }),
    [vaultStatus.accounts, walletBalancesMap, walletPortfolio, marketPrice.xrpUsd]
  );

  const curve = useMemo(
    () =>
      buildEquityCurve(
        portfolioHistory,
        timeframe,
        valuation.totalEquivalentXrp,
        valuation.totalValueUsd,
        { change24hPct: marketPrice.change24hPct }
      ),
    [
      portfolioHistory,
      timeframe,
      valuation.totalEquivalentXrp,
      valuation.totalValueUsd,
      marketPrice.change24hPct,
    ]
  );

  const svgWidth = 600;
  const svgHeight = 160;
  const geom = useMemo(
    () => computeSvgEquityGeometry(curve.points, svgWidth, svgHeight, 14, 16),
    [curve.points]
  );

  const isPositive = curve.deltaUsd >= 0;
  const strokeColor = isPositive ? '#34d399' : '#fb7185';
  const gradId = isPositive ? 'pnlEquityGradPos' : 'pnlEquityGradNeg';

  const hoveredCoord =
    hoverIdx !== null && geom.coords[hoverIdx] ? geom.coords[hoverIdx] : null;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([refreshAllWalletBalances(), refreshMarketPrice()]);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="hud-panel rounded-xl p-4 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-300">
            Unified Portfolio P&amp;L &amp; Equity Curve
          </h3>
          {!isVaultLocked && (
            <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400">
              {valuation.walletCount} wallet{valuation.walletCount === 1 ? '' : 's'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono">
          <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                type="button"
                onClick={() => {
                  setTimeframe(tf.id);
                  setHoverIdx(null);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] transition-colors ${
                  timeframe === tf.id
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={refreshing || isVaultLocked}
            onClick={() => void handleRefresh()}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-slate-300 hover:border-cyan-400/50 disabled:opacity-40"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
            Sync
          </button>
        </div>
      </div>

      {isVaultLocked ? (
        <div className="rounded-xl bg-slate-950/85 border border-amber-400/25 p-6 text-center space-y-2.5 font-mono">
          <Lock className="w-5 h-5 text-amber-300 mx-auto" />
          <div className="text-xs text-amber-200 font-semibold">
            Vault Locked — Multi-Wallet P&amp;L &amp; Equity Curve Hidden
          </div>
          <p className="text-[11px] text-slate-400 font-sans max-w-md mx-auto">
            Unlock your Rust vault in Wallets &amp; DeFi to compute unified XRP, IOU, AMM LP, and reserve valuation.
          </p>
          <button
            type="button"
            onClick={() => setActiveTab('wallets')}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[11px] text-cyan-200 hover:bg-cyan-500/30"
          >
            Unlock Vault
          </button>
        </div>
      ) : (
        <>
          {/* Net Worth & P&L KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3">
              <div className="text-[10px] uppercase text-slate-400 flex items-center gap-1">
                <Wallet className="w-3 h-3 text-cyan-400" />
                Total Net Worth
              </div>
              <div className="text-xl font-bold text-white tabular-nums mt-1">
                ${valuation.totalValueUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-cyan-300 tabular-nums">
                ≈ {valuation.totalEquivalentXrp.toLocaleString(undefined, { maximumFractionDigits: 2 })} XRP
                {marketPrice.xrpUsd ? ` @ $${marketPrice.xrpUsd.toFixed(4)}` : ''}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3">
              <div className="text-[10px] uppercase text-slate-400">
                {timeframe.toUpperCase()} Period P&amp;L
              </div>
              <div
                className={`text-xl font-bold tabular-nums mt-1 flex items-center gap-1 ${
                  isPositive ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 shrink-0" />
                )}
                {isPositive ? '+' : '-'}${Math.abs(curve.deltaUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className={`text-[10px] tabular-nums ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                {isPositive ? '+' : ''}
                {curve.deltaPct.toFixed(2)}% • Max DD: -{curve.maxDrawdownPct.toFixed(2)}%
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3">
              <div className="text-[10px] uppercase text-slate-400">Spendable vs Locked</div>
              <div className="text-xl font-bold text-cyan-300 tabular-nums mt-1">
                {valuation.spendableXrp.toLocaleString(undefined, { maximumFractionDigits: 2 })} XRP
              </div>
              <div className="text-[10px] text-amber-300 tabular-nums">
                Locked: {valuation.lockedReservesXrp.toLocaleString(undefined, { maximumFractionDigits: 2 })} XRP
                {valuation.escrowLockedXrp > 0 ? ` (${valuation.escrowLockedXrp} escrow)` : ''}
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3">
              <div className="text-[10px] uppercase text-slate-400 flex items-center gap-1">
                <Layers className="w-3 h-3 text-violet-400" />
                IOUs &amp; AMM LP
              </div>
              <div className="text-xl font-bold text-violet-300 tabular-nums mt-1">
                ${(valuation.iouValueUsd + valuation.ammLpValueUsd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums">
                {valuation.iouTokenCount} IOUs (${valuation.iouValueUsd.toFixed(0)}) • {valuation.ammLpTokenCount} LP (${valuation.ammLpValueUsd.toFixed(0)})
              </div>
            </div>
          </div>

          {/* Inline Responsive SVG Equity Curve */}
          <div className="rounded-xl bg-slate-950/85 border border-slate-800/90 p-3 space-y-2 font-mono">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>
                Equity Curve ({timeframe.toUpperCase()}) •{' '}
                {curve.hasHistoricalSnapshots
                  ? `${curve.points.length} snapshots`
                  : 'Live valuation baseline (snapshots accrue as you inspect wallets)'}
              </span>
              {hoveredCoord ? (
                <span className="text-cyan-200 tabular-nums">
                  {hoveredCoord.point.label} • $
                  {hoveredCoord.point.totalUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                  ({hoveredCoord.point.totalXrp.toLocaleString(undefined, { maximumFractionDigits: 2 })} XRP)
                </span>
              ) : (
                <span className="tabular-nums">
                  High: ${curve.highUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })} • Low: $
                  {curve.lowUsd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </span>
              )}
            </div>

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full h-40 block select-none"
                role="img"
                aria-label={`Portfolio ${timeframe} P&L equity curve`}
                onMouseLeave={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={strokeColor} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal subtle grid lines */}
                {[0.25, 0.5, 0.75].map((ratio) => {
                  const y = 16 + ratio * (svgHeight - 32);
                  return (
                    <line
                      key={ratio}
                      x1={14}
                      y1={y}
                      x2={svgWidth - 14}
                      y2={y}
                      stroke="rgba(148, 163, 184, 0.12)"
                      strokeDasharray="3 4"
                    />
                  );
                })}

                {geom.areaPath && <path d={geom.areaPath} fill={`url(#${gradId})`} />}
                {geom.polylinePoints && (
                  <polyline
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={geom.polylinePoints}
                  />
                )}

                {/* Hover target nodes */}
                {geom.coords.map((c, idx) => (
                  <g key={`${c.point.timestamp}-${idx}`}>
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={hoverIdx === idx ? 4.5 : idx === geom.coords.length - 1 ? 3.5 : 2}
                      fill={hoverIdx === idx || idx === geom.coords.length - 1 ? strokeColor : 'transparent'}
                      stroke={hoverIdx === idx ? '#ffffff' : 'none'}
                      strokeWidth="1.5"
                    />
                    <rect
                      x={Math.max(0, c.x - 16)}
                      y={0}
                      width={32}
                      height={svgHeight}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoverIdx(idx)}
                    />
                  </g>
                ))}
              </svg>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
              <span>{curve.points[0]?.label ?? 'Start'}</span>
              <span>{curve.points[Math.floor(curve.points.length / 2)]?.label ?? ''}</span>
              <span>{curve.points[curve.points.length - 1]?.label ?? 'Now'}</span>
            </div>
          </div>

          {/* Multi-Category Asset Allocation Bar */}
          <div className="space-y-2 font-mono">
            <div className="flex items-center justify-between text-[10px] uppercase text-slate-400">
              <span className="flex items-center gap-1.5">
                <PieChart className="w-3.5 h-3.5 text-cyan-400" />
                Asset Allocation (XRP + Reserves + IOUs + AMM LP)
              </span>
              <span className="tabular-nums text-slate-300">
                {valuation.totalXrp.toLocaleString(undefined, { maximumFractionDigits: 2 })} XRP total
              </span>
            </div>

            {valuation.categories.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                Select or fund a wallet in Wallets &amp; DeFi to populate your unified asset allocation.
              </div>
            ) : (
              <>
                <div className="h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden flex">
                  {valuation.categories.map((cat) => (
                    <div
                      key={cat.id}
                      style={{ width: `${Math.max(cat.pct, 1)}%`, backgroundColor: cat.color }}
                      title={`${cat.label}: $${cat.valueUsd.toLocaleString()} (${cat.pct}%)`}
                      className="transition-all duration-300"
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {valuation.categories.map((cat) => (
                    <span
                      key={cat.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 tabular-nums"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span>{cat.label}</span>
                      <span className="text-slate-400">
                        {cat.pct}% (${cat.valueUsd.toLocaleString(undefined, { maximumFractionDigits: 0 })})
                      </span>
                    </span>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

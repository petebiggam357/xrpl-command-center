import type {
  AmendmentVoteRecord,
  LiveTransaction,
  NodeOpsSnapshot,
  PortfolioSnapshotPoint,
  WalletAccountPublic,
  WalletPortfolioSnapshot,
  WalletTokenBalance,
} from './types';

// ============================================================================
// Multi-Wallet Portfolio Valuation (XRP + IOUs + AMM LP + Locked Reserves)
// ============================================================================

export type PnlTimeframe = '24h' | '7d' | '30d';

export interface WalletValuationInput {
  accounts: WalletAccountPublic[];
  walletBalancesMap: Record<string, number>;
  activePortfolio: WalletPortfolioSnapshot | null;
  xrpUsd: number | null;
  /** Optional map of currency -> USD price override for IOUs/LP tokens */
  tokenPricesUsd?: Record<string, number>;
}

export interface PortfolioAllocationCategory {
  id: 'spendable-xrp' | 'locked-reserves' | 'ious' | 'amm-lp';
  label: string;
  valueUsd: number;
  valueXrp: number;
  pct: number;
  color: string;
}

export interface PortfolioValuationSummary {
  walletCount: number;
  totalXrp: number;
  spendableXrp: number;
  lockedReservesXrp: number;
  escrowLockedXrp: number;
  iouValueUsd: number;
  ammLpValueUsd: number;
  ammLpTokenCount: number;
  iouTokenCount: number;
  xrpValueUsd: number;
  totalValueUsd: number;
  totalEquivalentXrp: number;
  xrpPriceUsd: number;
  categories: PortfolioAllocationCategory[];
}

export interface EquityCurvePoint {
  timestamp: number;
  totalXrp: number;
  totalUsd: number;
  label: string;
}

export interface EquityCurveResult {
  timeframe: PnlTimeframe;
  points: EquityCurvePoint[];
  startUsd: number;
  endUsd: number;
  deltaUsd: number;
  deltaPct: number;
  startXrp: number;
  endXrp: number;
  deltaXrp: number;
  highUsd: number;
  lowUsd: number;
  maxDrawdownPct: number;
  hasHistoricalSnapshots: boolean;
}

export interface SvgEquityGeometry {
  polylinePoints: string;
  areaPath: string;
  coords: Array<{ x: number; y: number; point: EquityCurvePoint }>;
  minVal: number;
  maxVal: number;
}

// ============================================================================
// Alert Rules, Watchlist & Triggered Alerts Types
// ============================================================================

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertCategory = 'whale' | 'amendment' | 'node' | 'dex' | 'watchlist' | 'test';

export interface AlertRuleConfig {
  whaleEnabled: boolean;
  whaleThresholdXrp: number;
  amendmentRadarEnabled: boolean;
  amendmentThresholdPct: number;
  nodePeerDropEnabled: boolean;
  minPeerCount: number;
  nodeAmendmentBlockedEnabled: boolean;
  dexFillEnabled: boolean;
  watchedAddressesEnabled: boolean;
}

export interface WatchedAddressEntry {
  id: string;
  label: string;
  address: string;
  minXrpAlert: number;
  notifyDesktop: boolean;
  createdAt: number;
}

export interface TriggeredAlertItem {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  detail: string;
  timestamp: number;
  txHash?: string;
  address?: string;
}

export interface EvaluateAllAlertsInput {
  rules: AlertRuleConfig;
  transactions: LiveTransaction[];
  amendments: AmendmentVoteRecord[];
  nodeSnapshot: NodeOpsSnapshot | null;
  watchedAddresses: WatchedAddressEntry[];
  ownedAddresses?: string[];
  nowMs?: number;
}

export interface SafeNotificationResult {
  delivered: boolean;
  channel: 'electron' | 'browser' | 'fallback';
  note: string;
}

// ============================================================================
// Constants & Storage Keys
// ============================================================================

export const ALERT_RULES_STORAGE_KEY = 'xrpl-cc-v040-alert-rules-v1';
export const WATCHED_ADDRESSES_STORAGE_KEY = 'xrpl-cc-v040-watched-addresses-v1';

export const DEFAULT_ALERT_RULES: AlertRuleConfig = {
  whaleEnabled: true,
  whaleThresholdXrp: 100_000,
  amendmentRadarEnabled: true,
  amendmentThresholdPct: 80,
  nodePeerDropEnabled: true,
  minPeerCount: 3,
  nodeAmendmentBlockedEnabled: true,
  dexFillEnabled: true,
  watchedAddressesEnabled: true,
};

export const DEFAULT_WATCHED_ADDRESSES: WatchedAddressEntry[] = [
  {
    id: 'watch-rlusd-issuer',
    label: 'Ripple USD (RLUSD) Issuer',
    address: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
    minXrpAlert: 25_000,
    notifyDesktop: true,
    createdAt: 1735689600000,
  },
];

const USD_STABLE_CURRENCIES = new Set(['RLUSD', 'USD', 'USDC', 'USDT', 'USDB', 'PYUSD']);

const TIMEFRAME_MS: Record<PnlTimeframe, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
};

// ============================================================================
// Helpers: AMM LP Detection & Token Valuation
// ============================================================================

/**
 * XRPL AMM LP tokens are 160-bit (40 hex char) currency codes whose first byte is 0x03.
 */
export function isAmmLpToken(token: Pick<WalletTokenBalance, 'currency' | 'currencyRaw'>): boolean {
  const raw = (token.currencyRaw || '').trim();
  if (/^03[0-9A-Fa-f]{38}$/.test(raw)) return true;
  const cur = (token.currency || '').trim().toUpperCase();
  return cur.startsWith('LP-') || cur.startsWith('AMM-');
}

export function estimateTokenUsdValue(
  token: WalletTokenBalance,
  xrpPriceUsd: number,
  tokenPricesUsd?: Record<string, number>
): number {
  const bal = Math.abs(Number(token.balance) || 0);
  if (!Number.isFinite(bal) || bal <= 0) return 0;

  const upper = (token.currency || '').trim().toUpperCase();
  if (tokenPricesUsd && Number.isFinite(tokenPricesUsd[upper]) && tokenPricesUsd[upper] > 0) {
    return bal * tokenPricesUsd[upper];
  }
  if (USD_STABLE_CURRENCIES.has(upper)) {
    return bal;
  }
  if (isAmmLpToken(token)) {
    // Conservative LP share unit estimate when pool TVL isn't fetched directly
    return bal * Math.max(0.5, xrpPriceUsd * 0.5);
  }
  return bal * 0.25;
}

/**
 * Computes unified multi-wallet portfolio valuation across XRP (spendable + locked reserves),
 * IOUs, and AMM LP tokens.
 */
export function computeMultiWalletPortfolioValuation(
  input: WalletValuationInput
): PortfolioValuationSummary {
  const xrpPriceUsd =
    input.xrpUsd !== null && Number.isFinite(input.xrpUsd) && input.xrpUsd > 0 ? input.xrpUsd : 1;

  const activeAddr = input.activePortfolio?.address ?? null;
  const accountAddrs = new Set<string>();
  for (const acc of input.accounts) {
    if (acc.address) accountAddrs.add(acc.address);
  }
  if (activeAddr) accountAddrs.add(activeAddr);

  let totalXrp = 0;
  let lockedReservesXrp = 0;
  let escrowLockedXrp = 0;

  // Sum active wallet with full reserve & escrow fidelity
  if (input.activePortfolio && input.activePortfolio.funded) {
    const p = input.activePortfolio;
    const activeTotal = Math.max(0, Number(p.totalXrp) || 0);
    const baseRes = Math.max(0, Number(p.baseReserveXrp) || 0);
    const ownerRes = Math.max(0, Number(p.ownerReserveXrp) || 0);
    const escrowSum = (p.escrows ?? []).reduce(
      (acc, e) => acc + Math.max(0, Number(e.amountXrp) || 0),
      0
    );

    totalXrp += activeTotal;
    escrowLockedXrp += escrowSum;
    lockedReservesXrp += Math.min(activeTotal, baseRes + ownerRes) + escrowSum;
  }

  // Add balances of other tracked wallets from walletBalancesMap
  for (const [addr, bal] of Object.entries(input.walletBalancesMap ?? {})) {
    if (addr === activeAddr) continue;
    const safeBal = Math.max(0, Number(bal) || 0);
    if (safeBal > 0) {
      accountAddrs.add(addr);
      totalXrp += safeBal;
      // Standard XRPL base reserve (1 XRP since Dec 2024 reserve reduction) for non-inspected funded accounts
      lockedReservesXrp += Math.min(safeBal, 1);
    }
  }

  // Account for escrows already outside totalXrp (on XRPL, escrowed XRP is deducted from AccountRoot.Balance)
  const totalXrpIncludingEscrow = totalXrp + escrowLockedXrp;
  const clampedLockedXrp = Math.min(totalXrpIncludingEscrow, Math.max(0, lockedReservesXrp));
  const spendableXrp = Math.max(0, totalXrpIncludingEscrow - clampedLockedXrp);

  // Value IOUs and AMM LP tokens from active portfolio
  let iouValueUsd = 0;
  let ammLpValueUsd = 0;
  let iouTokenCount = 0;
  let ammLpTokenCount = 0;

  for (const tok of input.activePortfolio?.tokens ?? []) {
    const valUsd = estimateTokenUsdValue(tok, xrpPriceUsd, input.tokenPricesUsd);
    if (valUsd <= 0) continue;
    if (isAmmLpToken(tok)) {
      ammLpValueUsd += valUsd;
      ammLpTokenCount += 1;
    } else {
      iouValueUsd += valUsd;
      iouTokenCount += 1;
    }
  }

  const spendableUsd = spendableXrp * xrpPriceUsd;
  const lockedUsd = clampedLockedXrp * xrpPriceUsd;
  const xrpValueUsd = spendableUsd + lockedUsd;
  const totalValueUsd = xrpValueUsd + iouValueUsd + ammLpValueUsd;
  const totalEquivalentXrp = xrpPriceUsd > 0 ? totalValueUsd / xrpPriceUsd : totalXrpIncludingEscrow;

  const rawCategories: Array<Omit<PortfolioAllocationCategory, 'pct'>> = [
    {
      id: 'spendable-xrp',
      label: 'Spendable XRP',
      valueUsd: round2(spendableUsd),
      valueXrp: round4(spendableXrp),
      color: '#22d3ee',
    },
    {
      id: 'locked-reserves',
      label: 'Locked Reserves',
      valueUsd: round2(lockedUsd),
      valueXrp: round4(clampedLockedXrp),
      color: '#f59e0b',
    },
    {
      id: 'ious',
      label: 'IOU Tokens',
      valueUsd: round2(iouValueUsd),
      valueXrp: round4(iouValueUsd / xrpPriceUsd),
      color: '#34d399',
    },
    {
      id: 'amm-lp',
      label: 'AMM LP Shares',
      valueUsd: round2(ammLpValueUsd),
      valueXrp: round4(ammLpValueUsd / xrpPriceUsd),
      color: '#a78bfa',
    },
  ];

  const categories: PortfolioAllocationCategory[] =
    totalValueUsd > 0
      ? rawCategories
          .filter((c) => c.valueUsd > 0)
          .map((c) => ({
            ...c,
            pct: Number(((c.valueUsd / totalValueUsd) * 100).toFixed(1)),
          }))
      : [];

  return {
    walletCount: accountAddrs.size,
    totalXrp: round4(totalXrpIncludingEscrow),
    spendableXrp: round4(spendableXrp),
    lockedReservesXrp: round4(clampedLockedXrp),
    escrowLockedXrp: round4(escrowLockedXrp),
    iouValueUsd: round2(iouValueUsd),
    ammLpValueUsd: round2(ammLpValueUsd),
    ammLpTokenCount,
    iouTokenCount,
    xrpValueUsd: round2(xrpValueUsd),
    totalValueUsd: round2(totalValueUsd),
    totalEquivalentXrp: round4(totalEquivalentXrp),
    xrpPriceUsd,
    categories,
  };
}

// ============================================================================
// 24h / 7d / 30d P&L Equity Curve Builder & SVG Geometry
// ============================================================================

function formatPointLabel(timestamp: number, timeframe: PnlTimeframe): string {
  const d = new Date(timestamp);
  if (timeframe === '24h') {
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

/**
 * Builds a clean, time-ordered P&L equity curve for 24h, 7d, or 30d windows.
 * Uses saved `PortfolioSnapshotPoint[]` and appends the live valuation point.
 * When fewer than 2 snapshots exist inside the window, anchors a baseline point
 * using `change24hPct` (for 24h) or flat current value so the SVG chart renders cleanly.
 */
export function buildEquityCurve(
  snapshots: PortfolioSnapshotPoint[],
  timeframe: PnlTimeframe,
  currentTotalXrp: number,
  currentTotalUsd: number,
  options?: { nowMs?: number; change24hPct?: number | null }
): EquityCurveResult {
  const now = options?.nowMs ?? Date.now();
  const windowMs = TIMEFRAME_MS[timeframe];
  const cutoff = now - windowMs;

  const validSnapshots = [...snapshots]
    .filter(
      (s) =>
        Number.isFinite(s.timestamp) &&
        Number.isFinite(s.totalXrp) &&
        Number.isFinite(s.totalUsd) &&
        s.totalUsd >= 0
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  const inWindow = validSnapshots.filter((s) => s.timestamp >= cutoff && s.timestamp <= now);
  const hasHistoricalSnapshots = inWindow.length >= 2;

  const points: EquityCurvePoint[] = inWindow.map((s) => ({
    timestamp: s.timestamp,
    totalXrp: round4(s.totalXrp),
    totalUsd: round2(s.totalUsd),
    label: formatPointLabel(s.timestamp, timeframe),
  }));

  const safeCurrentXrp = Math.max(0, Number.isFinite(currentTotalXrp) ? currentTotalXrp : 0);
  const safeCurrentUsd = Math.max(0, Number.isFinite(currentTotalUsd) ? currentTotalUsd : 0);

  // Append current live point if newer than the last snapshot or if list is empty
  const last = points[points.length - 1];
  if (
    safeCurrentUsd > 0 &&
    (!last || now - last.timestamp > 15_000 || Math.abs(last.totalUsd - safeCurrentUsd) > 0.01)
  ) {
    points.push({
      timestamp: now,
      totalXrp: round4(safeCurrentXrp),
      totalUsd: round2(safeCurrentUsd),
      label: formatPointLabel(now, timeframe),
    });
  }

  // If fewer than 2 points exist, synthesize a clean baseline anchor for visual continuity
  if (points.length === 1) {
    const pct =
      timeframe === '24h' &&
      options?.change24hPct !== null &&
      options?.change24hPct !== undefined &&
      Number.isFinite(options.change24hPct)
        ? options.change24hPct
        : 0;
    const divisor = 1 + pct / 100;
    const baseUsd = divisor > 0.05 ? points[0].totalUsd / divisor : points[0].totalUsd;
    const baseTs = cutoff;
    points.unshift({
      timestamp: baseTs,
      totalXrp: points[0].totalXrp,
      totalUsd: round2(baseUsd),
      label: formatPointLabel(baseTs, timeframe),
    });
  } else if (points.length === 0) {
    points.push(
      {
        timestamp: cutoff,
        totalXrp: 0,
        totalUsd: 0,
        label: formatPointLabel(cutoff, timeframe),
      },
      {
        timestamp: now,
        totalXrp: 0,
        totalUsd: 0,
        label: formatPointLabel(now, timeframe),
      }
    );
  }

  const start = points[0];
  const end = points[points.length - 1];
  const deltaUsd = round2(end.totalUsd - start.totalUsd);
  const deltaXrp = round4(end.totalXrp - start.totalXrp);
  const deltaPct = start.totalUsd > 0 ? Number(((deltaUsd / start.totalUsd) * 100).toFixed(2)) : 0;

  let highUsd = -Infinity;
  let lowUsd = Infinity;
  let runningPeak = 0;
  let maxDrawdownPct = 0;

  for (const pt of points) {
    if (pt.totalUsd > highUsd) highUsd = pt.totalUsd;
    if (pt.totalUsd < lowUsd) lowUsd = pt.totalUsd;
    if (pt.totalUsd > runningPeak) {
      runningPeak = pt.totalUsd;
    } else if (runningPeak > 0) {
      const dd = ((runningPeak - pt.totalUsd) / runningPeak) * 100;
      if (dd > maxDrawdownPct) maxDrawdownPct = dd;
    }
  }

  return {
    timeframe,
    points,
    startUsd: start.totalUsd,
    endUsd: end.totalUsd,
    deltaUsd,
    deltaPct,
    startXrp: start.totalXrp,
    endXrp: end.totalXrp,
    deltaXrp,
    highUsd: Number.isFinite(highUsd) ? round2(highUsd) : 0,
    lowUsd: Number.isFinite(lowUsd) ? round2(lowUsd) : 0,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    hasHistoricalSnapshots,
  };
}

/**
 * Projects equity curve points into responsive SVG coordinates for polyline + gradient area fill.
 */
export function computeSvgEquityGeometry(
  points: EquityCurvePoint[],
  width = 560,
  height = 150,
  padX = 12,
  padY = 14
): SvgEquityGeometry {
  if (points.length === 0) {
    return { polylinePoints: '', areaPath: '', coords: [], minVal: 0, maxVal: 0 };
  }

  const vals = points.map((p) => p.totalUsd);
  const minVal = Math.min(...vals);
  const maxVal = Math.max(...vals);
  const span = maxVal - minVal;
  const usableW = Math.max(1, width - padX * 2);
  const usableH = Math.max(1, height - padY * 2);

  const coords = points.map((point, idx) => {
    const xRatio = points.length === 1 ? 0.5 : idx / (points.length - 1);
    const yRatio = span > 0.0001 ? (point.totalUsd - minVal) / span : 0.5;
    const x = Number((padX + xRatio * usableW).toFixed(2));
    const y = Number((padY + usableH - yRatio * usableH).toFixed(2));
    return { x, y, point };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const baselineY = Number((height - padY).toFixed(2));
  const areaPath =
    coords.length >= 2
      ? `M ${coords[0].x} ${baselineY} ` +
        coords.map((c) => `L ${c.x} ${c.y}`).join(' ') +
        ` L ${coords[coords.length - 1].x} ${baselineY} Z`
      : '';

  return {
    polylinePoints,
    areaPath,
    coords,
    minVal,
    maxVal,
  };
}

// ============================================================================
// Alert Rule Evaluation Engine
// ============================================================================

/**
 * Validates a classic XRPL r-address (Base58Check alphabet, 25-35 chars starting with 'r').
 */
export function isValidXrplClassicAddress(address: string): boolean {
  return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(address.trim());
}

/**
 * Evaluates whale transfers exceeding the configured XRP threshold, as well as
 * activity on user-watched addresses.
 */
export function evaluateWhaleAndWatchlistAlerts(
  transactions: LiveTransaction[],
  rules: AlertRuleConfig,
  watchedAddresses: WatchedAddressEntry[]
): TriggeredAlertItem[] {
  const hits: TriggeredAlertItem[] = [];
  const threshold = Math.max(1, Number(rules.whaleThresholdXrp) || 100_000);
  const watchedByAddr = new Map<string, WatchedAddressEntry>();
  for (const w of watchedAddresses) {
    const addr = w.address.trim();
    if (addr) watchedByAddr.set(addr, w);
  }

  for (const tx of transactions) {
    // 1. Whale move above threshold
    if (rules.whaleEnabled && tx.amountXrpEstimate >= threshold) {
      hits.push({
        id: `whale:${tx.hash || tx.id}`,
        category: 'whale',
        severity: tx.amountXrpEstimate >= threshold * 5 ? 'critical' : 'warning',
        title: `Whale Move: ${Math.round(tx.amountXrpEstimate).toLocaleString()} XRP`,
        detail: `${tx.txType} • ${tx.account.slice(0, 8)}…${tx.destination ? ` → ${tx.destination.slice(0, 8)}…` : ''} (${tx.amountDisplay})`,
        timestamp: tx.timestamp,
        txHash: tx.hash,
        address: tx.account,
      });
    }

    // 2. Watched address match
    if (rules.watchedAddressesEnabled && watchedByAddr.size > 0) {
      const matched =
        watchedByAddr.get(tx.account) ??
        (tx.destination ? watchedByAddr.get(tx.destination) : undefined) ??
        (tx.issuer ? watchedByAddr.get(tx.issuer) : undefined);

      if (matched && tx.amountXrpEstimate >= Math.max(0, matched.minXrpAlert || 0)) {
        hits.push({
          id: `watch:${matched.id}:${tx.hash || tx.id}`,
          category: 'watchlist',
          severity: 'info',
          title: `Watchlist Hit: ${matched.label}`,
          detail: `${tx.txType} • ${tx.amountDisplay}`,
          timestamp: tx.timestamp,
          txHash: tx.hash,
          address: matched.address,
        });
      }
    }
  }

  return hits;
}

/**
 * Evaluates XRPL amendment voting records for non-enabled amendments that have
 * reached or exceeded the voting quorum threshold (default >= 80%).
 */
export function evaluateAmendmentAlerts(
  amendments: AmendmentVoteRecord[],
  rules: AlertRuleConfig,
  nowMs = Date.now()
): TriggeredAlertItem[] {
  if (!rules.amendmentRadarEnabled) return [];
  const minPct = Math.max(1, Math.min(100, Number(rules.amendmentThresholdPct) || 80));

  const hits: TriggeredAlertItem[] = [];
  for (const am of amendments) {
    if (am.enabled) continue;
    const pct = Number(am.percent);
    if (!Number.isFinite(pct) || pct < minPct) continue;

    hits.push({
      id: `amendment:${am.id}`,
      category: 'amendment',
      severity: pct >= 90 ? 'critical' : 'warning',
      title: `Amendment ≥${minPct}% Quorum: ${am.name}`,
      detail: `${pct.toFixed(1)}% validator support (${am.count}/${am.threshold} votes) — activation window approaching`,
      timestamp: nowMs,
    });
  }
  return hits;
}

/**
 * Evaluates local xrpld / rippled node health for peer drops, amendment_blocked,
 * or loss of synced server state.
 */
export function evaluateNodeHealthAlerts(
  nodeSnapshot: NodeOpsSnapshot | null,
  rules: AlertRuleConfig
): TriggeredAlertItem[] {
  if (!nodeSnapshot || !nodeSnapshot.connected) return [];

  const hits: TriggeredAlertItem[] = [];
  const ts = nodeSnapshot.checkedAt || Date.now();
  const minPeers = Math.max(1, Math.round(rules.minPeerCount || 3));

  if (rules.nodeAmendmentBlockedEnabled && nodeSnapshot.amendmentBlocked) {
    hits.push({
      id: `node:amendment_blocked:${nodeSnapshot.endpoint}`,
      category: 'node',
      severity: 'critical',
      title: 'Local xrpld Node Amendment Blocked',
      detail: `${nodeSnapshot.endpoint} is amendment_blocked — upgrade rippled binary immediately to resume sync.`,
      timestamp: ts,
    });
  }

  if (
    rules.nodePeerDropEnabled &&
    typeof nodeSnapshot.peersCount === 'number' &&
    nodeSnapshot.peersCount < minPeers
  ) {
    hits.push({
      id: `node:peer_drop:${nodeSnapshot.endpoint}:${nodeSnapshot.peersCount}`,
      category: 'node',
      severity: nodeSnapshot.peersCount === 0 ? 'critical' : 'warning',
      title: `Node Peer Drop: ${nodeSnapshot.peersCount} peers`,
      detail: `${nodeSnapshot.endpoint} dropped below minimum ${minPeers} peers (state: ${nodeSnapshot.serverState ?? 'unknown'}).`,
      timestamp: ts,
    });
  }

  if (
    rules.nodePeerDropEnabled &&
    nodeSnapshot.serverState &&
    !['full', 'proposing', 'validating'].includes(nodeSnapshot.serverState.toLowerCase())
  ) {
    hits.push({
      id: `node:desync:${nodeSnapshot.endpoint}:${nodeSnapshot.serverState}`,
      category: 'node',
      severity: 'warning',
      title: `Node Out of Sync (${nodeSnapshot.serverState})`,
      detail: `${nodeSnapshot.endpoint} is currently in "${nodeSnapshot.serverState}" state instead of full/proposing.`,
      timestamp: ts,
    });
  }

  return hits;
}

/**
 * Evaluates validated DEX order fills (`OfferCreate` / `dex` category) involving
 * any of the user's owned or watched addresses.
 */
export function evaluateDexFillAlerts(
  transactions: LiveTransaction[],
  trackedAddresses: string[],
  rules: AlertRuleConfig
): TriggeredAlertItem[] {
  if (!rules.dexFillEnabled || trackedAddresses.length === 0) return [];
  const addrSet = new Set(trackedAddresses.map((a) => a.trim()).filter(Boolean));
  if (addrSet.size === 0) return [];

  const hits: TriggeredAlertItem[] = [];
  for (const tx of transactions) {
    const isDexOrder =
      tx.txType === 'OfferCreate' || (tx.category === 'dex' && tx.txType !== 'OfferCancel');
    if (!isDexOrder) continue;
    if (!tx.validated) continue;
    if (tx.engineResult && tx.engineResult !== 'tesSUCCESS') continue;

    const involvesTracked =
      addrSet.has(tx.account) || (tx.destination ? addrSet.has(tx.destination) : false);
    if (!involvesTracked) continue;

    hits.push({
      id: `dexfill:${tx.hash || tx.id}`,
      category: 'dex',
      severity: 'info',
      title: `DEX Order Filled (${tx.txType})`,
      detail: `${tx.account.slice(0, 8)}… • ${tx.amountDisplay}${tx.currency ? ` (${tx.currency})` : ''}`,
      timestamp: tx.timestamp,
      txHash: tx.hash,
      address: tx.account,
    });
  }
  return hits;
}

/**
 * Runs all alert evaluators, deduplicates by ID, and sorts newest-first.
 */
export function evaluateAllAlerts(input: EvaluateAllAlertsInput): TriggeredAlertItem[] {
  const nowMs = input.nowMs ?? Date.now();
  const trackedForDex = [
    ...(input.ownedAddresses ?? []),
    ...input.watchedAddresses.map((w) => w.address),
  ];

  const combined: TriggeredAlertItem[] = [
    ...evaluateNodeHealthAlerts(input.nodeSnapshot, input.rules),
    ...evaluateAmendmentAlerts(input.amendments, input.rules, nowMs),
    ...evaluateWhaleAndWatchlistAlerts(input.transactions, input.rules, input.watchedAddresses),
    ...evaluateDexFillAlerts(input.transactions, trackedForDex, input.rules),
  ];

  const deduped = new Map<string, TriggeredAlertItem>();
  for (const item of combined) {
    if (!deduped.has(item.id)) {
      deduped.set(item.id, item);
    }
  }

  return Array.from(deduped.values()).sort((a, b) => b.timestamp - a.timestamp);
}

// ============================================================================
// Safe LocalStorage Persistence & Desktop Notification Dispatcher
// ============================================================================

interface MinimalStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

interface MinimalNotificationCtor {
  permission: 'default' | 'denied' | 'granted';
  requestPermission?: () => Promise<'default' | 'denied' | 'granted'>;
  new (title: string, options?: { body?: string }): unknown;
}

interface GlobalHostEnv {
  localStorage?: MinimalStorage;
  xrplDesktop?: { notifyDesktop?: (p: { title: string; body: string }) => Promise<void> };
  Notification?: MinimalNotificationCtor;
}

function getGlobalEnv(): GlobalHostEnv {
  return globalThis as unknown as GlobalHostEnv;
}

export function loadAlertRulesConfig(): AlertRuleConfig {
  try {
    const storage = getGlobalEnv().localStorage;
    if (!storage) return { ...DEFAULT_ALERT_RULES };
    const raw = storage.getItem(ALERT_RULES_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ALERT_RULES };
    const parsed = JSON.parse(raw) as Partial<AlertRuleConfig>;
    return {
      ...DEFAULT_ALERT_RULES,
      ...parsed,
      whaleThresholdXrp: Math.max(100, Number(parsed.whaleThresholdXrp) || DEFAULT_ALERT_RULES.whaleThresholdXrp),
      amendmentThresholdPct: Math.max(
        50,
        Math.min(100, Number(parsed.amendmentThresholdPct) || DEFAULT_ALERT_RULES.amendmentThresholdPct)
      ),
      minPeerCount: Math.max(1, Math.round(Number(parsed.minPeerCount) || DEFAULT_ALERT_RULES.minPeerCount)),
    };
  } catch {
    return { ...DEFAULT_ALERT_RULES };
  }
}

export function saveAlertRulesConfig(rules: AlertRuleConfig): void {
  try {
    getGlobalEnv().localStorage?.setItem(ALERT_RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // ignore storage quota errors
  }
}

export function loadWatchedAddresses(): WatchedAddressEntry[] {
  try {
    const storage = getGlobalEnv().localStorage;
    if (!storage) return [...DEFAULT_WATCHED_ADDRESSES];
    const raw = storage.getItem(WATCHED_ADDRESSES_STORAGE_KEY);
    if (!raw) return [...DEFAULT_WATCHED_ADDRESSES];
    const parsed = JSON.parse(raw) as WatchedAddressEntry[];
    if (Array.isArray(parsed)) {
      return parsed.filter((w) => w && typeof w.address === 'string' && w.address.trim().length > 0);
    }
  } catch {
    // ignore
  }
  return [...DEFAULT_WATCHED_ADDRESSES];
}

export function saveWatchedAddresses(entries: WatchedAddressEntry[]): void {
  try {
    getGlobalEnv().localStorage?.setItem(WATCHED_ADDRESSES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore
  }
}

/**
 * Safely dispatches a desktop notification via Electron IPC bridge if available,
 * otherwise falls back to the browser Notification API without throwing.
 */
export async function triggerSafeDesktopNotification(payload: {
  title: string;
  body: string;
}): Promise<SafeNotificationResult> {
  try {
    const env = getGlobalEnv();

    if (env.xrplDesktop?.notifyDesktop) {
      await env.xrplDesktop.notifyDesktop(payload);
      return {
        delivered: true,
        channel: 'electron',
        note: 'Delivered via native Electron OS notification.',
      };
    }

    const NotifCtor = env.Notification;
    if (NotifCtor) {
      if (NotifCtor.permission === 'granted') {
        new NotifCtor(payload.title, { body: payload.body });
        return {
          delivered: true,
          channel: 'browser',
          note: 'Delivered via browser Notification API.',
        };
      }
      if (NotifCtor.permission !== 'denied' && typeof NotifCtor.requestPermission === 'function') {
        const perm = await NotifCtor.requestPermission();
        if (perm === 'granted') {
          new NotifCtor(payload.title, { body: payload.body });
          return {
            delivered: true,
            channel: 'browser',
            note: 'Permission granted and delivered via browser Notification API.',
          };
        }
      }
      return {
        delivered: false,
        channel: 'fallback',
        note: 'Browser notification permission not granted — logged in alert feed.',
      };
    }
  } catch {
    // Fall through safely in headless/restricted contexts
  }

  return {
    delivered: false,
    channel: 'fallback',
    note: 'Desktop Notification API unavailable in this environment — logged in alert feed.',
  };
}

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function round4(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(4));
}

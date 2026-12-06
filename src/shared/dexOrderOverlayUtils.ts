import { formatChartPrice } from './chartIndicators';
import type { OrderbookLevel, TokenOnLedgerReport, WalletOpenOffer } from './types';

export type OrderSide = 'buy' | 'sell';
export type OrderOverlaySource = 'wallet' | 'clob' | 'draft';
export type OrderExecutionMode = 'limit' | 'passive' | 'ioc' | 'fok';

export interface ChartLimitOrder {
  id: string;
  side: OrderSide;
  price: number;
  amount: number;
  seq?: number;
  account?: string;
  source: OrderOverlaySource;
  label?: string;
}

export interface ChartPriceScale {
  minPrice: number;
  maxPrice: number;
  padTop: number;
  priceHeight: number;
}

export interface MappedOrderOverlay {
  order: ChartLimitOrder;
  y: number;
  clampedY: number;
  inRange: boolean;
  label: string;
}

export interface AmmPoolSnapshot {
  baseReserve: number;
  quoteReserve: number;
  tradingFeeBps: number;
}

export interface ClobAmmSlippageInput {
  side: OrderSide;
  baseSize: number;
  limitPrice?: number;
  referenceMidPrice?: number;
  bids: Array<Pick<OrderbookLevel, 'price' | 'size'>>;
  asks: Array<Pick<OrderbookLevel, 'price' | 'size'>>;
  amm?: AmmPoolSnapshot | null;
}

export type SlippageSeverity = 'low' | 'moderate' | 'high' | 'extreme';

export interface ClobAmmSlippageResult {
  ok: boolean;
  side: OrderSide;
  requestedBaseSize: number;
  filledBaseSize: number;
  unfilledBaseSize: number;
  fillRatio: number;
  referencePrice: number;
  effectivePrice: number;
  totalQuoteAmount: number;
  priceImpactBps: number;
  severity: SlippageSeverity;
  clobBaseFilled: number;
  ammBaseFilled: number;
  clobSharePct: number;
  ammSharePct: number;
  routeLabel: string;
  ammFeeBps: number;
  warning?: string;
}

export interface OfferCreatePayloadInput {
  account?: string;
  side: OrderSide;
  baseCurrency: string;
  baseIssuer?: string;
  quoteCurrency: string;
  quoteIssuer?: string;
  limitPrice: number;
  baseSize: number;
  orderMode?: OrderExecutionMode;
}

const EPSILON = 1e-12;

/**
 * Formats an order size compactly for chart overlay pill labels.
 */
export function formatCompactOrderSize(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(1)}K`;
  if (amount >= 100) return Math.round(amount).toString();
  if (amount >= 1) return Number(amount.toFixed(2)).toString();
  return Number(amount.toPrecision(3)).toString();
}

/**
 * Maps a price into a chart canvas Y coordinate using the active price scale.
 */
export function priceToChartY(price: number, scale: ChartPriceScale): number {
  const { minPrice, maxPrice, padTop, priceHeight } = scale;
  if (!Number.isFinite(price) || !Number.isFinite(minPrice) || !Number.isFinite(maxPrice)) {
    return padTop + priceHeight / 2;
  }
  const range = Math.max(EPSILON, maxPrice - minPrice);
  const ratio = (price - minPrice) / range;
  return padTop + (1 - ratio) * priceHeight;
}

/**
 * Computes a clean tick step for snapping clicked chart prices based on price magnitude.
 */
export function computeCleanPriceTick(price: number): number {
  if (!Number.isFinite(price) || price <= 0) return 0.0001;
  const exponent = Math.floor(Math.log10(price)) - 3;
  return Math.pow(10, exponent);
}

/**
 * Converts a chart click Y coordinate into a clean, tick-snapped positive limit price.
 */
export function snapChartYToLimitPrice(clickY: number, scale: ChartPriceScale): number {
  const { minPrice, maxPrice, padTop, priceHeight } = scale;
  if (
    !Number.isFinite(clickY) ||
    !Number.isFinite(minPrice) ||
    !Number.isFinite(maxPrice) ||
    priceHeight <= 0 ||
    maxPrice <= minPrice
  ) {
    return Math.max(0, Number.isFinite(minPrice) ? minPrice : 0);
  }

  const clampedRatio = Math.max(0, Math.min(1, (clickY - padTop) / priceHeight));
  const rawPrice = maxPrice - clampedRatio * (maxPrice - minPrice);
  if (rawPrice <= 0) return 0;

  const tick = computeCleanPriceTick(rawPrice);
  const snapped = Math.round(rawPrice / tick) * tick;
  const decimals = Math.max(0, Math.min(10, -Math.floor(Math.log10(tick))));
  const clean = Number(snapped.toFixed(decimals));
  return Math.max(0, clean);
}

/**
 * Maps open CLOB / wallet / draft limit orders onto chart Y-coordinates with formatted labels.
 * Prioritizes draft and wallet orders ahead of generic CLOB book levels when truncating.
 */
export function mapOrdersToChartOverlays(
  orders: ChartLimitOrder[],
  scale: ChartPriceScale,
  options?: { pricePrefix?: string; maxOverlays?: number }
): MappedOrderOverlay[] {
  const pricePrefix = options?.pricePrefix ?? '';
  const maxOverlays = options?.maxOverlays ?? 16;

  const priority = (src: OrderOverlaySource): number => {
    if (src === 'draft') return 0;
    if (src === 'wallet') return 1;
    return 2;
  };

  const valid = orders
    .filter((o) => Number.isFinite(o.price) && o.price > 0 && Number.isFinite(o.amount) && o.amount >= 0)
    .slice()
    .sort((a, b) => {
      const pDiff = priority(a.source) - priority(b.source);
      if (pDiff !== 0) return pDiff;
      return b.price - a.price;
    })
    .slice(0, Math.max(0, maxOverlays));

  const minY = scale.padTop;
  const maxY = scale.padTop + Math.max(0, scale.priceHeight);

  return valid.map((order) => {
    const y = priceToChartY(order.price, scale);
    const inRange = order.price >= scale.minPrice && order.price <= scale.maxPrice;
    const clampedY = Math.max(minY, Math.min(maxY, y));
    const sideTag = order.side === 'buy' ? 'BUY' : 'SELL';
    const priceStr = `${pricePrefix}${formatChartPrice(order.price)}`;
    const sizeStr = formatCompactOrderSize(order.amount);

    let label = order.label;
    if (!label) {
      if (order.source === 'draft') {
        label = `DRAFT ${sideTag} · ${sizeStr} @ ${priceStr}`;
      } else if (order.source === 'wallet') {
        const seqPart = order.seq !== undefined ? ` #${order.seq}` : '';
        label = `OPEN ${sideTag}${seqPart} · ${sizeStr} @ ${priceStr}`;
      } else {
        label = `CLOB ${sideTag} · ${sizeStr} @ ${priceStr}`;
      }
    }

    return {
      order,
      y,
      clampedY,
      inRange,
      label,
    };
  });
}

function parseDisplayAsset(display: string): { amount: number; currency: string } | null {
  const trimmed = display.trim();
  const match = trimmed.match(/^([0-9][0-9,]*(?:\.[0-9]+)?)\s+([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  const currency = match[2].toUpperCase();
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount, currency };
}

/**
 * Extracts a wallet's open XRPL offers matching the active chart trading pair (base/quote).
 */
export function extractWalletOrdersForPair(
  offers: WalletOpenOffer[],
  baseCurrency: string,
  quoteCurrency: string
): ChartLimitOrder[] {
  const baseUpper = baseCurrency.trim().toUpperCase();
  const quoteUpper = quoteCurrency.trim().toUpperCase();
  if (!baseUpper || !quoteUpper || baseUpper === quoteUpper) return [];

  const result: ChartLimitOrder[] = [];
  for (const offer of offers) {
    const gets = parseDisplayAsset(offer.takerGetsDisplay);
    const pays = parseDisplayAsset(offer.takerPaysDisplay);
    if (!gets || !pays) continue;

    // Offer owner offers TakerGets and wants TakerPays.
    // Buying base: owner gives quote (TakerGets = quote), receives base (TakerPays = base).
    if (gets.currency === quoteUpper && pays.currency === baseUpper) {
      const price = gets.amount / pays.amount;
      if (Number.isFinite(price) && price > 0) {
        result.push({
          id: `wallet-offer-${offer.seq}`,
          side: 'buy',
          price,
          amount: pays.amount,
          seq: offer.seq,
          source: 'wallet',
        });
      }
    } else if (gets.currency === baseUpper && pays.currency === quoteUpper) {
      // Selling base: owner gives base (TakerGets = base), receives quote (TakerPays = quote).
      const price = pays.amount / gets.amount;
      if (Number.isFinite(price) && price > 0) {
        result.push({
          id: `wallet-offer-${offer.seq}`,
          side: 'sell',
          price,
          amount: gets.amount,
          seq: offer.seq,
          source: 'wallet',
        });
      }
    }
  }

  return result;
}

/**
 * Extracts normalized AMM reserves for a token/XRP pair from TokenOnLedgerReport.
 */
export function extractAmmSnapshotFromReport(
  report: TokenOnLedgerReport | null
): AmmPoolSnapshot | null {
  const amm = report?.amm;
  if (!amm) return null;

  const a1 = parseDisplayAsset(amm.asset1Amount);
  const a2 = parseDisplayAsset(amm.asset2Amount);

  let quoteReserve = 0;
  let baseReserve = 0;

  if (a1 && a2) {
    if (a1.currency === 'XRP') {
      quoteReserve = a1.amount;
      baseReserve = a2.amount;
    } else if (a2.currency === 'XRP') {
      quoteReserve = a2.amount;
      baseReserve = a1.amount;
    }
  } else if (
    typeof amm.asset1Numeric === 'number' &&
    typeof amm.asset2Numeric === 'number' &&
    amm.asset1Numeric > 0 &&
    amm.asset2Numeric > 0
  ) {
    if (amm.asset1Amount.toUpperCase().includes('XRP')) {
      quoteReserve = amm.asset1Numeric;
      baseReserve = amm.asset2Numeric;
    } else {
      baseReserve = amm.asset1Numeric;
      quoteReserve = amm.asset2Numeric;
    }
  }

  if (baseReserve <= 0 || quoteReserve <= 0) return null;

  return {
    baseReserve,
    quoteReserve,
    tradingFeeBps: Math.max(0, Math.min(1000, amm.tradingFeeBps ?? 0)),
  };
}

function classifySlippageSeverity(bps: number): SlippageSeverity {
  if (bps >= 500) return 'extreme';
  if (bps >= 150) return 'high';
  if (bps >= 50) return 'moderate';
  return 'low';
}

/**
 * Simulates combined XRPL CLOB + XLS-30 AMM hybrid pathfinding execution,
 * calculating effective rate, adverse price impact in bps, and CLOB vs AMM split.
 */
export function simulateClobAmmSlippage(input: ClobAmmSlippageInput): ClobAmmSlippageResult {
  const { side, baseSize, limitPrice, bids, asks, amm } = input;
  const requestedBaseSize = Number.isFinite(baseSize) && baseSize > 0 ? baseSize : 0;

  const cleanAsks = asks
    .filter((l) => Number.isFinite(l.price) && l.price > 0 && Number.isFinite(l.size) && l.size > 0)
    .slice()
    .sort((a, b) => a.price - b.price);

  const cleanBids = bids
    .filter((l) => Number.isFinite(l.price) && l.price > 0 && Number.isFinite(l.size) && l.size > 0)
    .slice()
    .sort((a, b) => b.price - a.price);

  const hasAmm = Boolean(
    amm &&
      Number.isFinite(amm.baseReserve) &&
      amm.baseReserve > 0 &&
      Number.isFinite(amm.quoteReserve) &&
      amm.quoteReserve > 0
  );
  const ammFeeBps = hasAmm ? Math.max(0, Math.min(1000, amm!.tradingFeeBps)) : 0;
  const feeFactor = 1 - ammFeeBps / 10_000;

  const ammSpot = hasAmm ? amm!.quoteReserve / amm!.baseReserve : null;
  const bestAsk = cleanAsks[0]?.price ?? null;
  const bestBid = cleanBids[0]?.price ?? null;

  let referencePrice =
    input.referenceMidPrice && Number.isFinite(input.referenceMidPrice) && input.referenceMidPrice > 0
      ? input.referenceMidPrice
      : 0;

  if (referencePrice <= 0) {
    if (bestBid !== null && bestAsk !== null) {
      referencePrice = (bestBid + bestAsk) / 2;
    } else if (ammSpot !== null) {
      referencePrice = ammSpot;
    } else if (side === 'buy' && bestAsk !== null) {
      referencePrice = bestAsk;
    } else if (side === 'sell' && bestBid !== null) {
      referencePrice = bestBid;
    } else if (limitPrice && limitPrice > 0) {
      referencePrice = limitPrice;
    }
  }

  if (requestedBaseSize <= 0) {
    return {
      ok: false,
      side,
      requestedBaseSize: 0,
      filledBaseSize: 0,
      unfilledBaseSize: 0,
      fillRatio: 0,
      referencePrice,
      effectivePrice: referencePrice,
      totalQuoteAmount: 0,
      priceImpactBps: 0,
      severity: 'low',
      clobBaseFilled: 0,
      ammBaseFilled: 0,
      clobSharePct: 0,
      ammSharePct: 0,
      routeLabel: 'No Size',
      ammFeeBps,
      warning: 'Enter a positive order size to preview slippage.',
    };
  }

  let remaining = requestedBaseSize;
  let clobBaseFilled = 0;
  let ammBaseFilled = 0;
  let totalQuote = 0;

  let poolBase = hasAmm ? amm!.baseReserve : 0;
  let poolQuote = hasAmm ? amm!.quoteReserve : 0;

  const hasValidLimit = typeof limitPrice === 'number' && Number.isFinite(limitPrice) && limitPrice > 0;

  if (side === 'buy') {
    let askIdx = 0;
    let guard = 0;

    while (remaining > EPSILON && guard < 256) {
      guard += 1;
      const nextAsk = askIdx < cleanAsks.length ? cleanAsks[askIdx] : null;
      const clobEligible = nextAsk !== null && (!hasValidLimit || nextAsk.price <= limitPrice!);

      const ammMarginalAsk =
        hasAmm && poolBase > EPSILON && feeFactor > EPSILON
          ? poolQuote / poolBase / feeFactor
          : Infinity;
      const ammEligible =
        Number.isFinite(ammMarginalAsk) &&
        poolBase > EPSILON &&
        (!hasValidLimit || ammMarginalAsk < limitPrice! - EPSILON);

      if (!clobEligible && !ammEligible) break;

      if (ammEligible && (!clobEligible || ammMarginalAsk < nextAsk!.price - EPSILON)) {
        // Buy from AMM until marginal price hits min(nextAsk.price, limitPrice) or remaining is filled
        let targetPrice = Infinity;
        if (clobEligible && nextAsk) targetPrice = Math.min(targetPrice, nextAsk.price);
        if (hasValidLimit) targetPrice = Math.min(targetPrice, limitPrice!);

        const k = poolBase * poolQuote;
        let maxDx = poolBase * 0.999; // cannot drain 100% of constant-product pool
        if (Number.isFinite(targetPrice) && targetPrice > ammMarginalAsk) {
          const xTarget = Math.sqrt(k / (feeFactor * targetPrice));
          maxDx = Math.max(0, Math.min(maxDx, poolBase - xTarget));
        }

        const dx = Math.min(remaining, maxDx);
        if (dx <= EPSILON) {
          if (!clobEligible) break;
          // Fall through to CLOB on next iteration if AMM step is negligible
          const fill = Math.min(remaining, nextAsk!.size);
          clobBaseFilled += fill;
          totalQuote += fill * nextAsk!.price;
          remaining -= fill;
          askIdx += 1;
          continue;
        }

        const newBase = poolBase - dx;
        const dyEffective = k / newBase - poolQuote;
        const dyPaid = dyEffective / feeFactor;
        poolBase = newBase;
        poolQuote += dyPaid;
        ammBaseFilled += dx;
        totalQuote += dyPaid;
        remaining -= dx;
      } else if (clobEligible && nextAsk) {
        const fill = Math.min(remaining, nextAsk.size);
        clobBaseFilled += fill;
        totalQuote += fill * nextAsk.price;
        remaining -= fill;
        askIdx += 1;
      } else {
        break;
      }
    }
  } else {
    let bidIdx = 0;
    let guard = 0;

    while (remaining > EPSILON && guard < 256) {
      guard += 1;
      const nextBid = bidIdx < cleanBids.length ? cleanBids[bidIdx] : null;
      const clobEligible = nextBid !== null && (!hasValidLimit || nextBid.price >= limitPrice!);

      const ammMarginalBid =
        hasAmm && poolBase > EPSILON && feeFactor > EPSILON
          ? (poolQuote / poolBase) * feeFactor
          : 0;
      const ammEligible =
        ammMarginalBid > EPSILON &&
        poolQuote > EPSILON &&
        (!hasValidLimit || ammMarginalBid > limitPrice! + EPSILON);

      if (!clobEligible && !ammEligible) break;

      if (ammEligible && (!clobEligible || ammMarginalBid > nextBid!.price + EPSILON)) {
        // Sell into AMM until marginal bid drops to max(nextBid.price, limitPrice) or remaining is filled
        let targetPrice = 0;
        if (clobEligible && nextBid) targetPrice = Math.max(targetPrice, nextBid.price);
        if (hasValidLimit) targetPrice = Math.max(targetPrice, limitPrice!);

        const k = poolBase * poolQuote;
        let maxDx = remaining;
        if (targetPrice > EPSILON && targetPrice < ammMarginalBid) {
          const xTarget = Math.sqrt((k * feeFactor) / targetPrice);
          maxDx = Math.max(0, xTarget - poolBase);
        }

        const dx = Math.min(remaining, maxDx);
        if (dx <= EPSILON) {
          if (!clobEligible) break;
          const fill = Math.min(remaining, nextBid!.size);
          clobBaseFilled += fill;
          totalQuote += fill * nextBid!.price;
          remaining -= fill;
          bidIdx += 1;
          continue;
        }

        const newBase = poolBase + dx;
        const dyGross = poolQuote - k / newBase;
        const dyReceived = dyGross * feeFactor;
        poolBase = newBase;
        poolQuote -= dyReceived;
        ammBaseFilled += dx;
        totalQuote += dyReceived;
        remaining -= dx;
      } else if (clobEligible && nextBid) {
        const fill = Math.min(remaining, nextBid.size);
        clobBaseFilled += fill;
        totalQuote += fill * nextBid.price;
        remaining -= fill;
        bidIdx += 1;
      } else {
        break;
      }
    }
  }

  const filledBaseSize = clobBaseFilled + ammBaseFilled;
  const unfilledBaseSize = Math.max(0, requestedBaseSize - filledBaseSize);
  const fillRatio = requestedBaseSize > 0 ? Math.min(1, filledBaseSize / requestedBaseSize) : 0;

  if (filledBaseSize <= EPSILON) {
    return {
      ok: false,
      side,
      requestedBaseSize,
      filledBaseSize: 0,
      unfilledBaseSize: requestedBaseSize,
      fillRatio: 0,
      referencePrice,
      effectivePrice: hasValidLimit ? limitPrice! : referencePrice,
      totalQuoteAmount: hasValidLimit ? requestedBaseSize * limitPrice! : 0,
      priceImpactBps: 0,
      severity: 'low',
      clobBaseFilled: 0,
      ammBaseFilled: 0,
      clobSharePct: 0,
      ammSharePct: 0,
      routeLabel: hasValidLimit ? 'Resting Limit Order' : 'No Liquidity',
      ammFeeBps,
      warning: hasValidLimit
        ? 'Limit price rests outside immediate book/AMM spread — will post as passive CLOB order.'
        : 'Insufficient CLOB/AMM liquidity on this pair.',
    };
  }

  const effectivePrice = totalQuote / filledBaseSize;
  let priceImpactBps = 0;
  if (referencePrice > EPSILON) {
    const adverseRatio =
      side === 'buy'
        ? (effectivePrice - referencePrice) / referencePrice
        : (referencePrice - effectivePrice) / referencePrice;
    priceImpactBps = Math.max(0, Number((adverseRatio * 10_000).toFixed(2)));
  }

  const clobSharePct = Number(((clobBaseFilled / filledBaseSize) * 100).toFixed(1));
  const ammSharePct = Number((100 - clobSharePct).toFixed(1));

  let routeLabel = 'CLOB Only';
  if (clobBaseFilled > EPSILON && ammBaseFilled > EPSILON) {
    routeLabel = 'Hybrid CLOB + AMM';
  } else if (ammBaseFilled > EPSILON) {
    routeLabel = 'AMM Only';
  }

  const severity = classifySlippageSeverity(priceImpactBps);
  let warning: string | undefined;
  if (unfilledBaseSize > requestedBaseSize * 0.01) {
    warning = `Partial immediate fill (${(fillRatio * 100).toFixed(0)}%); remainder rests on CLOB at limit.`;
  } else if (severity === 'extreme') {
    warning = `Extreme price impact (${priceImpactBps.toFixed(0)} bps). Consider splitting order or tightening limit.`;
  } else if (severity === 'high') {
    warning = `Elevated price impact (${priceImpactBps.toFixed(0)} bps) across CLOB + AMM liquidity.`;
  }

  return {
    ok: true,
    side,
    requestedBaseSize,
    filledBaseSize,
    unfilledBaseSize,
    fillRatio,
    referencePrice,
    effectivePrice,
    totalQuoteAmount: totalQuote,
    priceImpactBps,
    severity,
    clobBaseFilled,
    ammBaseFilled,
    clobSharePct,
    ammSharePct,
    routeLabel,
    ammFeeBps,
    warning,
  };
}

function formatXrplAmount(
  currency: string,
  value: number,
  issuer?: string
): string | { currency: string; issuer: string; value: string } {
  const cleanCurrency = currency.trim();
  const upper = cleanCurrency.toUpperCase();
  if (upper === 'XRP') {
    const drops = Math.max(1, Math.round(value * 1_000_000));
    return String(drops);
  }
  const cleanValue = Number(value.toPrecision(8)).toString();
  return {
    currency: cleanCurrency,
    issuer: issuer?.trim() || '<ISSUER_ADDRESS>',
    value: cleanValue,
  };
}

const OFFER_MODE_FLAGS: Record<OrderExecutionMode, number> = {
  limit: 0,
  passive: 0x00010000,
  ioc: 0x00020000,
  fok: 0x00040000,
};

/**
 * Builds an XRPL OfferCreate JSON payload ready for staging, clipboard copy, or RPC submission.
 */
export function buildOfferCreateDraftJson(input: OfferCreatePayloadInput): Record<string, unknown> {
  const safePrice = Number.isFinite(input.limitPrice) && input.limitPrice > 0 ? input.limitPrice : 0;
  const safeSize = Number.isFinite(input.baseSize) && input.baseSize > 0 ? input.baseSize : 0;
  const quoteTotal = safePrice * safeSize;

  const baseAmount = formatXrplAmount(input.baseCurrency, safeSize, input.baseIssuer);
  const quoteAmount = formatXrplAmount(input.quoteCurrency, quoteTotal, input.quoteIssuer);

  // XRPL convention:
  // Buy base = TakerGets is quote (what you pay), TakerPays is base (what you receive)
  // Sell base = TakerGets is base (what you sell), TakerPays is quote (what you receive)
  const tx: Record<string, unknown> = {
    TransactionType: 'OfferCreate',
    Account: input.account?.trim() || '<YOUR_XRPL_ADDRESS>',
    TakerGets: input.side === 'buy' ? quoteAmount : baseAmount,
    TakerPays: input.side === 'buy' ? baseAmount : quoteAmount,
  };

  const mode = input.orderMode ?? 'limit';
  const flags = OFFER_MODE_FLAGS[mode];
  if (flags > 0) {
    tx.Flags = flags;
  }

  return tx;
}

import { describe, expect, it } from 'vitest';
import {
  buildOfferCreateDraftJson,
  extractAmmSnapshotFromReport,
  extractWalletOrdersForPair,
  formatCompactOrderSize,
  mapOrdersToChartOverlays,
  priceToChartY,
  simulateClobAmmSlippage,
  snapChartYToLimitPrice,
  type ChartLimitOrder,
  type ChartPriceScale,
} from '../src/shared/dexOrderOverlayUtils';
import type { TokenOnLedgerReport, WalletOpenOffer } from '../src/shared/types';

const SAMPLE_SCALE: ChartPriceScale = {
  minPrice: 1.0,
  maxPrice: 3.0,
  padTop: 16,
  priceHeight: 200,
};

describe('v0.4.0-beta Pro DEX Chart Order Overlays & Click-to-Price', () => {
  it('maps prices to exact canvas Y coordinates and snaps clicks cleanly', () => {
    expect(priceToChartY(3.0, SAMPLE_SCALE)).toBeCloseTo(16, 6);
    expect(priceToChartY(2.0, SAMPLE_SCALE)).toBeCloseTo(116, 6);
    expect(priceToChartY(1.0, SAMPLE_SCALE)).toBeCloseTo(216, 6);

    // Midpoint click snaps cleanly to 2.0
    expect(snapChartYToLimitPrice(116, SAMPLE_SCALE)).toBeCloseTo(2.0, 6);
    // Out-of-bounds clicks clamp to [minPrice, maxPrice]
    expect(snapChartYToLimitPrice(-50, SAMPLE_SCALE)).toBeCloseTo(3.0, 6);
    expect(snapChartYToLimitPrice(500, SAMPLE_SCALE)).toBeCloseTo(1.0, 6);
  });

  it('snaps micro-priced XRPL token clicks without floating-point noise', () => {
    const microScale: ChartPriceScale = {
      minPrice: 0.0004,
      maxPrice: 0.0008,
      padTop: 16,
      priceHeight: 200,
    };
    const snapped = snapChartYToLimitPrice(116, microScale);
    expect(snapped).toBeCloseTo(0.0006, 7);
    expect(String(snapped).length).toBeLessThanOrEqual(8);
  });

  it('maps open wallet offers, CLOB levels, and draft limits with priority ordering and labels', () => {
    const orders: ChartLimitOrder[] = [
      { id: 'clob-1', side: 'buy', price: 1.5, amount: 2500, source: 'clob' },
      { id: 'clob-2', side: 'sell', price: 2.5, amount: 1200, source: 'clob' },
      { id: 'wallet-1', side: 'buy', price: 1.8, amount: 500, seq: 1042, source: 'wallet' },
      { id: 'wallet-out', side: 'sell', price: 4.2, amount: 100, seq: 1043, source: 'wallet' },
      { id: 'draft-1', side: 'sell', price: 2.25, amount: 750, source: 'draft' },
    ];

    const mapped = mapOrdersToChartOverlays(orders, SAMPLE_SCALE, {
      pricePrefix: '$',
      maxOverlays: 4,
    });

    // Draft and wallet orders are prioritized ahead of CLOB levels when truncating
    expect(mapped).toHaveLength(4);
    expect(mapped[0].order.source).toBe('draft');
    expect(mapped[0].label).toContain('DRAFT SELL');
    expect(mapped[0].label).toContain('750');
    expect(mapped[0].inRange).toBe(true);

    const walletIn = mapped.find((m) => m.order.seq === 1042);
    expect(walletIn).toBeDefined();
    expect(walletIn?.inRange).toBe(true);
    expect(walletIn?.label).toContain('OPEN BUY #1042');
    expect(walletIn?.y).toBeCloseTo(priceToChartY(1.8, SAMPLE_SCALE), 6);

    const walletOut = mapped.find((m) => m.order.seq === 1043);
    expect(walletOut?.inRange).toBe(false);
    expect(walletOut?.clampedY).toBe(SAMPLE_SCALE.padTop);
  });

  it('extracts wallet open offers for the active base/quote trading pair', () => {
    const offers: WalletOpenOffer[] = [
      // Owner gives 250 XRP and wants 1000 SOLO -> BUY SOLO at 0.25 XRP
      { seq: 501, flags: 0, takerGetsDisplay: '250 XRP', takerPaysDisplay: '1,000 SOLO' },
      // Owner gives 500 SOLO and wants 150 XRP -> SELL SOLO at 0.30 XRP
      { seq: 502, flags: 0, takerGetsDisplay: '500 SOLO', takerPaysDisplay: '150 XRP' },
      // Unrelated pair should be ignored
      { seq: 503, flags: 0, takerGetsDisplay: '100 RLUSD', takerPaysDisplay: '50 XRP' },
    ];

    const parsed = extractWalletOrdersForPair(offers, 'SOLO', 'XRP');
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ side: 'buy', price: 0.25, amount: 1000, seq: 501, source: 'wallet' });
    expect(parsed[1]).toMatchObject({ side: 'sell', price: 0.3, amount: 500, seq: 502, source: 'wallet' });
  });

  it('extracts normalized AMM reserves from TokenOnLedgerReport regardless of asset order', () => {
    const report = {
      currency: 'SOLO',
      currencyRaw: '534F4C4F00000000000000000000000000000000',
      issuer: 'rsoLo2S1kiGeCcn6hCUXVrCpGMWLrRrLZz',
      fetchedAt: Date.now(),
      xrpBalance: '1000',
      flags: {
        blackholed: false,
        disableMaster: false,
        globalFreeze: false,
        noFreeze: false,
        allowClawback: false,
        requireAuth: false,
        defaultRipple: true,
        depositAuth: false,
      },
      bids: [],
      asks: [],
      amm: {
        account: 'rAmmAccount111111111111111111111',
        asset1Amount: '50,000 XRP',
        asset2Amount: '200,000 SOLO',
        tradingFeeBps: 30,
        lpTokenSupply: '100000',
      },
    } as TokenOnLedgerReport;

    const amm = extractAmmSnapshotFromReport(report);
    expect(amm).toEqual({
      baseReserve: 200_000,
      quoteReserve: 50_000,
      tradingFeeBps: 30,
    });
    expect(extractAmmSnapshotFromReport(null)).toBeNull();
  });

  it('formats compact order sizes cleanly', () => {
    expect(formatCompactOrderSize(500)).toBe('500');
    expect(formatCompactOrderSize(2500)).toBe('2.5K');
    expect(formatCompactOrderSize(1_500_000)).toBe('1.50M');
  });
});

describe('v0.4.0-beta Combined CLOB + AMM Slippage Guard Simulation', () => {
  it('simulates pure CLOB multi-level buy execution with exact effective rate and bps impact', () => {
    const res = simulateClobAmmSlippage({
      side: 'buy',
      baseSize: 150,
      referenceMidPrice: 1.0,
      bids: [{ price: 0.99, size: 200 }],
      asks: [
        { price: 1.01, size: 100 },
        { price: 1.04, size: 100 },
      ],
      amm: null,
    });

    // 100 @ 1.01 + 50 @ 1.04 = 153 / 150 = 1.02 => +200 bps vs 1.00 mid
    expect(res.ok).toBe(true);
    expect(res.effectivePrice).toBeCloseTo(1.02, 6);
    expect(res.priceImpactBps).toBeCloseTo(200, 2);
    expect(res.clobSharePct).toBe(100);
    expect(res.ammSharePct).toBe(0);
    expect(res.routeLabel).toBe('CLOB Only');
    expect(res.severity).toBe('high');
  });

  it('simulates pure AMM sell execution with constant-product curve and trading fee', () => {
    const small = simulateClobAmmSlippage({
      side: 'sell',
      baseSize: 100,
      referenceMidPrice: 1.0,
      bids: [],
      asks: [],
      amm: { baseReserve: 10_000, quoteReserve: 10_000, tradingFeeBps: 30 },
    });

    const large = simulateClobAmmSlippage({
      side: 'sell',
      baseSize: 2_000,
      referenceMidPrice: 1.0,
      bids: [],
      asks: [],
      amm: { baseReserve: 10_000, quoteReserve: 10_000, tradingFeeBps: 30 },
    });

    expect(small.ok).toBe(true);
    expect(small.routeLabel).toBe('AMM Only');
    expect(small.ammSharePct).toBe(100);
    expect(small.priceImpactBps).toBeGreaterThan(30); // fee + curve impact
    expect(large.priceImpactBps).toBeGreaterThan(small.priceImpactBps);
    expect(large.severity).toBe('extreme');
  });

  it('splits execution across CLOB + AMM hybrid pathfinding for better effective price', () => {
    // AMM spot = 1.00 (marginal ask ~ 1.003 at 30 bps fee)
    // CLOB has 100 @ 1.01 and 500 @ 1.05
    // Buying 500 base should take some from AMM up to 1.01, then CLOB @ 1.01, then AMM up to 1.05!
    const hybrid = simulateClobAmmSlippage({
      side: 'buy',
      baseSize: 500,
      referenceMidPrice: 1.0,
      bids: [{ price: 0.99, size: 500 }],
      asks: [
        { price: 1.01, size: 100 },
        { price: 1.05, size: 500 },
      ],
      amm: { baseReserve: 10_000, quoteReserve: 10_000, tradingFeeBps: 30 },
    });

    const clobOnly = simulateClobAmmSlippage({
      side: 'buy',
      baseSize: 500,
      referenceMidPrice: 1.0,
      bids: [{ price: 0.99, size: 500 }],
      asks: [
        { price: 1.01, size: 100 },
        { price: 1.05, size: 500 },
      ],
      amm: null,
    });

    expect(hybrid.ok).toBe(true);
    expect(hybrid.routeLabel).toBe('Hybrid CLOB + AMM');
    expect(hybrid.clobSharePct).toBeGreaterThan(0);
    expect(hybrid.ammSharePct).toBeGreaterThan(0);
    expect(hybrid.clobSharePct + hybrid.ammSharePct).toBeCloseTo(100, 1);
    expect(hybrid.effectivePrice).toBeLessThan(clobOnly.effectivePrice);
    expect(hybrid.priceImpactBps).toBeLessThan(clobOnly.priceImpactBps);
  });

  it('respects limit price guard for resting and partial limit orders', () => {
    const resting = simulateClobAmmSlippage({
      side: 'buy',
      baseSize: 100,
      limitPrice: 0.95,
      referenceMidPrice: 1.0,
      bids: [{ price: 0.99, size: 100 }],
      asks: [{ price: 1.01, size: 100 }],
      amm: { baseReserve: 10_000, quoteReserve: 10_000, tradingFeeBps: 30 },
    });

    expect(resting.ok).toBe(false);
    expect(resting.routeLabel).toBe('Resting Limit Order');
    expect(resting.filledBaseSize).toBe(0);

    const partial = simulateClobAmmSlippage({
      side: 'sell',
      baseSize: 200,
      limitPrice: 0.98,
      referenceMidPrice: 1.0,
      bids: [
        { price: 0.99, size: 80 },
        { price: 0.95, size: 500 },
      ],
      asks: [],
      amm: null,
    });

    expect(partial.ok).toBe(true);
    expect(partial.filledBaseSize).toBeCloseTo(80, 6);
    expect(partial.unfilledBaseSize).toBeCloseTo(120, 6);
    expect(partial.fillRatio).toBeCloseTo(0.4, 6);
    expect(partial.warning).toContain('Partial immediate fill');
  });

  it('builds valid XRPL OfferCreate JSON payloads for buy/sell and execution flags', () => {
    const buyTx = buildOfferCreateDraftJson({
      account: 'rTestAccount111111111111111111111',
      side: 'buy',
      baseCurrency: 'SOLO',
      baseIssuer: 'rsoLo2S1kiGeCcn6hCUXVrCpGMWLrRrLZz',
      quoteCurrency: 'XRP',
      limitPrice: 0.25,
      baseSize: 1000,
      orderMode: 'passive',
    });

    expect(buyTx.TransactionType).toBe('OfferCreate');
    expect(buyTx.Account).toBe('rTestAccount111111111111111111111');
    // 1000 * 0.25 = 250 XRP = 250,000,000 drops
    expect(buyTx.TakerGets).toBe('250000000');
    expect(buyTx.TakerPays).toEqual({
      currency: 'SOLO',
      issuer: 'rsoLo2S1kiGeCcn6hCUXVrCpGMWLrRrLZz',
      value: '1000',
    });
    expect(buyTx.Flags).toBe(0x00010000);

    const sellTx = buildOfferCreateDraftJson({
      side: 'sell',
      baseCurrency: 'SOLO',
      baseIssuer: 'rsoLo2S1kiGeCcn6hCUXVrCpGMWLrRrLZz',
      quoteCurrency: 'XRP',
      limitPrice: 0.3,
      baseSize: 500,
      orderMode: 'limit',
    });

    expect(sellTx.TakerGets).toEqual({
      currency: 'SOLO',
      issuer: 'rsoLo2S1kiGeCcn6hCUXVrCpGMWLrRrLZz',
      value: '500',
    });
    expect(sellTx.TakerPays).toBe('150000000');
    expect(sellTx.Flags).toBeUndefined();
  });
});

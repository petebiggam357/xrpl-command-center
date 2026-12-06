import { describe, expect, it } from 'vitest';
import {
  buildEquityCurve,
  computeMultiWalletPortfolioValuation,
  computeSvgEquityGeometry,
  DEFAULT_ALERT_RULES,
  evaluateAllAlerts,
  evaluateAmendmentAlerts,
  evaluateDexFillAlerts,
  evaluateNodeHealthAlerts,
  evaluateWhaleAndWatchlistAlerts,
  isAmmLpToken,
  isValidXrplClassicAddress,
  triggerSafeDesktopNotification,
  type AlertRuleConfig,
  type WatchedAddressEntry,
} from '../src/shared/portfolioAlertsUtils';
import type {
  AmendmentVoteRecord,
  LiveTransaction,
  NodeOpsSnapshot,
  PortfolioSnapshotPoint,
  WalletAccountPublic,
  WalletPortfolioSnapshot,
  WalletTokenBalance,
} from '../src/shared/types';

function makeTx(overrides: Partial<LiveTransaction> = {}): LiveTransaction {
  return {
    id: 'tx-1',
    hash: 'ABCDEF1234567890',
    txType: 'Payment',
    category: 'payment',
    account: 'rSourceAccount11111111111111111111',
    destination: 'rDestAccount2222222222222222222222',
    amountDisplay: '500 XRP',
    amountXrpEstimate: 500,
    feeDrops: 12,
    validated: true,
    engineResult: 'tesSUCCESS',
    ledgerIndex: 92_000_000,
    timestamp: 1_760_000_000_000,
    isWhale: false,
    ...overrides,
  };
}

function makeToken(overrides: Partial<WalletTokenBalance> = {}): WalletTokenBalance {
  return {
    currency: 'RLUSD',
    currencyRaw: '524C555344000000000000000000000000000000',
    issuer: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
    balance: '100',
    limit: '10000',
    noRipple: false,
    authorized: false,
    freeze: false,
    ...overrides,
  };
}

describe('v0.4.0-beta Portfolio Valuation & Equity Curve Utils', () => {
  describe('isAmmLpToken', () => {
    it('detects 40-char XRPL AMM LP hex tokens starting with 03 and LP- prefixed codes', () => {
      expect(
        isAmmLpToken({
          currency: '039C9E12A4B5C6D7E8F90123456789ABCDEF0123',
          currencyRaw: '039C9E12A4B5C6D7E8F90123456789ABCDEF0123',
        })
      ).toBe(true);
      expect(isAmmLpToken({ currency: 'LP-XRP-RLUSD', currencyRaw: 'LP-XRP-RLUSD' })).toBe(true);
      expect(
        isAmmLpToken({
          currency: 'RLUSD',
          currencyRaw: '524C555344000000000000000000000000000000',
        })
      ).toBe(false);
    });
  });

  describe('computeMultiWalletPortfolioValuation', () => {
    it('aggregates active wallet XRP, locked reserves, escrows, IOUs, AMM LP, and secondary wallets', () => {
      const accounts: WalletAccountPublic[] = [
        {
          id: 'w1',
          label: 'Primary',
          address: 'rPrimaryWallet1111111111111111111',
          kind: 'custodial',
          createdAt: 1000,
        },
        {
          id: 'w2',
          label: 'Cold Vault',
          address: 'rColdWallet2222222222222222222222',
          kind: 'watch-only',
          createdAt: 2000,
        },
      ];

      const activePortfolio: WalletPortfolioSnapshot = {
        address: 'rPrimaryWallet1111111111111111111',
        funded: true,
        fetchedAt: 1_760_000_000_000,
        totalXrp: 100,
        totalXrpDisplay: '100',
        baseReserveXrp: 1,
        ownerReserveXrp: 0.6,
        spendableXrp: 98.4,
        sequence: 10,
        ownerCount: 3,
        flags: {
          blackholed: false,
          disableMaster: false,
          globalFreeze: false,
          noFreeze: false,
          allowClawback: false,
          requireAuth: false,
          defaultRipple: false,
          depositAuth: false,
        },
        tokens: [
          makeToken({ currency: 'RLUSD', balance: '200' }), // $200 IOU
          makeToken({
            currency: '03AABBCCDD00112233445566778899AABBCCDDEE',
            currencyRaw: '03AABBCCDD00112233445566778899AABBCCDDEE',
            balance: '50',
          }), // AMM LP: 50 * max(0.5, 2.0*0.5) = 50 * 1.0 = $50
        ],
        offers: [],
        escrows: [
          {
            index: 'esc-1',
            account: 'rPrimaryWallet1111111111111111111',
            destination: 'rColdWallet2222222222222222222222',
            amountXrp: '20',
          },
        ],
        checks: [],
        nfts: [],
        recentTransactions: [],
      };

      const valuation = computeMultiWalletPortfolioValuation({
        accounts,
        walletBalancesMap: {
          rPrimaryWallet1111111111111111111: 100,
          rColdWallet2222222222222222222222: 50, // 49 spendable + 1 base reserve
        },
        activePortfolio,
        xrpUsd: 2.0,
      });

      // Total XRP including 20 escrow = 100 + 50 + 20 = 170 XRP
      // Locked reserves = (1 + 0.6) + 20 (escrow) + 1 (cold base reserve) = 22.6 XRP
      // Spendable XRP = 170 - 22.6 = 147.4 XRP
      expect(valuation.walletCount).toBe(2);
      expect(valuation.totalXrp).toBe(170);
      expect(valuation.lockedReservesXrp).toBe(22.6);
      expect(valuation.escrowLockedXrp).toBe(20);
      expect(valuation.spendableXrp).toBe(147.4);
      expect(valuation.xrpValueUsd).toBe(340);
      expect(valuation.iouValueUsd).toBe(200);
      expect(valuation.iouTokenCount).toBe(1);
      expect(valuation.ammLpValueUsd).toBe(50);
      expect(valuation.ammLpTokenCount).toBe(1);
      expect(valuation.totalValueUsd).toBe(590);
      expect(valuation.categories.map((c) => c.id)).toEqual([
        'spendable-xrp',
        'locked-reserves',
        'ious',
        'amm-lp',
      ]);
      const sumPct = valuation.categories.reduce((acc, c) => acc + c.pct, 0);
      expect(sumPct).toBeGreaterThanOrEqual(99.5);
      expect(sumPct).toBeLessThanOrEqual(100.5);
    });

    it('handles empty / unfunded portfolios safely with zero NaN', () => {
      const val = computeMultiWalletPortfolioValuation({
        accounts: [],
        walletBalancesMap: {},
        activePortfolio: null,
        xrpUsd: null,
      });
      expect(val.walletCount).toBe(0);
      expect(val.totalValueUsd).toBe(0);
      expect(val.categories).toEqual([]);
    });
  });

  describe('buildEquityCurve & computeSvgEquityGeometry', () => {
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const hour = 60 * 60 * 1000;
    const day = 24 * hour;

    const snapshots: PortfolioSnapshotPoint[] = [
      { timestamp: now - 20 * day, totalXrp: 1000, totalUsd: 1800 },
      { timestamp: now - 5 * day, totalXrp: 1050, totalUsd: 2400 },
      { timestamp: now - 2 * day, totalXrp: 1020, totalUsd: 2100 },
      { timestamp: now - 12 * hour, totalXrp: 1100, totalUsd: 2200 },
      { timestamp: now - 4 * hour, totalXrp: 1150, totalUsd: 2500 },
    ];

    it('filters snapshots cleanly for 24h, 7d, and 30d timeframes and computes P&L & drawdown', () => {
      const c24 = buildEquityCurve(snapshots, '24h', 1200, 2640, { nowMs: now });
      expect(c24.hasHistoricalSnapshots).toBe(true);
      expect(c24.points.length).toBe(3); // 12h ago, 4h ago, now
      expect(c24.startUsd).toBe(2200);
      expect(c24.endUsd).toBe(2640);
      expect(c24.deltaUsd).toBe(440);
      expect(c24.deltaPct).toBe(20);
      expect(c24.maxDrawdownPct).toBe(0);

      const c7d = buildEquityCurve(snapshots, '7d', 1200, 2640, { nowMs: now });
      expect(c7d.points.length).toBe(5); // 5d, 2d, 12h, 4h, now
      expect(c7d.startUsd).toBe(2400);
      expect(c7d.endUsd).toBe(2640);
      // Drawdown from 2400 -> 2100 = 12.5%
      expect(c7d.maxDrawdownPct).toBe(12.5);

      const c30d = buildEquityCurve(snapshots, '30d', 1200, 2640, { nowMs: now });
      expect(c30d.points.length).toBe(6);
      expect(c30d.startUsd).toBe(1800);
      expect(c30d.deltaUsd).toBe(840);
    });

    it('synthesizes a 24h baseline using change24hPct when no historical snapshots exist', () => {
      const c = buildEquityCurve([], '24h', 500, 1100, { nowMs: now, change24hPct: 10 });
      expect(c.hasHistoricalSnapshots).toBe(false);
      expect(c.points.length).toBe(2);
      expect(c.startUsd).toBe(1000);
      expect(c.endUsd).toBe(1100);
      expect(c.deltaUsd).toBe(100);
      expect(c.deltaPct).toBe(10);
    });

    it('computes valid SVG polyline and area path geometry', () => {
      const c = buildEquityCurve(snapshots, '7d', 1200, 2640, { nowMs: now });
      const geom = computeSvgEquityGeometry(c.points, 600, 160, 14, 16);
      expect(geom.coords.length).toBe(c.points.length);
      expect(geom.polylinePoints.split(' ').length).toBe(c.points.length);
      expect(geom.areaPath.startsWith('M ')).toBe(true);
      expect(geom.areaPath.endsWith(' Z')).toBe(true);
      expect(geom.minVal).toBe(2100);
      expect(geom.maxVal).toBe(2640);
    });
  });
});

describe('v0.4.0-beta Real-Time Alert Rule Evaluators', () => {
  const rules: AlertRuleConfig = { ...DEFAULT_ALERT_RULES };
  const watched: WatchedAddressEntry[] = [
    {
      id: 'w-treasury',
      label: 'Treasury Hot',
      address: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
      minXrpAlert: 5_000,
      notifyDesktop: true,
      createdAt: 1000,
    },
  ];

  it('validates classic XRPL r-addresses', () => {
    expect(isValidXrplClassicAddress('rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De')).toBe(true);
    expect(isValidXrplClassicAddress('rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh')).toBe(true);
    expect(isValidXrplClassicAddress('not-an-address')).toBe(false);
    expect(isValidXrplClassicAddress('r0OIlInvalidChars123456789012345')).toBe(false);
  });

  it('triggers whale alerts above threshold and watchlist hits above minXrpAlert', () => {
    const txs: LiveTransaction[] = [
      makeTx({ id: '1', hash: 'H1', amountXrpEstimate: 250_000, amountDisplay: '250,000 XRP' }),
      makeTx({ id: '2', hash: 'H2', amountXrpEstimate: 600_000, amountDisplay: '600,000 XRP' }),
      makeTx({
        id: '3',
        hash: 'H3',
        account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
        amountXrpEstimate: 10_000,
        amountDisplay: '10,000 XRP',
      }),
      makeTx({
        id: '4',
        hash: 'H4',
        account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
        amountXrpEstimate: 500, // below minXrpAlert (5000)
        amountDisplay: '500 XRP',
      }),
    ];

    const hits = evaluateWhaleAndWatchlistAlerts(txs, rules, watched);
    expect(hits.length).toBe(3);
    expect(hits.find((h) => h.id === 'whale:H1')?.severity).toBe('warning');
    expect(hits.find((h) => h.id === 'whale:H2')?.severity).toBe('critical');
    expect(hits.find((h) => h.id === 'watch:w-treasury:H3')?.category).toBe('watchlist');
  });

  it('triggers amendment radar for non-enabled amendments >= 80% voting', () => {
    const amendments: AmendmentVoteRecord[] = [
      {
        id: 'am-1',
        name: 'fixAMMv1_3',
        enabled: false,
        supported: true,
        count: 29,
        threshold: 28,
        percent: 82.9,
      },
      {
        id: 'am-2',
        name: 'AlreadyEnabled',
        enabled: true,
        supported: true,
        count: 35,
        threshold: 28,
        percent: 100,
      },
      {
        id: 'am-3',
        name: 'EarlyProposal',
        enabled: false,
        supported: true,
        count: 14,
        threshold: 28,
        percent: 40,
      },
    ];

    const hits = evaluateAmendmentAlerts(amendments, rules, 1_760_000_000_000);
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe('amendment:am-1');
    expect(hits[0].category).toBe('amendment');
    expect(hits[0].severity).toBe('warning');
  });

  it('triggers local xrpld node peer drop, amendment_blocked, and desync alerts', () => {
    const unhealthyNode: NodeOpsSnapshot = {
      connected: true,
      endpoint: 'http://127.0.0.1:5005',
      checkedAt: 1_760_000_000_000,
      peersCount: 1,
      serverState: 'syncing',
      amendmentBlocked: true,
      peers: [],
      amendments: [],
      adminAvailable: true,
    };

    const hits = evaluateNodeHealthAlerts(unhealthyNode, rules);
    expect(hits.length).toBe(3);
    expect(hits.some((h) => h.id.startsWith('node:amendment_blocked:') && h.severity === 'critical')).toBe(true);
    expect(hits.some((h) => h.id.startsWith('node:peer_drop:'))).toBe(true);
    expect(hits.some((h) => h.id.startsWith('node:desync:'))).toBe(true);

    // Healthy node should produce zero alerts
    const healthyNode: NodeOpsSnapshot = {
      ...unhealthyNode,
      peersCount: 18,
      serverState: 'full',
      amendmentBlocked: false,
    };
    expect(evaluateNodeHealthAlerts(healthyNode, rules)).toEqual([]);
  });

  it('triggers DEX order fill alerts for validated OfferCreate txs on tracked addresses', () => {
    const tracked = ['rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De'];
    const txs: LiveTransaction[] = [
      makeTx({
        id: 'dex-1',
        hash: 'HDEX1',
        txType: 'OfferCreate',
        category: 'dex',
        account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
        currency: 'RLUSD',
        amountDisplay: '1,250 RLUSD',
        validated: true,
        engineResult: 'tesSUCCESS',
      }),
      makeTx({
        id: 'dex-2',
        hash: 'HDEX2',
        txType: 'OfferCreate',
        category: 'dex',
        account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
        validated: true,
        engineResult: 'tecUNFUNDED_OFFER', // failed, should ignore
      }),
      makeTx({
        id: 'dex-3',
        hash: 'HDEX3',
        txType: 'OfferCancel',
        category: 'dex',
        account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
        validated: true,
        engineResult: 'tesSUCCESS',
      }),
    ];

    const hits = evaluateDexFillAlerts(txs, tracked, rules);
    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe('dexfill:HDEX1');
    expect(hits[0].category).toBe('dex');
  });

  it('combines, deduplicates, and sorts all alerts newest-first in evaluateAllAlerts', () => {
    const combined = evaluateAllAlerts({
      rules,
      transactions: [
        makeTx({
          id: 't1',
          hash: 'H_WHALE',
          amountXrpEstimate: 200_000,
          timestamp: 1_760_000_001_000,
        }),
        makeTx({
          id: 't2',
          hash: 'H_DEX',
          txType: 'OfferCreate',
          category: 'dex',
          account: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De',
          amountXrpEstimate: 20,
          timestamp: 1_760_000_005_000,
        }),
      ],
      amendments: [
        {
          id: 'am-quorum',
          name: 'SingleAssetVault',
          enabled: false,
          supported: true,
          count: 32,
          threshold: 28,
          percent: 91.4,
        },
      ],
      nodeSnapshot: {
        connected: true,
        endpoint: 'http://127.0.0.1:5005',
        checkedAt: 1_760_000_003_000,
        peersCount: 2,
        serverState: 'full',
        amendmentBlocked: false,
        peers: [],
        amendments: [],
        adminAvailable: true,
      },
      watchedAddresses: watched,
      nowMs: 1_760_000_010_000,
    });

    expect(combined.length).toBe(4);
    expect(combined[0].id).toBe('amendment:am-quorum'); // timestamp 10_000
    expect(combined[1].id).toBe('dexfill:H_DEX'); // timestamp 5_000
    expect(combined[2].id).toContain('node:peer_drop:'); // timestamp 3_000
    expect(combined[3].id).toBe('whale:H_WHALE'); // timestamp 1_000
  });

  it('safely falls back when Notification API is unavailable in headless/node test environments', async () => {
    const res = await triggerSafeDesktopNotification({
      title: 'Test',
      body: 'Safe fallback check',
    });
    expect(res.channel).toBe('fallback');
    expect(res.delivered).toBe(false);
    expect(res.note.length).toBeGreaterThan(0);
  });
});

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bell,
  BellRing,
  Eye,
  Plus,
  Radio,
  ServerCrash,
  ShieldAlert,
  Trash2,
  Waves,
  Zap,
} from 'lucide-react';
import {
  evaluateAllAlerts,
  isValidXrplClassicAddress,
  loadAlertRulesConfig,
  loadWatchedAddresses,
  saveAlertRulesConfig,
  saveWatchedAddresses,
  triggerSafeDesktopNotification,
  type AlertCategory,
  type AlertRuleConfig,
  type AlertSeverity,
  type TriggeredAlertItem,
  type WatchedAddressEntry,
} from '../shared/portfolioAlertsUtils';
import { shortenAddress } from '../shared/xrplCodec';
import { useCommandStore } from '../store/useCommandStore';

const SEVERITY_STYLES: Record<AlertSeverity, string> = {
  critical: 'bg-rose-500/15 border-rose-400/45 text-rose-200',
  warning: 'bg-amber-500/15 border-amber-400/45 text-amber-200',
  info: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
};

const CATEGORY_LABEL: Record<AlertCategory, string> = {
  whale: 'WHALE',
  amendment: 'AMENDMENT',
  node: 'XRPLD NODE',
  dex: 'DEX FILL',
  watchlist: 'WATCHLIST',
  test: 'TEST',
};

export const AlertsWatchlistPanel: React.FC = () => {
  const transactions = useCommandStore((s) => s.transactions);
  const amendments = useCommandStore((s) => s.amendments);
  const nodeSnapshot = useCommandStore((s) => s.nodeSnapshot);
  const vaultStatus = useCommandStore((s) => s.vaultStatus);
  const storeAlerts = useCommandStore((s) => s.alerts);
  const setWhaleThresholdXrp = useCommandStore((s) => s.setWhaleThresholdXrp);
  const inspectQuery = useCommandStore((s) => s.inspectQuery);

  const [rules, setRules] = useState<AlertRuleConfig>(() => loadAlertRulesConfig());
  const [watchedAddresses, setWatchedAddresses] = useState<WatchedAddressEntry[]>(() =>
    loadWatchedAddresses()
  );
  const [customAlerts, setCustomAlerts] = useState<TriggeredAlertItem[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const [testNote, setTestNote] = useState<string | null>(null);
  const [testingNotify, setTestingNotify] = useState(false);

  // Add-watched-address form state
  const [labelInput, setLabelInput] = useState('');
  const [addressInput, setAddressInput] = useState('');
  const [minXrpInput, setMinXrpInput] = useState('1000');
  const [notifyDesktopInput, setNotifyDesktopInput] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    saveAlertRulesConfig(rules);
  }, [rules]);

  useEffect(() => {
    saveWatchedAddresses(watchedAddresses);
  }, [watchedAddresses]);

  const ownedAddresses = useMemo(
    () => (vaultStatus.unlocked ? vaultStatus.accounts.map((a) => a.address) : []),
    [vaultStatus.unlocked, vaultStatus.accounts]
  );

  const evaluatedAlerts = useMemo(
    () =>
      evaluateAllAlerts({
        rules,
        transactions,
        amendments,
        nodeSnapshot,
        watchedAddresses,
        ownedAddresses,
      }),
    [rules, transactions, amendments, nodeSnapshot, watchedAddresses, ownedAddresses]
  );

  const feedItems = useMemo(() => {
    const map = new Map<string, TriggeredAlertItem>();
    for (const item of customAlerts) {
      if (!dismissedIds.has(item.id)) map.set(item.id, item);
    }
    for (const item of evaluatedAlerts) {
      if (!dismissedIds.has(item.id) && !map.has(item.id)) map.set(item.id, item);
    }
    for (const sa of storeAlerts) {
      const id = `store:${sa.id}`;
      if (!dismissedIds.has(id) && !map.has(id)) {
        map.set(id, {
          id,
          category: 'watchlist',
          severity: 'info',
          title: sa.title,
          detail: sa.detail,
          timestamp: sa.timestamp,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 30);
  }, [customAlerts, evaluatedAlerts, storeAlerts, dismissedIds]);

  const updateRules = (patch: Partial<AlertRuleConfig>) => {
    setRules((prev) => {
      const next = { ...prev, ...patch };
      if (typeof patch.whaleThresholdXrp === 'number' && Number.isFinite(patch.whaleThresholdXrp)) {
        setWhaleThresholdXrp(Math.max(100, patch.whaleThresholdXrp));
      }
      return next;
    });
  };

  const handleAddWatchedAddress = (e: React.FormEvent) => {
    e.preventDefault();
    const addr = addressInput.trim();
    const label = labelInput.trim() || `Watched ${shortenAddress(addr, 6, 4)}`;
    if (!isValidXrplClassicAddress(addr)) {
      setFormError('Enter a valid XRPL classic r-address (e.g. rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De).');
      return;
    }
    if (watchedAddresses.some((w) => w.address === addr)) {
      setFormError('This address is already in your watchlist.');
      return;
    }
    const minXrp = Math.max(0, Number(minXrpInput) || 0);
    const nextEntry: WatchedAddressEntry = {
      id: `watch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      address: addr,
      minXrpAlert: minXrp,
      notifyDesktop: notifyDesktopInput,
      createdAt: Date.now(),
    };
    setWatchedAddresses((prev) => [nextEntry, ...prev]);
    setLabelInput('');
    setAddressInput('');
    setFormError(null);
  };

  const handleRemoveWatchedAddress = (id: string) => {
    setWatchedAddresses((prev) => prev.filter((w) => w.id !== id));
  };

  const handleTestAlert = async () => {
    setTestingNotify(true);
    setTestNote(null);
    const now = Date.now();
    const payload = {
      title: 'XRPL Command Center • Test Alert',
      body: `Real-time alert pipeline verified (Whale ≥ ${rules.whaleThresholdXrp.toLocaleString()} XRP, Amendments ≥ ${rules.amendmentThresholdPct}%, Min Peers: ${rules.minPeerCount}).`,
    };
    const res = await triggerSafeDesktopNotification(payload);
    setTestNote(res.note);
    setCustomAlerts((prev) =>
      [
        {
          id: `test-${now}`,
          category: 'test' as const,
          severity: 'info' as const,
          title: payload.title,
          detail: `${payload.body} [${res.channel}]`,
          timestamp: now,
        },
        ...prev,
      ].slice(0, 15)
    );
    setTestingNotify(false);
  };

  const handleClearFeed = () => {
    const next = new Set(dismissedIds);
    for (const item of feedItems) {
      next.add(item.id);
    }
    setDismissedIds(next);
    setCustomAlerts([]);
  };

  const renderCategoryIcon = (category: AlertCategory) => {
    switch (category) {
      case 'whale':
        return <Waves className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
      case 'amendment':
        return <Radio className="w-3.5 h-3.5 text-violet-300 shrink-0" />;
      case 'node':
        return <ServerCrash className="w-3.5 h-3.5 text-rose-300 shrink-0" />;
      case 'dex':
        return <Zap className="w-3.5 h-3.5 text-emerald-300 shrink-0" />;
      case 'watchlist':
        return <Eye className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
      default:
        return <Bell className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
    }
  };

  return (
    <div className="hud-panel rounded-xl p-4 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-cyan-300">
            Real-Time Alerts &amp; Address Watchlist
          </h3>
          <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-slate-400 tabular-nums">
            {feedItems.length} active
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono">
          <button
            type="button"
            disabled={testingNotify}
            onClick={() => void handleTestAlert()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[11px] text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-50"
          >
            <Bell className="w-3.5 h-3.5" />
            {testingNotify ? 'Sending…' : 'Test Alert'}
          </button>
          {feedItems.length > 0 && (
            <button
              type="button"
              onClick={handleClearFeed}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] text-slate-400 hover:text-white"
            >
              Clear Feed
            </button>
          )}
        </div>
      </div>

      {testNote && (
        <div className="px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-400/35 text-[11px] font-mono text-cyan-200 flex items-center justify-between gap-2">
          <span>{testNote}</span>
          <button
            type="button"
            onClick={() => setTestNote(null)}
            className="text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main 12-Col Grid: Rules & Watchlist (Left 6) | Live Alerts Feed (Right 6) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Alert Rule Toggles & Thresholds + Watched Addresses */}
        <div className="lg:col-span-6 space-y-3.5">
          <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3 space-y-2.5 font-mono text-xs">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              Alert Rule Triggers &amp; Thresholds
            </div>

            {/* Whale Move Threshold */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.whaleEnabled}
                  onChange={(e) => updateRules({ whaleEnabled: e.target.checked })}
                />
                <span>Whale Move Radar</span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">&ge;</span>
                <input
                  type="number"
                  min={100}
                  step={1000}
                  value={rules.whaleThresholdXrp}
                  onChange={(e) =>
                    updateRules({ whaleThresholdXrp: Math.max(100, Number(e.target.value) || 100) })
                  }
                  className="w-24 rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-[11px] text-white tabular-nums text-right"
                />
                <span className="text-[10px] text-slate-400">XRP</span>
              </div>
            </div>

            {/* XRPL Amendment >=80% Voting Radar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.amendmentRadarEnabled}
                  onChange={(e) => updateRules({ amendmentRadarEnabled: e.target.checked })}
                />
                <span>Amendment Voting Quorum</span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">&ge;</span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  step={1}
                  value={rules.amendmentThresholdPct}
                  onChange={(e) =>
                    updateRules({
                      amendmentThresholdPct: Math.max(
                        50,
                        Math.min(100, Number(e.target.value) || 80)
                      ),
                    })
                  }
                  className="w-16 rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-[11px] text-white tabular-nums text-right"
                />
                <span className="text-[10px] text-slate-400">%</span>
              </div>
            </div>

            {/* Local xrpld Node Peer Drop & Amendment Blocked */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800">
              <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.nodePeerDropEnabled}
                  onChange={(e) => updateRules({ nodePeerDropEnabled: e.target.checked })}
                />
                <span>Local xrpld Peer Drop</span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">&lt;</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={rules.minPeerCount}
                  onChange={(e) =>
                    updateRules({
                      minPeerCount: Math.max(1, Math.min(50, Number(e.target.value) || 3)),
                    })
                  }
                  className="w-16 rounded bg-slate-950 border border-slate-700 px-2 py-0.5 text-[11px] text-white tabular-nums text-right"
                />
                <span className="text-[10px] text-slate-400">peers</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.nodeAmendmentBlockedEnabled}
                  onChange={(e) => updateRules({ nodeAmendmentBlockedEnabled: e.target.checked })}
                />
                <span className="text-[11px]">amendment_blocked Guard</span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-slate-900/70 border border-slate-800 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.dexFillEnabled}
                  onChange={(e) => updateRules({ dexFillEnabled: e.target.checked })}
                />
                <span className="text-[11px]">DEX Order Fill Alerts</span>
              </label>
            </div>
          </div>

          {/* Watched Addresses List (Persisted to localStorage) */}
          <div className="rounded-xl bg-slate-950/80 border border-slate-800/90 p-3 space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-cyan-400" />
                Watched XRPL Addresses ({watchedAddresses.length})
              </div>
              <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rules.watchedAddressesEnabled}
                  onChange={(e) => updateRules({ watchedAddressesEnabled: e.target.checked })}
                />
                Active
              </label>
            </div>

            <form onSubmit={handleAddWatchedAddress} className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Label (e.g. Treasury)"
                  className="sm:col-span-4 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white"
                />
                <input
                  type="text"
                  value={addressInput}
                  onChange={(e) => {
                    setAddressInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="r-Address (r...)"
                  className="sm:col-span-5 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-[11px] text-white"
                />
                <input
                  type="number"
                  min={0}
                  value={minXrpInput}
                  onChange={(e) => setMinXrpInput(e.target.value)}
                  placeholder="Min XRP"
                  title="Minimum XRP amount to trigger alert"
                  className="sm:col-span-3 rounded-lg bg-slate-900 border border-slate-700 px-2 py-1.5 text-[11px] text-white tabular-nums"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[10px] text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyDesktopInput}
                    onChange={(e) => setNotifyDesktopInput(e.target.checked)}
                  />
                  OS Notification
                </label>
                <button
                  type="submit"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-[11px] text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Plus className="w-3 h-3" />
                  Watch Address
                </button>
              </div>
              {formError && <div className="text-[10px] text-rose-300">{formError}</div>}
            </form>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {watchedAddresses.length === 0 ? (
                <div className="text-[11px] text-slate-500 py-2 text-center">
                  No watched addresses yet. Add any XRPL r-address above.
                </div>
              ) : (
                watchedAddresses.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/75 border border-slate-800/90"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-white font-semibold truncate">
                        {entry.label}
                      </div>
                      <button
                        type="button"
                        onClick={() => void inspectQuery(entry.address)}
                        className="text-[10px] text-cyan-300 hover:underline truncate block"
                        title={`Inspect ${entry.address}`}
                      >
                        {shortenAddress(entry.address, 8, 6)} • &ge;{entry.minXrpAlert.toLocaleString()} XRP
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveWatchedAddress(entry.id)}
                      className="p-1 rounded text-slate-500 hover:text-rose-300 hover:bg-rose-500/10"
                      title="Remove from watchlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Recent Triggered Alerts Feed */}
        <div className="lg:col-span-6 rounded-xl bg-slate-950/80 border border-slate-800/90 p-3 flex flex-col font-mono">
          <div className="flex items-center justify-between mb-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              Recent Triggered Alerts Feed
            </div>
            <span className="text-[10px] text-slate-500">
              Live stream + node + amendments
            </span>
          </div>

          {feedItems.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center space-y-2">
              <AlertTriangle className="w-5 h-5 text-slate-600" />
              <div className="text-xs text-slate-400">No alerts triggered yet</div>
              <div className="text-[11px] text-slate-500 max-w-xs font-sans">
                Monitoring live whale transfers, &ge;{rules.amendmentThresholdPct}% XRPL amendment votes,
                local node peers, DEX fills, and your watched addresses. Click <strong>Test Alert</strong> to verify notifications.
              </div>
            </div>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {feedItems.map((alert) => (
                <div
                  key={alert.id}
                  onClick={() => {
                    if (alert.txHash) void inspectQuery(alert.txHash);
                    else if (alert.address) void inspectQuery(alert.address);
                  }}
                  className={`p-2.5 rounded-lg border transition-colors ${
                    alert.txHash || alert.address ? 'cursor-pointer hover:brightness-110' : ''
                  } ${SEVERITY_STYLES[alert.severity]}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {renderCategoryIcon(alert.category)}
                      <span className="text-[11px] font-semibold truncate">{alert.title}</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-slate-950/70 text-[9px] uppercase shrink-0">
                      {CATEGORY_LABEL[alert.category]}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-300/90 mt-1 break-words leading-relaxed">
                    {alert.detail}
                  </div>
                  <div className="text-[9px] text-slate-400 mt-1 flex items-center justify-between">
                    <span>{new Date(alert.timestamp).toLocaleTimeString()}</span>
                    {alert.txHash && (
                      <span className="text-cyan-300">Inspect tx {shortenAddress(alert.txHash, 6, 4)} →</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

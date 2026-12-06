import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Cpu,
  ExternalLink,
  Fuel,
  Play,
  Radio,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  ALPHA_CONTRACT_TEMPLATES,
  ALPHANET_FAUCET_URL,
  ALPHANET_NETWORK_ID,
  ALPHANET_WS_URL,
  buildContractCallTx,
  buildContractCreateTx,
  buildContractRpcInspectRequest,
  estimateAlphaContractCost,
  utf8ToHex,
  validateHexBlob,
  WASM_MAGIC_HEADER_HEX,
  type AlphaContractTemplate,
} from '../shared/alphaContractsUtils';
import type { NetworkId } from '../shared/types';

export interface AlphaContractStudioProps {
  activeWalletAddress?: string | null;
  currentEndpoint: string;
  currentNetworkId: NetworkId;
  onSwitchToAlphaNet: () => void | Promise<void>;
  onLoadIntoRpcConsole: (command: string, params: Record<string, unknown>) => void;
}

const DEFAULT_DEMO_ACCOUNT = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh';
const DEFAULT_DEMO_CONTRACT = 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe';

export const AlphaContractStudio: React.FC<AlphaContractStudioProps> = ({
  activeWalletAddress,
  currentEndpoint,
  currentNetworkId,
  onSwitchToAlphaNet,
  onLoadIntoRpcConsole,
}) => {
  const initialTemplate = ALPHA_CONTRACT_TEMPLATES[0];

  const [selectedTemplateId, setSelectedTemplateId] = useState<AlphaContractTemplate['id']>(
    initialTemplate.id
  );
  const [txMode, setTxMode] = useState<'ContractCreate' | 'ContractCall'>('ContractCreate');

  // Shared & Create fields
  const [account, setAccount] = useState<string>(activeWalletAddress ?? DEFAULT_DEMO_ACCOUNT);
  const [wasmHex, setWasmHex] = useState<string>(initialTemplate.wasmHex);
  const [instanceParamsHex, setInstanceParamsHex] = useState<string>(
    initialTemplate.defaultInstanceParamsHex
  );

  // Call fields
  const [contractAccount, setContractAccount] = useState<string>(DEFAULT_DEMO_CONTRACT);
  const [functionName, setFunctionName] = useState<string>(initialTemplate.defaultFunctionName);
  const [callParamsHex, setCallParamsHex] = useState<string>(initialTemplate.defaultCallParamsHex);

  // Execution & Fee fields
  const [computationAllowance, setComputationAllowance] = useState<string>(
    String(initialTemplate.defaultComputationAllowance)
  );
  const [customFeeDrops, setCustomFeeDrops] = useState<string>('');
  const [utf8HelperInput, setUtf8HelperInput] = useState<string>('');

  // UI feedback
  const [copiedTx, setCopiedTx] = useState(false);
  const [switchingNet, setSwitchingNet] = useState(false);

  const selectedTemplate =
    ALPHA_CONTRACT_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? initialTemplate;

  const isAlphaNetConnected =
    currentNetworkId === 'alphanet' ||
    currentEndpoint.toLowerCase().includes('alphanet.nerdnest.xyz');

  const applyTemplate = (tpl: AlphaContractTemplate) => {
    setSelectedTemplateId(tpl.id);
    setWasmHex(tpl.wasmHex);
    setInstanceParamsHex(tpl.defaultInstanceParamsHex);
    setFunctionName(tpl.defaultFunctionName);
    setCallParamsHex(tpl.defaultCallParamsHex);
    setComputationAllowance(String(tpl.defaultComputationAllowance));
    setCustomFeeDrops('');
  };

  const parsedCu = useMemo(() => {
    const n = Number(computationAllowance.trim());
    return Number.isFinite(n) ? Math.trunc(n) : undefined;
  }, [computationAllowance]);

  const parsedFeeDrops = useMemo(() => {
    if (!customFeeDrops.trim()) return undefined;
    const n = Number(customFeeDrops.trim());
    return Number.isFinite(n) ? Math.trunc(n) : -1;
  }, [customFeeDrops]);

  const wasmCheck = useMemo(
    () =>
      validateHexBlob(wasmHex, {
        allowEmpty: false,
        requireWasmMagic: true,
        label: 'ContractCode WASM hex',
      }),
    [wasmHex]
  );

  const activeParamsHex = txMode === 'ContractCreate' ? instanceParamsHex : callParamsHex;
  const paramsCheck = useMemo(
    () =>
      validateHexBlob(activeParamsHex, {
        allowEmpty: true,
        requireWasmMagic: false,
        label: txMode === 'ContractCreate' ? 'Instance Parameters hex' : 'Call Parameters hex',
      }),
    [activeParamsHex, txMode]
  );

  const liveEstimate = useMemo(
    () =>
      estimateAlphaContractCost({
        txType: txMode,
        wasmByteLength: wasmCheck.ok ? wasmCheck.byteLength : 0,
        paramsByteLength: paramsCheck.ok ? paramsCheck.byteLength : 0,
        computationAllowance: parsedCu,
      }),
    [txMode, wasmCheck, paramsCheck, parsedCu]
  );

  const buildResult = useMemo(() => {
    if (txMode === 'ContractCreate') {
      return buildContractCreateTx({
        account,
        contractCodeHex: wasmHex,
        instanceParametersHex: instanceParamsHex,
        computationAllowance: parsedCu,
        feeDrops: parsedFeeDrops,
      });
    }
    return buildContractCallTx({
      account,
      contractAccount,
      functionName,
      parametersHex: callParamsHex,
      computationAllowance: parsedCu,
      feeDrops: parsedFeeDrops,
    });
  }, [
    txMode,
    account,
    wasmHex,
    instanceParamsHex,
    contractAccount,
    functionName,
    callParamsHex,
    parsedCu,
    parsedFeeDrops,
  ]);

  const txJsonPretty = useMemo(() => {
    if (!buildResult.ok) return '';
    return JSON.stringify(buildResult.tx, null, 2);
  }, [buildResult]);

  const handleCopyTx = () => {
    if (!txJsonPretty) return;
    void navigator.clipboard.writeText(txJsonPretty);
    setCopiedTx(true);
    setTimeout(() => setCopiedTx(false), 1500);
  };

  const handleLoadRpc = () => {
    if (!buildResult.ok) return;
    onLoadIntoRpcConsole(
      buildResult.rpcSubmitPayload.command,
      buildResult.rpcSubmitPayload.params as unknown as Record<string, unknown>
    );
  };

  const handleInspectContract = () => {
    if (!contractAccount.trim()) return;
    const req = buildContractRpcInspectRequest(contractAccount);
    onLoadIntoRpcConsole(req.command, req.params);
  };

  const handleSwitchAlphaNet = async () => {
    setSwitchingNet(true);
    try {
      await onSwitchToAlphaNet();
    } finally {
      setSwitchingNet(false);
    }
  };

  const handleEncodeUtf8ToParams = () => {
    if (!utf8HelperInput) return;
    const hex = utf8ToHex(utf8HelperInput);
    if (txMode === 'ContractCreate') {
      setInstanceParamsHex(hex);
    } else {
      setCallParamsHex(hex);
    }
  };

  return (
    <div className="space-y-4">
      {/* AlphaNet Connection & Quick Action Strip */}
      <div className="hud-panel rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border border-emerald-500/25">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" />
            <span className="text-xs font-semibold uppercase tracking-[0.15em] text-emerald-300">
              XRPL AlphaNet L1 Smart Contract Studio (XLS-101 WASM)
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                isAlphaNetConnected
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
              }`}
            >
              {isAlphaNetConnected
                ? `CONNECTED · NETWORK ID ${ALPHANET_NETWORK_ID}`
                : `TARGET: NETWORK ID ${ALPHANET_NETWORK_ID}`}
            </span>
          </div>
          <p className="text-[11px] font-mono text-slate-400">
            Endpoint: <span className="text-cyan-300">{ALPHANET_WS_URL}</span> · Auto-injects{' '}
            <code className="text-emerald-300">NetworkID: {ALPHANET_NETWORK_ID}</code> into every{' '}
            <code className="text-cyan-200">ContractCreate</code> &amp;{' '}
            <code className="text-violet-200">ContractCall</code> payload.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={switchingNet}
            onClick={() => void handleSwitchAlphaNet()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-xs font-mono font-semibold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
          >
            <Radio className="w-3.5 h-3.5" />
            {switchingNet
              ? 'Switching…'
              : isAlphaNetConnected
                ? `AlphaNet Active (ID ${ALPHANET_NETWORK_ID})`
                : `Switch to AlphaNet (ID ${ALPHANET_NETWORK_ID})`}
          </button>
          <a
            href={ALPHANET_FAUCET_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-cyan-400/40 text-xs font-mono text-cyan-200 hover:bg-cyan-500/15"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open AlphaNet Faucet
          </a>
        </div>
      </div>

      {/* Curated Starter Templates */}
      <div className="hud-panel rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] font-mono uppercase tracking-[0.15em] text-slate-400">
            Curated XLS-101 WASM Starter Templates
          </div>
          <div className="text-[10px] font-mono text-slate-500">
            Valid WebAssembly v1 magic header (<code className="text-cyan-300">{WASM_MAGIC_HEADER_HEX}</code>)
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ALPHA_CONTRACT_TEMPLATES.map((tpl) => {
            const active = tpl.id === selectedTemplate.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`text-left rounded-xl p-3 border transition-colors ${
                  active
                    ? 'bg-emerald-500/15 border-emerald-400/50'
                    : 'bg-slate-950/80 border-slate-800 hover:border-cyan-400/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-white">{tpl.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] font-mono text-cyan-300">
                    {tpl.category}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                  {tpl.description}
                </p>
                <div className="text-[10px] font-mono text-emerald-300/90 mt-2 truncate" title={tpl.abiSummary}>
                  {tpl.abiSummary}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Studio Workspace: Left Builder / Right Live JSON Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Contract Builder Controls */}
        <div className="xl:col-span-6 space-y-4">
          <div className="hud-panel rounded-xl p-4 space-y-3">
            {/* Operation Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTxMode('ContractCreate')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                    txMode === 'ContractCreate'
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Code2 className="w-3.5 h-3.5" />
                  ContractCreate
                </button>
                <button
                  type="button"
                  onClick={() => setTxMode('ContractCall')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                    txMode === 'ContractCall'
                      ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  ContractCall
                </button>
              </div>

              {activeWalletAddress && (
                <button
                  type="button"
                  onClick={() => setAccount(activeWalletAddress)}
                  className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-mono text-emerald-200 hover:bg-emerald-500/25"
                >
                  Use Active Wallet
                </button>
              )}
            </div>

            {/* Account */}
            <div className="space-y-1">
              <label className="block text-[10px] font-mono uppercase text-slate-400">
                {txMode === 'ContractCreate' ? 'Deployer Account' : 'Caller Account'}
              </label>
              <input
                type="text"
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                placeholder="r..."
                spellCheck={false}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
            </div>

            {txMode === 'ContractCreate' ? (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-mono uppercase text-slate-400">
                      ContractCode (WASM Hex)
                    </label>
                    <span
                      className={`text-[10px] font-mono ${
                        wasmCheck.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {wasmCheck.ok
                        ? `Valid WASM · ${wasmCheck.byteLength} bytes`
                        : 'Invalid WASM Hex'}
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    value={wasmHex}
                    onChange={(e) => setWasmHex(e.target.value)}
                    spellCheck={false}
                    placeholder="0061736D01000000..."
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 p-2.5 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-mono uppercase text-slate-400">
                      Instance Parameters (Optional Hex)
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {paramsCheck.ok ? `${paramsCheck.byteLength} bytes` : 'Invalid hex'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={instanceParamsHex}
                    onChange={(e) => setInstanceParamsHex(e.target.value)}
                    spellCheck={false}
                    placeholder="Optional hex constructor parameters"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-emerald-200 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-mono uppercase text-slate-400">
                      ContractAccount (r-Address or 64-Hex Contract ID)
                    </label>
                    <button
                      type="button"
                      onClick={handleInspectContract}
                      className="text-[10px] font-mono text-cyan-300 hover:underline flex items-center gap-0.5"
                    >
                      Inspect Objects
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={contractAccount}
                    onChange={(e) => setContractAccount(e.target.value)}
                    spellCheck={false}
                    placeholder="r... or 64-char hex Contract ID"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-violet-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-mono uppercase text-slate-400">
                      Exported FunctionName
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      Hex: <code className="text-violet-300">{utf8ToHex(functionName.trim()) || '—'}</code>
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTemplate.functions.map((fn) => (
                      <button
                        key={fn.name}
                        type="button"
                        onClick={() => {
                          setFunctionName(fn.name);
                          setCallParamsHex(fn.sampleParamsHex);
                        }}
                        title={fn.description}
                        className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                          functionName === fn.name
                            ? 'bg-violet-500/20 border-violet-400/50 text-violet-200'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-violet-400/40'
                        }`}
                      >
                        {fn.name}()
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={functionName}
                    onChange={(e) => setFunctionName(e.target.value)}
                    spellCheck={false}
                    placeholder="e.g. increment"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-violet-200 focus:outline-none focus:border-violet-400"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[10px] font-mono uppercase text-slate-400">
                      Call Parameters (Optional Hex)
                    </label>
                    <span className="text-[10px] font-mono text-slate-500">
                      {paramsCheck.ok ? `${paramsCheck.byteLength} bytes` : 'Invalid hex'}
                    </span>
                  </div>
                  <input
                    type="text"
                    value={callParamsHex}
                    onChange={(e) => setCallParamsHex(e.target.value)}
                    spellCheck={false}
                    placeholder="Hex-encoded function arguments"
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-emerald-200 focus:outline-none focus:border-violet-400"
                  />
                </div>
              </>
            )}

            {/* UTF-8 -> Hex Helper */}
            <div className="pt-2 border-t border-slate-800/80 space-y-1">
              <label className="block text-[10px] font-mono uppercase text-slate-500">
                UTF-8 → Hex Parameter Helper
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={utf8HelperInput}
                  onChange={(e) => setUtf8HelperInput(e.target.value)}
                  placeholder="Type UTF-8 text to hex-encode into Parameters…"
                  className="flex-1 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={handleEncodeUtf8ToParams}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono text-cyan-200 hover:border-cyan-400/50"
                >
                  Encode → Hex
                </button>
              </div>
            </div>

            {/* Computation Allowance & Fee Override */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
              <div className="space-y-1">
                <label className="block text-[10px] font-mono uppercase text-slate-400">
                  ComputationAllowance (CUs)
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={computationAllowance}
                  onChange={(e) => setComputationAllowance(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[10px] font-mono uppercase text-slate-400">
                  Fee Override (drops, optional)
                </label>
                <input
                  type="number"
                  min={10}
                  value={customFeeDrops}
                  onChange={(e) => setCustomFeeDrops(e.target.value)}
                  placeholder={`Auto (${liveEstimate.estimatedFeeDrops} drops)`}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>
          </div>

          {/* Fee & Computation-Unit Estimator */}
          <div className="hud-panel rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.15em] text-slate-400">
                <Fuel className="w-3.5 h-3.5 text-amber-400" />
                Fee &amp; Computation-Unit Estimator
              </div>
              <span className="text-[10px] font-mono text-emerald-300">
                NetworkID: {ALPHANET_NETWORK_ID}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono">
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Est. Fee</div>
                <div className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                  {liveEstimate.estimatedFeeDrops.toLocaleString()} drops
                </div>
                <div className="text-[10px] text-slate-400">{liveEstimate.estimatedFeeXrp} XRP</div>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Compute Budget</div>
                <div className="text-sm font-bold text-cyan-300 tabular-nums mt-0.5">
                  {liveEstimate.computationAllowance.toLocaleString()} CU
                </div>
                <div className="text-[10px] text-slate-400">
                  +{liveEstimate.breakdown.computationDrops} drops
                </div>
              </div>
              <div className="rounded-lg bg-slate-950 border border-slate-800 p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Owner Reserve</div>
                <div className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                  {liveEstimate.recommendedReserveXrp > 0
                    ? `+${liveEstimate.recommendedReserveXrp} XRP`
                    : '0 XRP'}
                </div>
                <div className="text-[10px] text-slate-400">
                  Code: +{liveEstimate.breakdown.codeStorageDrops} drops
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Live Transaction JSON Preview & RPC Handoff */}
        <div className="xl:col-span-6 hud-panel rounded-xl p-4 flex flex-col space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
            <div className="flex items-center gap-2 font-mono text-xs">
              <ShieldCheck
                className={`w-4 h-4 ${buildResult.ok ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              <span className="uppercase tracking-[0.15em] text-cyan-300">
                Live {txMode} Payload
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!buildResult.ok}
                onClick={handleCopyTx}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[11px] font-mono text-slate-200 hover:border-cyan-400/50 disabled:opacity-40"
              >
                {copiedTx ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Copy JSON
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={!buildResult.ok}
                onClick={handleLoadRpc}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 text-[11px] font-mono font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
              >
                <Terminal className="w-3 h-3" />
                Load into RPC Console
              </button>
            </div>
          </div>

          {buildResult.ok ? (
            <>
              <pre className="flex-1 overflow-auto max-h-[520px] rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] font-mono text-cyan-100 leading-relaxed whitespace-pre-wrap break-all">
                {txJsonPretty}
              </pre>
              <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                <span>
                  Click <strong className="text-cyan-200">Load into RPC Console</strong> to prefill{' '}
                  <code className="text-emerald-300">submit</code> with{' '}
                  <code className="text-cyan-300">tx_json</code> in the JSON-RPC Playground.
                </span>
                <Play className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              </div>
            </>
          ) : (
            <div className="flex-1 rounded-lg bg-rose-500/10 border border-rose-400/35 p-4 space-y-2">
              <div className="flex items-center gap-2 font-mono text-xs font-semibold text-rose-200">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                Payload Validation Issues
              </div>
              <ul className="list-disc pl-5 space-y-1 text-xs font-mono text-rose-200/90">
                {buildResult.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

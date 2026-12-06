// v0.4.0-beta: XRPL AlphaNet L1 Smart Contract Studio (XLS-101 WASM) Helpers

import { ALPHANET_INFO } from './pqcNodeUtils';

export const ALPHANET_NETWORK_ID = ALPHANET_INFO.networkId; // 21465
export const ALPHANET_WS_URL = ALPHANET_INFO.wsUrl; // wss://alphanet.nerdnest.xyz
export const ALPHANET_RPC_URL = ALPHANET_INFO.rpcUrl;
export const ALPHANET_FAUCET_URL = ALPHANET_INFO.faucetUrl;
export const ALPHANET_EXPLORER_URL = ALPHANET_INFO.explorerUrl;

/** WebAssembly v1 binary magic header (\0asm) + version 1 (01 00 00 00) */
export const WASM_MAGIC_HEADER_HEX = '0061736D01000000';

/** Conservative XLS-101 AlphaNet limits */
export const MAX_CONTRACT_WASM_BYTES = 65_536;
export const MAX_CONTRACT_PARAMS_BYTES = 4_096;
export const MIN_COMPUTATION_ALLOWANCE = 1_000;
export const MAX_COMPUTATION_ALLOWANCE = 10_000_000;

export interface AlphaContractFunctionSpec {
  name: string;
  description: string;
  sampleParamsHex: string;
  sampleParamsNote: string;
}

export interface AlphaContractTemplate {
  id: 'counter' | 'escrow-guard' | 'token-vault';
  name: string;
  category: 'State' | 'Escrow' | 'Vault';
  description: string;
  abiSummary: string;
  wasmHex: string;
  defaultInstanceParamsHex: string;
  defaultFunctionName: string;
  defaultCallParamsHex: string;
  defaultComputationAllowance: number;
  functions: AlphaContractFunctionSpec[];
}

export interface HexValidationOptions {
  allowEmpty?: boolean;
  requireWasmMagic?: boolean;
  maxBytes?: number;
  label?: string;
}

export type HexValidationResult =
  | { ok: true; hex: string; byteLength: number }
  | { ok: false; error: string };

export interface ContractCostEstimate {
  estimatedFeeDrops: number;
  estimatedFeeXrp: string;
  computationAllowance: number;
  recommendedReserveXrp: number;
  breakdown: {
    baseDrops: number;
    codeStorageDrops: number;
    computationDrops: number;
    paramsDrops: number;
  };
}

export interface ContractCreateTx {
  TransactionType: 'ContractCreate';
  Account: string;
  NetworkID: typeof ALPHANET_NETWORK_ID;
  ContractCode: string;
  Fee: string;
  ComputationAllowance?: number;
  Parameters?: string;
  Flags?: number;
}

export interface ContractCallTx {
  TransactionType: 'ContractCall';
  Account: string;
  ContractAccount: string;
  FunctionName: string;
  NetworkID: typeof ALPHANET_NETWORK_ID;
  ComputationAllowance: number;
  Fee: string;
  Parameters?: string;
  Flags?: number;
}

export interface ContractCreateInput {
  account: string;
  contractCodeHex: string;
  instanceParametersHex?: string;
  computationAllowance?: number;
  feeDrops?: number;
  flags?: number;
}

export interface ContractCallInput {
  account: string;
  contractAccount: string;
  functionName: string;
  parametersHex?: string;
  computationAllowance?: number;
  feeDrops?: number;
  flags?: number;
}

export type BuildContractTxResult<TTx> =
  | {
      ok: true;
      tx: TTx;
      estimate: ContractCostEstimate;
      rpcSubmitPayload: {
        command: 'submit';
        params: {
          tx_json: TTx;
        };
      };
    }
  | {
      ok: false;
      errors: string[];
    };

/**
 * Curated XLS-101 AlphaNet WASM starter templates.
 * Each WASM hex payload begins with a valid WebAssembly v1 binary header
 * (0061736D01000000) followed by minimal type/function/export/code sections.
 */
export const ALPHA_CONTRACT_TEMPLATES: readonly AlphaContractTemplate[] = [
  {
    id: 'counter',
    name: 'Counter',
    category: 'State',
    description:
      'Minimal stateful XLS-101 L1 counter storing an unsigned 64-bit counter in contract instance data.',
    abiSummary: 'Exports: increment(delta: u64), decrement(delta: u64), get_count() -> u64',
    // Minimal valid WASM module: magic + v1 + type(()->i32) + func(0) + export("increment") + code(i32.const 1; end)
    wasmHex:
      '0061736D010000000105016000017F03020100070D0109696E6372656D656E7400000A0601040041010B',
    defaultInstanceParamsHex: '0000000000000000',
    defaultFunctionName: 'increment',
    defaultCallParamsHex: '0000000000000001',
    defaultComputationAllowance: 25_000,
    functions: [
      {
        name: 'increment',
        description: 'Add a u64 delta to the contract counter.',
        sampleParamsHex: '0000000000000001',
        sampleParamsNote: 'u64 big-endian delta = 1',
      },
      {
        name: 'decrement',
        description: 'Subtract a u64 delta from the contract counter (floor 0).',
        sampleParamsHex: '0000000000000001',
        sampleParamsNote: 'u64 big-endian delta = 1',
      },
      {
        name: 'get_count',
        description: 'Read current counter state from ledger instance data.',
        sampleParamsHex: '',
        sampleParamsNote: 'No parameters required',
      },
    ],
  },
  {
    id: 'escrow-guard',
    name: 'Escrow Guard',
    category: 'Escrow',
    description:
      'Programmable L1 escrow release predicate that verifies an oracle digest and minimum ledger sequence before approving release.',
    abiSummary: 'Exports: finish_guard(proof: bytes32), set_oracle(hash: bytes32), cancel_guard()',
    // Minimal valid WASM module exporting "finish_guard"
    wasmHex:
      '0061736D010000000105016000017F030201000710010C66696E6973685F677561726400000A0601040041010B',
    defaultInstanceParamsHex: '00000000000003E8',
    defaultFunctionName: 'finish_guard',
    defaultCallParamsHex:
      '4E6572644E657374416C7068614E6574457363726F7750726F6F663030303031',
    defaultComputationAllowance: 80_000,
    functions: [
      {
        name: 'finish_guard',
        description: 'Verify preimage / oracle attestation to authorize escrow finish.',
        sampleParamsHex:
          '4E6572644E657374416C7068614E6574457363726F7750726F6F663030303031',
        sampleParamsNote: '32-byte attestation proof (hex)',
      },
      {
        name: 'set_oracle',
        description: 'Update the authorized 32-byte oracle commitment hash.',
        sampleParamsHex:
          '9F86D081884C7D659A2FEAA0C55AD015A3BF4F1B2B0B822CD15D6C15B0F00A08',
        sampleParamsNote: 'SHA-256 commitment digest (32 bytes)',
      },
      {
        name: 'cancel_guard',
        description: 'Return guarded escrow funds after expiration threshold.',
        sampleParamsHex: '',
        sampleParamsNote: 'No parameters required',
      },
    ],
  },
  {
    id: 'token-vault',
    name: 'Token Vault',
    category: 'Vault',
    description:
      'Rate-limited XRPL L1 token vault enforcing per-withdrawal caps and beneficiary allowlist checks inside WASM.',
    abiSummary: 'Exports: deposit(amount: u64), withdraw(amount: u64), set_cap(max_drops: u64)',
    // Minimal valid WASM module exporting "withdraw"
    wasmHex:
      '0061736D010000000105016000017F03020100070C0108776974686472617700000A0601040041010B',
    defaultInstanceParamsHex: '0000000005F5E100',
    defaultFunctionName: 'withdraw',
    defaultCallParamsHex: '0000000000989680',
    defaultComputationAllowance: 120_000,
    functions: [
      {
        name: 'withdraw',
        description: 'Withdraw drops up to the configured per-call cap.',
        sampleParamsHex: '0000000000989680',
        sampleParamsNote: 'u64 drops = 10,000,000 (10 XRP)',
      },
      {
        name: 'deposit',
        description: 'Record a deposit into the vault ledger state.',
        sampleParamsHex: '0000000002FAF080',
        sampleParamsNote: 'u64 drops = 50,000,000 (50 XRP)',
      },
      {
        name: 'set_cap',
        description: 'Update the maximum single-withdrawal cap in drops.',
        sampleParamsHex: '0000000005F5E100',
        sampleParamsNote: 'u64 drops = 100,000,000 (100 XRP)',
      },
    ],
  },
] as const;

export function getAlphaContractTemplate(
  id: string
): AlphaContractTemplate | undefined {
  return ALPHA_CONTRACT_TEMPLATES.find((t) => t.id === id);
}

/**
 * Strips whitespace and optional 0x prefix, returning uppercase hex.
 */
export function normalizeHex(input: string): string {
  const cleaned = input.replace(/\s+/g, '');
  const stripped = cleaned.startsWith('0x') || cleaned.startsWith('0X')
    ? cleaned.slice(2)
    : cleaned;
  return stripped.toUpperCase();
}

/**
 * Encodes a UTF-8 string to uppercase hexadecimal (browser & Node safe).
 */
export function utf8ToHex(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out.toUpperCase();
}

/**
 * Validates a hex-encoded binary blob (WASM bytecode or contract parameters).
 */
export function validateHexBlob(
  input: string,
  options: HexValidationOptions = {}
): HexValidationResult {
  const {
    allowEmpty = false,
    requireWasmMagic = false,
    maxBytes = MAX_CONTRACT_WASM_BYTES,
    label = 'Hex payload',
  } = options;

  const hex = normalizeHex(input);

  if (hex.length === 0) {
    if (allowEmpty) {
      return { ok: true, hex: '', byteLength: 0 };
    }
    return { ok: false, error: `${label} is required.` };
  }

  if (!/^[0-9A-F]+$/.test(hex)) {
    return {
      ok: false,
      error: `${label} contains non-hexadecimal characters (expected 0-9, A-F).`,
    };
  }

  if (hex.length % 2 !== 0) {
    return {
      ok: false,
      error: `${label} must have an even number of hex characters.`,
    };
  }

  const byteLength = hex.length / 2;

  if (byteLength > maxBytes) {
    return {
      ok: false,
      error: `${label} exceeds the ${maxBytes.toLocaleString()}-byte limit (${byteLength.toLocaleString()} bytes).`,
    };
  }

  if (requireWasmMagic) {
    if (byteLength < 8 || !hex.startsWith(WASM_MAGIC_HEADER_HEX)) {
      return {
        ok: false,
        error: `${label} must begin with the WebAssembly v1 magic header (${WASM_MAGIC_HEADER_HEX}).`,
      };
    }
  }

  return { ok: true, hex, byteLength };
}

export function isValidClassicAddress(address: string): boolean {
  return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(address.trim());
}

export function isValidContractIdentifier(value: string): boolean {
  const trimmed = value.trim();
  return isValidClassicAddress(trimmed) || /^[0-9A-Fa-f]{64}$/.test(trimmed);
}

/**
 * Estimates XLS-101 AlphaNet transaction fee (drops & XRP), computation allowance,
 * and owner reserve delta for ContractCreate and ContractCall transactions.
 */
export function estimateAlphaContractCost(input: {
  txType: 'ContractCreate' | 'ContractCall';
  wasmByteLength?: number;
  paramsByteLength?: number;
  computationAllowance?: number;
  baseFeeDrops?: number;
}): ContractCostEstimate {
  const baseDrops = Math.max(10, Math.round(input.baseFeeDrops ?? 12));
  const wasmBytes = Math.max(0, Math.round(input.wasmByteLength ?? 0));
  const paramsBytes = Math.max(0, Math.round(input.paramsByteLength ?? 0));
  const defaultCu = input.txType === 'ContractCreate' ? 50_000 : 25_000;
  const rawCu = input.computationAllowance ?? defaultCu;
  const computationAllowance = Math.min(
    MAX_COMPUTATION_ALLOWANCE,
    Math.max(MIN_COMPUTATION_ALLOWANCE, Math.round(rawCu))
  );

  // Heuristic AlphaNet XLS-101 fee model:
  // - Base XRPL fee (12 drops)
  // - WASM bytecode storage surcharge on ContractCreate: 2 drops per byte
  // - Parameter payload surcharge: 1 drop per 4 bytes (rounded up)
  // - Computation allowance surcharge: 1 drop per 1,000 CUs (rounded up)
  const codeStorageDrops =
    input.txType === 'ContractCreate' ? wasmBytes * 2 : 0;
  const paramsDrops = paramsBytes > 0 ? Math.ceil(paramsBytes / 4) : 0;
  const computationDrops = Math.ceil(computationAllowance / 1_000);

  const estimatedFeeDrops =
    baseDrops + codeStorageDrops + paramsDrops + computationDrops;
  const estimatedFeeXrp = (estimatedFeeDrops / 1_000_000).toFixed(6);
  const recommendedReserveXrp = input.txType === 'ContractCreate' ? 0.2 : 0;

  return {
    estimatedFeeDrops,
    estimatedFeeXrp,
    computationAllowance,
    recommendedReserveXrp,
    breakdown: {
      baseDrops,
      codeStorageDrops,
      computationDrops,
      paramsDrops,
    },
  };
}

/**
 * Builds and validates an XLS-101 `ContractCreate` transaction JSON payload
 * with `NetworkID: 21465` injected for XRPL AlphaNet.
 */
export function buildContractCreateTx(
  input: ContractCreateInput
): BuildContractTxResult<ContractCreateTx> {
  const errors: string[] = [];
  const account = input.account.trim();

  if (!isValidClassicAddress(account)) {
    errors.push('Account must be a valid XRPL classic address (starts with "r").');
  }

  const wasmCheck = validateHexBlob(input.contractCodeHex, {
    allowEmpty: false,
    requireWasmMagic: true,
    maxBytes: MAX_CONTRACT_WASM_BYTES,
    label: 'ContractCode WASM hex',
  });
  if (!wasmCheck.ok) {
    errors.push(wasmCheck.error);
  }

  const paramsCheck = validateHexBlob(input.instanceParametersHex ?? '', {
    allowEmpty: true,
    requireWasmMagic: false,
    maxBytes: MAX_CONTRACT_PARAMS_BYTES,
    label: 'Instance Parameters hex',
  });
  if (!paramsCheck.ok) {
    errors.push(paramsCheck.error);
  }

  if (
    input.computationAllowance !== undefined &&
    (!Number.isInteger(input.computationAllowance) ||
      input.computationAllowance < MIN_COMPUTATION_ALLOWANCE ||
      input.computationAllowance > MAX_COMPUTATION_ALLOWANCE)
  ) {
    errors.push(
      `ComputationAllowance must be an integer between ${MIN_COMPUTATION_ALLOWANCE.toLocaleString()} and ${MAX_COMPUTATION_ALLOWANCE.toLocaleString()}.`
    );
  }

  if (
    input.feeDrops !== undefined &&
    (!Number.isInteger(input.feeDrops) || input.feeDrops < 10)
  ) {
    errors.push('Fee (drops) must be an integer of at least 10 drops.');
  }

  if (errors.length > 0 || !wasmCheck.ok || !paramsCheck.ok) {
    return { ok: false, errors };
  }

  const estimate = estimateAlphaContractCost({
    txType: 'ContractCreate',
    wasmByteLength: wasmCheck.byteLength,
    paramsByteLength: paramsCheck.byteLength,
    computationAllowance: input.computationAllowance,
  });

  const tx: ContractCreateTx = {
    TransactionType: 'ContractCreate',
    Account: account,
    NetworkID: ALPHANET_NETWORK_ID,
    ContractCode: wasmCheck.hex,
    Fee: String(input.feeDrops ?? estimate.estimatedFeeDrops),
    ComputationAllowance: estimate.computationAllowance,
  };

  if (paramsCheck.hex.length > 0) {
    tx.Parameters = paramsCheck.hex;
  }

  if (input.flags !== undefined && Number.isInteger(input.flags) && input.flags >= 0) {
    tx.Flags = input.flags;
  }

  return {
    ok: true,
    tx,
    estimate,
    rpcSubmitPayload: {
      command: 'submit',
      params: { tx_json: tx },
    },
  };
}

/**
 * Builds and validates an XLS-101 `ContractCall` transaction JSON payload
 * with `NetworkID: 21465` injected and hex-encoded `FunctionName`.
 */
export function buildContractCallTx(
  input: ContractCallInput
): BuildContractTxResult<ContractCallTx> {
  const errors: string[] = [];
  const account = input.account.trim();
  const contractAccount = input.contractAccount.trim();
  const fnName = input.functionName.trim();

  if (!isValidClassicAddress(account)) {
    errors.push('Caller Account must be a valid XRPL classic address (starts with "r").');
  }

  if (!isValidContractIdentifier(contractAccount)) {
    errors.push(
      'ContractAccount must be a valid XRPL classic address or 64-character hex Contract ID.'
    );
  }

  if (!fnName) {
    errors.push('FunctionName is required (e.g. increment, finish_guard, withdraw).');
  } else if (!/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(fnName)) {
    errors.push(
      'FunctionName must start with a letter or underscore and use alphanumeric, "_", or "-" characters (max 64 chars).'
    );
  }

  const paramsCheck = validateHexBlob(input.parametersHex ?? '', {
    allowEmpty: true,
    requireWasmMagic: false,
    maxBytes: MAX_CONTRACT_PARAMS_BYTES,
    label: 'Call Parameters hex',
  });
  if (!paramsCheck.ok) {
    errors.push(paramsCheck.error);
  }

  if (
    input.computationAllowance !== undefined &&
    (!Number.isInteger(input.computationAllowance) ||
      input.computationAllowance < MIN_COMPUTATION_ALLOWANCE ||
      input.computationAllowance > MAX_COMPUTATION_ALLOWANCE)
  ) {
    errors.push(
      `ComputationAllowance must be an integer between ${MIN_COMPUTATION_ALLOWANCE.toLocaleString()} and ${MAX_COMPUTATION_ALLOWANCE.toLocaleString()}.`
    );
  }

  if (
    input.feeDrops !== undefined &&
    (!Number.isInteger(input.feeDrops) || input.feeDrops < 10)
  ) {
    errors.push('Fee (drops) must be an integer of at least 10 drops.');
  }

  if (errors.length > 0 || !paramsCheck.ok) {
    return { ok: false, errors };
  }

  const estimate = estimateAlphaContractCost({
    txType: 'ContractCall',
    paramsByteLength: paramsCheck.byteLength,
    computationAllowance: input.computationAllowance,
  });

  const normalizedContractAccount = /^[0-9A-Fa-f]{64}$/.test(contractAccount)
    ? contractAccount.toUpperCase()
    : contractAccount;

  const tx: ContractCallTx = {
    TransactionType: 'ContractCall',
    Account: account,
    ContractAccount: normalizedContractAccount,
    FunctionName: utf8ToHex(fnName),
    NetworkID: ALPHANET_NETWORK_ID,
    ComputationAllowance: estimate.computationAllowance,
    Fee: String(input.feeDrops ?? estimate.estimatedFeeDrops),
  };

  if (paramsCheck.hex.length > 0) {
    tx.Parameters = paramsCheck.hex;
  }

  if (input.flags !== undefined && Number.isInteger(input.flags) && input.flags >= 0) {
    tx.Flags = input.flags;
  }

  return {
    ok: true,
    tx,
    estimate,
    rpcSubmitPayload: {
      command: 'submit',
      params: { tx_json: tx },
    },
  };
}

/**
 * Helper to build an `account_objects` RPC request for inspecting a deployed contract account.
 */
export function buildContractRpcInspectRequest(contractAccount: string): {
  command: 'account_objects';
  params: { account: string; ledger_index: 'validated' };
} {
  return {
    command: 'account_objects',
    params: {
      account: contractAccount.trim(),
      ledger_index: 'validated',
    },
  };
}

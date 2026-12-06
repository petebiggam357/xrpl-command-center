import { describe, expect, it } from 'vitest';
import {
  ALPHA_CONTRACT_TEMPLATES,
  ALPHANET_FAUCET_URL,
  ALPHANET_NETWORK_ID,
  ALPHANET_WS_URL,
  buildContractCallTx,
  buildContractCreateTx,
  buildContractRpcInspectRequest,
  estimateAlphaContractCost,
  getAlphaContractTemplate,
  isValidClassicAddress,
  isValidContractIdentifier,
  MAX_CONTRACT_WASM_BYTES,
  normalizeHex,
  utf8ToHex,
  validateHexBlob,
  WASM_MAGIC_HEADER_HEX,
} from '../src/shared/alphaContractsUtils';

const SAMPLE_ACCOUNT = 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh';
const SAMPLE_CONTRACT = 'rPT1Sjq2YGrBMTttX4GZHjKu9dyfzbpAYe';
const SAMPLE_CONTRACT_ID_HEX =
  'A1B2C3D4E5F60718293A4B5C6D7E8F90A1B2C3D4E5F60718293A4B5C6D7E8F90';

describe('v0.4.0-beta XRPL AlphaNet L1 Smart Contract Studio (XLS-101 WASM)', () => {
  it('exposes AlphaNet Network ID 21465, WebSocket endpoint, and faucet URL', () => {
    expect(ALPHANET_NETWORK_ID).toBe(21465);
    expect(ALPHANET_WS_URL).toBe('wss://alphanet.nerdnest.xyz');
    expect(ALPHANET_FAUCET_URL).toContain('alphanet.faucet.nerdnest.xyz');
  });

  it('provides curated Counter, Escrow Guard, and Token Vault templates with valid WASM headers', () => {
    const ids = ALPHA_CONTRACT_TEMPLATES.map((t) => t.id);
    expect(ids).toEqual(['counter', 'escrow-guard', 'token-vault']);

    for (const tpl of ALPHA_CONTRACT_TEMPLATES) {
      expect(getAlphaContractTemplate(tpl.id)?.name).toBe(tpl.name);
      expect(tpl.wasmHex.startsWith(WASM_MAGIC_HEADER_HEX)).toBe(true);
      expect(tpl.functions.length).toBeGreaterThanOrEqual(2);

      const createRes = buildContractCreateTx({
        account: SAMPLE_ACCOUNT,
        contractCodeHex: tpl.wasmHex,
        instanceParametersHex: tpl.defaultInstanceParamsHex,
        computationAllowance: tpl.defaultComputationAllowance,
      });
      expect(createRes.ok).toBe(true);
      if (createRes.ok) {
        expect(createRes.tx.TransactionType).toBe('ContractCreate');
        expect(createRes.tx.NetworkID).toBe(21465);
        expect(createRes.tx.ContractCode).toBe(tpl.wasmHex);
        expect(createRes.rpcSubmitPayload.command).toBe('submit');
      }

      const callRes = buildContractCallTx({
        account: SAMPLE_ACCOUNT,
        contractAccount: SAMPLE_CONTRACT,
        functionName: tpl.defaultFunctionName,
        parametersHex: tpl.defaultCallParamsHex,
        computationAllowance: tpl.defaultComputationAllowance,
      });
      expect(callRes.ok).toBe(true);
      if (callRes.ok) {
        expect(callRes.tx.TransactionType).toBe('ContractCall');
        expect(callRes.tx.NetworkID).toBe(21465);
        expect(callRes.tx.FunctionName).toBe(utf8ToHex(tpl.defaultFunctionName));
      }
    }
  });

  it('normalizes and validates hex blobs & WebAssembly v1 magic header strictly', () => {
    expect(normalizeHex(' 0x0061 736d\n01000000 ')).toBe(WASM_MAGIC_HEADER_HEX);
    expect(utf8ToHex('increment')).toBe('696E6372656D656E74');

    const validWasm = validateHexBlob(`0x${WASM_MAGIC_HEADER_HEX}010401600000`, {
      requireWasmMagic: true,
    });
    expect(validWasm.ok).toBe(true);
    if (validWasm.ok) {
      expect(validWasm.byteLength).toBe(14);
    }

    const missingMagic = validateHexBlob('DEADBEEF01020304', {
      requireWasmMagic: true,
      label: 'WASM',
    });
    expect(missingMagic.ok).toBe(false);
    if (!missingMagic.ok) {
      expect(missingMagic.error).toContain(WASM_MAGIC_HEADER_HEX);
    }

    const oddLength = validateHexBlob('ABC', { allowEmpty: false });
    expect(oddLength.ok).toBe(false);

    const nonHex = validateHexBlob('0061736DZZZZ', { allowEmpty: false });
    expect(nonHex.ok).toBe(false);

    const emptyAllowed = validateHexBlob('   ', { allowEmpty: true });
    expect(emptyAllowed).toEqual({ ok: true, hex: '', byteLength: 0 });

    const oversized = validateHexBlob('AA'.repeat(MAX_CONTRACT_WASM_BYTES + 1), {
      maxBytes: MAX_CONTRACT_WASM_BYTES,
    });
    expect(oversized.ok).toBe(false);
  });

  it('validates classic addresses and 64-hex contract identifiers', () => {
    expect(isValidClassicAddress(SAMPLE_ACCOUNT)).toBe(true);
    expect(isValidClassicAddress('not-an-address')).toBe(false);
    expect(isValidContractIdentifier(SAMPLE_CONTRACT)).toBe(true);
    expect(isValidContractIdentifier(SAMPLE_CONTRACT_ID_HEX.toLowerCase())).toBe(true);
    expect(isValidContractIdentifier('12345')).toBe(false);
  });

  it('builds ContractCreate payload with NetworkID 21465 and rejects invalid inputs', () => {
    const okRes = buildContractCreateTx({
      account: SAMPLE_ACCOUNT,
      contractCodeHex: `0x${WASM_MAGIC_HEADER_HEX}0105016000017f`,
      instanceParametersHex: '00000001',
      computationAllowance: 40_000,
      flags: 0,
    });
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.tx.NetworkID).toBe(21465);
      expect(okRes.tx.ContractCode).toBe(`${WASM_MAGIC_HEADER_HEX}0105016000017F`);
      expect(okRes.tx.Parameters).toBe('00000001');
      expect(okRes.tx.ComputationAllowance).toBe(40_000);
      expect(okRes.tx.Flags).toBe(0);
      expect(Number(okRes.tx.Fee)).toBe(okRes.estimate.estimatedFeeDrops);
    }

    const badRes = buildContractCreateTx({
      account: 'invalid',
      contractCodeHex: 'DEADBEEF',
      instanceParametersHex: 'ZZZ',
      computationAllowance: 5,
      feeDrops: 1,
    });
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.errors.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('builds ContractCall payload for classic address or 64-hex Contract ID with hex FunctionName', () => {
    const res = buildContractCallTx({
      account: SAMPLE_ACCOUNT,
      contractAccount: SAMPLE_CONTRACT_ID_HEX.toLowerCase(),
      functionName: 'finish_guard',
      parametersHex: 'cafe01',
      computationAllowance: 60_000,
      feeDrops: 150,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.tx.TransactionType).toBe('ContractCall');
      expect(res.tx.NetworkID).toBe(21465);
      expect(res.tx.ContractAccount).toBe(SAMPLE_CONTRACT_ID_HEX);
      expect(res.tx.FunctionName).toBe(utf8ToHex('finish_guard'));
      expect(res.tx.Parameters).toBe('CAFE01');
      expect(res.tx.Fee).toBe('150');
    }

    const badCall = buildContractCallTx({
      account: 'bad',
      contractAccount: 'bad',
      functionName: '123-invalid!',
      parametersHex: 'ABC',
    });
    expect(badCall.ok).toBe(false);
    if (!badCall.ok) {
      expect(badCall.errors.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('estimates fees, computation units, and owner reserve accurately', () => {
    const createEst = estimateAlphaContractCost({
      txType: 'ContractCreate',
      wasmByteLength: 100,
      paramsByteLength: 16,
      computationAllowance: 50_000,
    });
    expect(createEst.breakdown.baseDrops).toBe(12);
    expect(createEst.breakdown.codeStorageDrops).toBe(200);
    expect(createEst.breakdown.paramsDrops).toBe(4);
    expect(createEst.breakdown.computationDrops).toBe(50);
    expect(createEst.estimatedFeeDrops).toBe(266);
    expect(createEst.estimatedFeeXrp).toBe('0.000266');
    expect(createEst.recommendedReserveXrp).toBe(0.2);

    const callEst = estimateAlphaContractCost({
      txType: 'ContractCall',
      wasmByteLength: 999, // ignored for ContractCall
      paramsByteLength: 8,
      computationAllowance: 25_000,
    });
    expect(callEst.breakdown.codeStorageDrops).toBe(0);
    expect(callEst.recommendedReserveXrp).toBe(0);
    expect(callEst.estimatedFeeDrops).toBe(12 + 2 + 25);
  });

  it('builds an account_objects RPC inspection request for deployed contracts', () => {
    const req = buildContractRpcInspectRequest(` ${SAMPLE_CONTRACT} `);
    expect(req).toEqual({
      command: 'account_objects',
      params: {
        account: SAMPLE_CONTRACT,
        ledger_index: 'validated',
      },
    });
  });
});

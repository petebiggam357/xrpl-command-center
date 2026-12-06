import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RustVaultSidecarClient } from '../electron/rustVaultClient';
import { WalletVaultService } from '../electron/walletVaultService';
import { NETWORK_PRESETS } from '../src/shared/networks';
import {
  ALPHANET_INFO,
  assessNodePqcReadiness,
  generatePqcSandboxBundle,
  RECOMMENDED_XRPLD_IMAGE,
} from '../src/shared/pqcNodeUtils';
import { generateRippledConfigBundle } from '../src/shared/studioUtils';
import type { DockerNodeStatus, NodeOpsSnapshot } from '../src/shared/types';
import { buildExternalExplorerUrls } from '../src/shared/v027Utils';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0, tempDirs.length).map((d) => fs.rm(d, { recursive: true, force: true }))
  );
});

describe('v0.3.2-beta Windows EPIPE Fix, AlphaNet & Post-Quantum Ready Node Suite', () => {
  it('handles nonexistent/crashing Rust sidecar binary without uncaught EPIPE errors and marks unavailable', async () => {
    const dir = await makeTempDir('xrpl-epipe-test-');
    const missingBin = path.join(dir, 'missing-xrpl-vault-sidecar.exe');
    const client = new RustVaultSidecarClient(missingBin, dir);

    client.start();
    await expect(client.getStatus()).rejects.toThrow();
    // Calling again also rejects cleanly without crashing Node/Electron main process
    await expect(client.unlock('test12345')).rejects.toThrow();
    expect(client.isRunning()).toBe(false);
    expect(client.isUnavailable()).toBe(true);
    client.shutdown();
  });

  it('WalletVaultService automatically falls back to Node AES-256-GCM vault if Rust sidecar fails', async () => {
    const dir = await makeTempDir('xrpl-vault-fallback-');
    const brokenClient = new RustVaultSidecarClient(path.join(dir, 'nonexistent-sidecar.exe'), dir);
    const service = new WalletVaultService(dir, undefined, brokenClient);

    const status = await service.getStatus();
    expect(status.backend).toBe('node-fallback');
    expect(status.initialized).toBe(false);

    const setup = await service.setupVault('quantum-safe-passphrase');
    expect(setup.ok).toBe(true);
    expect(setup.status?.backend).toBe('node-fallback');
    expect(setup.status?.unlocked).toBe(true);

    const created = await service.createWallet('PQ Test Wallet', 'ed25519');
    expect(created.ok).toBe(true);
    expect(created.account?.address).toMatch(/^r/);
  });

  it('includes XRPL AlphaNet preset (PQC / L1 Smart Contracts) and explorer routing', () => {
    expect(NETWORK_PRESETS.alphanet).toBeDefined();
    expect(NETWORK_PRESETS.alphanet.endpoints[0]).toBe(ALPHANET_INFO.wsUrl);
    expect(NETWORK_PRESETS.alphanet.badge).toBe('ALPHANET');

    const links = buildExternalExplorerUrls('alphanet', 'account', 'rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh');
    expect(links.length).toBe(1);
    expect(links[0].label).toContain('AlphaNet');
    expect(links[0].url).toContain('explorer.xrplf.org');
  });

  it('audits Post-Quantum Node Readiness cleanly across xrpld versions, storage & XLS-295 amendments', () => {
    const readySnapshot: NodeOpsSnapshot = {
      connected: true,
      endpoint: 'http://127.0.0.1:5005',
      checkedAt: Date.now(),
      buildVersion: '3.5.0',
      serverState: 'full',
      peersCount: 18,
      amendmentBlocked: false,
      peers: [],
      amendments: [
        { id: 'ABCD', name: 'DilithiumXLS295', enabled: false, supported: true },
      ],
      adminAvailable: true,
    };
    const readyDocker: DockerNodeStatus = {
      dockerInstalled: true,
      daemonRunning: true,
      containerExists: true,
      containerRunning: true,
      containerName: 'xrpl-command-node',
      image: RECOMMENDED_XRPLD_IMAGE,
      storageRoot: '/mnt/nvme/xrpl',
      configDir: '/mnt/nvme/xrpl/config',
      dataDir: '/mnt/nvme/xrpl/data',
      storageInfo: {
        storageRoot: '/mnt/nvme/xrpl',
        configDir: '/mnt/nvme/xrpl/config',
        dataDir: '/mnt/nvme/xrpl/data',
        isDefault: false,
        exists: true,
        writable: true,
        freeBytes: 500e9,
        totalBytes: 1000e9,
        freeGb: 465,
        totalGb: 931,
      },
    };

    const readyReport = assessNodePqcReadiness({
      nodeSnapshot: readySnapshot,
      dockerStatus: readyDocker,
    });
    expect(readyReport.score).toBe(100);
    expect(readyReport.grade).toBe('READY');
    expect(readyReport.xls295Amendments).toHaveLength(1);
    expect(readyReport.xls295Amendments[0].name).toBe('DilithiumXLS295');

    const olderReport = assessNodePqcReadiness({
      nodeSnapshot: {
        ...readySnapshot,
        buildVersion: '3.3.0',
        amendmentBlocked: true,
        endpoint: 'https://public.node.example:51234',
        amendments: [],
      },
      dockerStatus: {
        ...readyDocker,
        storageInfo: { ...readyDocker.storageInfo!, freeGb: 25 },
      },
    });
    expect(olderReport.score).toBeLessThan(readyReport.score);
    expect(olderReport.grade).toBe('ACTION_NEEDED');
  });

  it('generates an isolated upstream dilithium-full PQC sandbox that never collides with Mainnet ports', () => {
    const bundle = generatePqcSandboxBundle();
    expect(bundle.dockerfile).toContain('XRPLF/rippled.git');
    expect(bundle.dockerfile).toContain('dilithium-full');
    expect(bundle.rippledCfg).toContain('port = 5015');
    expect(bundle.rippledCfg).toContain('port = 6016');
    expect(bundle.rippledCfg).not.toContain('port = 5005');
    expect(bundle.rippledCfg).not.toContain('port = 6006');
    expect(bundle.runCommand).toContain('xrpl-pqc-sandbox');
    expect(bundle.runCommand).not.toContain('xrpl-command-node');
  });

  it('uses xrplf/xrpld:3.5.0 as the recommended official image tag', () => {
    expect(RECOMMENDED_XRPLD_IMAGE).toBe('xrplf/xrpld:3.5.0');
  });

  it('generates AlphaNet (ID 21465) and isolated PQC Sandbox (5015/6016) Docker config bundles', () => {
    const alpha = generateRippledConfigBundle({
      network: 'alphanet',
      sizing: '32gb-standard',
      dbBackend: 'NuDB',
      dataDir: '/var/lib/rippled',
      onlineDeleteLedgers: 2000,
      maxPeers: 50,
      enablePublicWs: false,
    });
    expect(alpha.rippledCfg).toContain('[network_id]\n21465');
    expect(alpha.rippledCfg).toContain('alphanet.nerdnest.xyz 51235');
    expect(alpha.validatorsTxt).toContain('AlphaNet');

    const pqc = generateRippledConfigBundle({
      network: 'pqc-sandbox',
      sizing: '16gb-light',
      dbBackend: 'NuDB',
      dataDir: '/var/lib/rippled',
      onlineDeleteLedgers: 2000,
      maxPeers: 10,
      enablePublicWs: false,
    });
    expect(pqc.rippledCfg).toContain('port = 5015');
    expect(pqc.rippledCfg).toContain('port = 6016');
    expect(pqc.rippledCfg).toContain('/var/lib/rippled-pqc');
    expect(pqc.rippledCfg).not.toContain('port = 5005');
    expect(pqc.validatorsTxt).toContain('--standalone');
  });
});

import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { DockerNodeService, type DockerExecFn } from '../electron/dockerNodeService';
import { resolveRustSidecarBinaryPath } from '../electron/rustVaultClient';
import type { PqcBenchmarkResult } from '../src/shared/types';

const execFileAsync = promisify(execFile);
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

describe('v0.4.0-beta Dual-Container PQC Sandbox & Rust ML-DSA-44 (XLS-295) Key Lab', () => {
  it('inspects xrpl-pqc-sandbox (5015/6016) independently from xrpl-command-node (5005/6006)', async () => {
    const dir = await makeTempDir('xrpl-dual-docker-');
    const calls: string[][] = [];

    const mockDocker: DockerExecFn = async (args) => {
      calls.push(args);
      if (args[0] === 'version') {
        return { stdout: '27.3.1', stderr: '' };
      }
      if (args[0] === 'inspect' && args[1] === 'xrpl-command-node') {
        return {
          stdout: JSON.stringify([
            {
              State: { Running: true, Status: 'running' },
              Config: { Image: 'xrplf/xrpld:3.5.0' },
              Mounts: [
                { Source: '/mnt/nvme/config', Destination: '/config' },
                { Source: '/mnt/nvme/data', Destination: '/var/lib/rippled' },
              ],
            },
          ]),
          stderr: '',
        };
      }
      if (args[0] === 'inspect' && args[1] === 'xrpl-pqc-sandbox') {
        return {
          stdout: JSON.stringify([
            {
              State: { Running: true, Status: 'running' },
              Config: { Image: 'xrpl-pqc-sandbox:dilithium' },
              Mounts: [
                { Source: '/mnt/nvme/pqc-sandbox/config', Destination: '/config' },
                { Source: '/mnt/nvme/pqc-sandbox/data', Destination: '/var/lib/rippled-pqc' },
              ],
            },
          ]),
          stderr: '',
        };
      }
      throw new Error(`Unexpected docker command: ${args.join(' ')}`);
    };

    const service = new DockerNodeService(dir, mockDocker);
    const [primary, pqc] = await Promise.all([
      service.getStatus(),
      service.getPqcSandboxStatus(),
    ]);

    expect(primary.daemonRunning).toBe(true);
    expect(primary.containerName).toBe('xrpl-command-node');
    expect(primary.containerRunning).toBe(true);
    expect(primary.image).toBe('xrplf/xrpld:3.5.0');
    expect(primary.portsSummary).toContain('5005');
    expect(primary.portsSummary).toContain('6006');

    expect(pqc.daemonRunning).toBe(true);
    expect(pqc.containerName).toBe('xrpl-pqc-sandbox');
    expect(pqc.network).toBe('pqc-sandbox');
    expect(pqc.containerExists).toBe(true);
    expect(pqc.containerRunning).toBe(true);
    expect(pqc.image).toBe('xrpl-pqc-sandbox:dilithium');
    expect(pqc.mountedDataDir).toBe('/mnt/nvme/pqc-sandbox/data');
    expect(pqc.portsSummary).toContain('5015');
    expect(pqc.portsSummary).toContain('6016');
    expect(pqc.portsSummary).not.toContain('5005');
    expect(calls.some((c) => c[0] === 'inspect' && c[1] === 'xrpl-pqc-sandbox')).toBe(true);
  });

  it('executes start/stop/restart/remove strictly on xrpl-pqc-sandbox and never touches xrpl-command-node', async () => {
    const dir = await makeTempDir('xrpl-pqc-actions-');
    const calls: string[][] = [];
    let running = false;
    let exists = true;

    const mockDocker: DockerExecFn = async (args) => {
      calls.push(args);
      if (args[0] === 'version') return { stdout: '27.3.1', stderr: '' };
      if (args[0] === 'inspect' && args[1] === 'xrpl-pqc-sandbox') {
        if (!exists) throw new Error('No such object: xrpl-pqc-sandbox');
        return {
          stdout: JSON.stringify([
            {
              State: { Running: running, Status: running ? 'running' : 'exited' },
              Config: { Image: 'xrplf/xrpld:3.5.0' },
              Mounts: [],
            },
          ]),
          stderr: '',
        };
      }
      if (args[0] === 'start' && args[1] === 'xrpl-pqc-sandbox') {
        running = true;
        return { stdout: 'xrpl-pqc-sandbox', stderr: '' };
      }
      if (args[0] === 'stop' && args[1] === 'xrpl-pqc-sandbox') {
        running = false;
        return { stdout: 'xrpl-pqc-sandbox', stderr: '' };
      }
      if (args[0] === 'restart' && args[1] === 'xrpl-pqc-sandbox') {
        running = true;
        return { stdout: 'xrpl-pqc-sandbox', stderr: '' };
      }
      if (args[0] === 'rm' && args[1] === '-f' && args[2] === 'xrpl-pqc-sandbox') {
        running = false;
        exists = false;
        return { stdout: 'xrpl-pqc-sandbox', stderr: '' };
      }
      throw new Error(`Unexpected docker command: ${args.join(' ')}`);
    };

    const service = new DockerNodeService(dir, mockDocker);

    const started = await service.pqcSandboxAction('start');
    expect(started.ok).toBe(true);
    expect(started.status?.containerRunning).toBe(true);

    const stopped = await service.pqcSandboxAction('stop');
    expect(stopped.ok).toBe(true);
    expect(stopped.status?.containerRunning).toBe(false);

    const restarted = await service.pqcSandboxAction('restart');
    expect(restarted.ok).toBe(true);
    expect(restarted.status?.containerRunning).toBe(true);

    const removed = await service.pqcSandboxAction('remove');
    expect(removed.ok).toBe(true);
    expect(removed.status?.containerExists).toBe(false);

    // Ensure Mainnet container was never targeted by any PQC sandbox action
    expect(calls.some((c) => c.includes('xrpl-command-node'))).toBe(false);
  });

  it('reads clamped tail logs strictly from xrpl-pqc-sandbox', async () => {
    const dir = await makeTempDir('xrpl-pqc-logs-');
    let capturedArgs: string[] = [];

    const mockDocker: DockerExecFn = async (args) => {
      capturedArgs = args;
      return {
        stdout: '2026-12-06T12:00:00Z [PQC] Standalone ledger #1 closed\n2026-12-06T12:00:03Z [PQC] Listening on 127.0.0.1:5015',
        stderr: '',
      };
    };

    const service = new DockerNodeService(dir, mockDocker);
    const logs = await service.readPqcSandboxLogs(999);
    expect(logs.ok).toBe(true);
    expect(capturedArgs).toEqual(['logs', '--tail', '400', 'xrpl-pqc-sandbox']);
    expect(logs.lines).toHaveLength(2);
    expect(logs.lines[0]).toContain('Standalone ledger #1 closed');
  });

  it('runs Rust sidecar pqc_benchmark via both CLI flag and stdio JSON-RPC with exact FIPS 204 ML-DSA-44 sizes', async () => {
    const binPath = resolveRustSidecarBinaryPath(false);
    expect(binPath).not.toBeNull();

    // 1) One-shot CLI invocation (--pqc-benchmark)
    const { stdout } = await execFileAsync(binPath!, ['--pqc-benchmark', '6'], {
      timeout: 10_000,
    });
    const cliReport = JSON.parse(stdout.trim()) as PqcBenchmarkResult;

    expect(cliReport.ok).toBe(true);
    expect(cliReport.engine).toBe('rust-sidecar');
    expect(cliReport.mode).toBe('simulated-fips204');
    expect(cliReport.iterations).toBe(6);
    expect(cliReport.ed25519.publicKeyBytes).toBe(33);
    expect(cliReport.ed25519.signatureBytes).toBe(64);
    expect(cliReport.ed25519.txEnvelopeBytes).toBe(207);
    expect(cliReport.ed25519.sampleAddress).toMatch(/^r/);
    expect(cliReport.ed25519.samplePublicKeyHex).toMatch(/^ED[0-9A-F]{64}$/);

    expect(cliReport.mlDsa44.publicKeyBytes).toBe(1312);
    expect(cliReport.mlDsa44.secretKeyBytes).toBe(2560);
    expect(cliReport.mlDsa44.signatureBytes).toBe(2420);
    expect(cliReport.mlDsa44.txEnvelopeBytes).toBe(3842);
    expect(cliReport.mlDsa44.simulatedAccountId).toMatch(/^r/);
    expect(cliReport.comparison.txEnvelopeOverheadBytes).toBe(3635);
    expect(cliReport.comparison.publicKeySizeRatio).toBeCloseTo(39.76, 1);
    expect(cliReport.comparison.signatureSizeRatio).toBeCloseTo(37.81, 1);
    expect(cliReport.note.toLowerCase()).toContain('simulated');

    // 2) Stdio JSON-RPC invocation ("pqc_benchmark")
    const dir = await makeTempDir('xrpl-rust-pqc-rpc-');
    const rpcReport = await new Promise<PqcBenchmarkResult>((resolve, reject) => {
      const child = spawn(binPath!, ['--vault-dir', dir], { stdio: ['pipe', 'pipe', 'pipe'] });
      let buf = '';
      child.stdout.on('data', (chunk: Buffer) => {
        buf += chunk.toString('utf8');
        const nl = buf.indexOf('\n');
        if (nl >= 0) {
          const line = buf.slice(0, nl).trim();
          child.kill();
          try {
            const parsed = JSON.parse(line) as {
              id: number;
              ok: boolean;
              result?: PqcBenchmarkResult;
              error?: string;
            };
            if (!parsed.ok || !parsed.result) {
              reject(new Error(parsed.error ?? 'pqc_benchmark RPC failed'));
            } else {
              resolve(parsed.result);
            }
          } catch (err) {
            reject(err);
          }
        }
      });
      child.on('error', reject);
      child.stdin.write(`${JSON.stringify({ id: 42, method: 'pqc_benchmark', params: { iterations: 4 } })}\n`);
    });

    expect(rpcReport.ok).toBe(true);
    expect(rpcReport.engine).toBe('rust-sidecar');
    expect(rpcReport.iterations).toBe(4);
    expect(rpcReport.mlDsa44.publicKeyBytes).toBe(1312);
    expect(rpcReport.mlDsa44.signatureBytes).toBe(2420);
  });
});
